//! 起名 SQLite 检索：后台建索引 + 分片独立连接直查 + 异步命令（不在主线程执行重查询）。
//!
//! 注意：
//! - 不再 ATTACH 所有分片（SQLite 编译期 SQLITE_MAX_ATTACHED=10 无法用 set_limit 调高，
//!   旧实现第 11 个起静默失败导致丢分片）；sources 与 name_candidates 同库，逐分片独立连接查询即可。
//! - 所有重查询走 spawn_blocking，避免阻塞 Tauri 主线程导致窗口卡死。

use rusqlite::{params_from_iter, Connection, OpenFlags, ToSql};
use serde_json::{json, Value};
use std::collections::{HashMap, HashSet};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::{Mutex, OnceLock};
use std::time::{Duration, Instant};

const CACHE_TTL: Duration = Duration::from_secs(60);
const INDEX_PENDING: usize = 0;
const INDEX_BUILDING: usize = 1;
const INDEX_READY: usize = 2;
const INDEX_FAILED: usize = 3;

static ACTIVE_SHARDS_DIR: OnceLock<Mutex<Option<PathBuf>>> = OnceLock::new();
static INDEX_STATE: AtomicUsize = AtomicUsize::new(INDEX_PENDING);
static SEARCH_CACHE: OnceLock<Mutex<HashMap<String, (Instant, Value)>>> = OnceLock::new();

fn active_dir_cell() -> &'static Mutex<Option<PathBuf>> {
    ACTIVE_SHARDS_DIR.get_or_init(|| Mutex::new(None))
}

fn set_active_shards_dir(dir: Option<PathBuf>) {
    if let Ok(mut g) = active_dir_cell().lock() {
        *g = dir;
    }
}

fn fallback_shards_dir() -> Option<PathBuf> {
    if let Ok(p) = std::env::var("MX_NAMING_SHARDS_DIR") {
        let path = PathBuf::from(p);
        if path.is_dir() {
            return Some(path);
        }
    }
    let candidates = [
        "resources/naming-data/shards",
        "../resources/naming-data/shards",
        "public/naming-data/shards",
        "../public/naming-data/shards",
        "naming-data/shards",
        "data/naming-data/shards",
    ];
    candidates.iter().map(PathBuf::from).find(|p| p.is_dir())
}

fn current_shards_dir() -> Option<PathBuf> {
    active_dir_cell()
        .lock()
        .ok()
        .and_then(|g| g.clone())
        .filter(|p| p.is_dir())
        .or_else(fallback_shards_dir)
}

fn stoke_file_for_dir(dir: &Path) -> Option<PathBuf> {
    let mut candidates: Vec<PathBuf> = Vec::new();
    if let Some(parent) = dir.parent() {
        candidates.push(parent.join("stoke.dat"));
    }
    if let Ok(p) = std::env::var("MX_NAMING_STOKE_FILE") {
        candidates.push(PathBuf::from(p));
    }
    candidates.push(PathBuf::from("resources/naming-data/stoke.dat"));
    candidates.push(PathBuf::from("../resources/naming-data/stoke.dat"));
    candidates.into_iter().find(|p| p.is_file())
}

fn list_sqlite_files(dir: &Path) -> Vec<PathBuf> {
    let mut out: Vec<PathBuf> = Vec::new();
    if let Ok(rd) = std::fs::read_dir(dir) {
        for e in rd.flatten() {
            let p = e.path();
            if p.extension().and_then(|s| s.to_str()) == Some("sqlite3") {
                out.push(p);
            }
        }
    }
    out.sort();
    out
}

fn shard_groups_in(dir: &Path) -> (Vec<PathBuf>, Vec<PathBuf>) {
    let mut sources = Vec::new();
    let mut valids = Vec::new();
    for p in list_sqlite_files(dir) {
        let name = p
            .file_name()
            .map(|s| s.to_string_lossy().to_string())
            .unwrap_or_default();
        if name.starts_with("sources-") || name.starts_with("sources_") {
            sources.push(p);
        } else if name.starts_with("valid_names-") || name.starts_with("valid_names_") {
            valids.push(p);
        }
    }
    (sources, valids)
}

fn open_ro(path: &Path) -> rusqlite::Result<Connection> {
    let conn = Connection::open_with_flags(path, OpenFlags::SQLITE_OPEN_READ_ONLY)?;
    conn.busy_timeout(Duration::from_secs(5))?;
    Ok(conn)
}

fn has_table(conn: &Connection, table: &str) -> bool {
    conn.query_row(
        "SELECT 1 FROM sqlite_master WHERE type='table' AND name=?1 LIMIT 1",
        [table],
        |_| Ok(()),
    )
    .is_ok()
}

fn ensure_indexes_in_dir(dir: &Path) -> Result<usize, String> {
    let files = list_sqlite_files(dir);
    if files.is_empty() {
        return Err(format!("未找到词库分片：{}", dir.display()));
    }
    let mut indexed = 0usize;
    for f in files {
        let conn = Connection::open_with_flags(&f, OpenFlags::SQLITE_OPEN_READ_WRITE)
            .map_err(|e| format!("打开分片失败 {}：{e}", f.display()))?;
        conn.busy_timeout(Duration::from_secs(120))
            .map_err(|e| e.to_string())?;
        let _ = conn.pragma_update(None, "journal_mode", "WAL");
        if has_table(&conn, "name_candidates") {
            conn.execute_batch(
                "CREATE INDEX IF NOT EXISTS idx_nc_s12 ON name_candidates(stroke1, stroke2, first_name);\
                 CREATE INDEX IF NOT EXISTS idx_nc_fn ON name_candidates(first_name);",
            )
            .map_err(|e| format!("建立索引失败 {}：{e}", f.display()))?;
            indexed += 1;
        }
    }
    Ok(indexed)
}

fn get_stroke_from_stoke(stoke_path: Option<&Path>, ch: char) -> Option<i64> {
    use std::io::{BufRead, BufReader};
    let p = stoke_path
        .map(PathBuf::from)
        .or_else(|| stoke_file_for_dir(&PathBuf::from("resources/naming-data/shards")));
    let f = p.and_then(|p| std::fs::File::open(p).ok())?;
    let target = ch.to_string();
    for line in BufReader::new(f).lines().map_while(Result::ok) {
        let parts: Vec<&str> = line.split('|').collect();
        if parts.len() >= 3 && parts[1] == target {
            return parts[2].parse::<i64>().ok();
        }
    }
    None
}

fn wuxing_of(n: i64) -> &'static str {
    match n.rem_euclid(10) {
        1 | 2 => "木",
        3 | 4 => "火",
        5 | 6 => "土",
        7 | 8 => "金",
        _ => "水",
    }
}

fn stroke_kind(n: i64) -> &'static str {
    const GOODS: &[i64] = &[
        1, 3, 5, 6, 7, 8, 11, 13, 15, 16, 17, 18, 21, 23, 24, 25, 29, 31, 32, 33, 35, 37, 39, 41,
        45, 47, 48, 52, 57, 61, 63, 65, 67, 68, 81,
    ];
    const GENERAL: &[i64] = &[27, 38, 42, 55, 58, 71, 72, 73, 77, 78];
    if GOODS.contains(&n) {
        "大吉"
    } else if GENERAL.contains(&n) {
        "中吉"
    } else {
        "凶"
    }
}

fn is_wuxing_good(s: &str) -> bool {
    const GOOD: &[&str] = &[
        "木木木",
        "木木火",
        "木木土",
        "木火木",
        "木火土",
        "木水木",
        "木水金",
        "木水水",
        "火木木",
        "火木火",
        "火木土",
        "火火木",
        "火火土",
        "火土火",
        "火土土",
        "火土金",
        "土火木",
        "土火火",
        "土火土",
        "土土火",
        "土土土",
        "土土金",
        "土金土",
        "土金金",
        "土金水",
        "金土火",
        "金土土",
        "金土金",
        "金金土",
        "金水木",
        "金水金",
        "水木木",
        "水木火",
        "水木土",
        "水木水",
        "水金土",
        "水金水",
        "水水木",
        "水水金",
    ];
    GOOD.contains(&s)
}

fn is_wuxing_allowed(s: &str, allow_general: bool) -> bool {
    const GENERAL: &[&str] = &[
        "木火火",
        "木土火",
        "火木水",
        "火火火",
        "土木木",
        "土木火",
        "土土木",
        "金土木",
        "金金金",
        "金金水",
        "金水水",
        "水火木",
        "水土火",
        "水土土",
        "水土金",
        "水金金",
        "水水水",
    ];
    is_wuxing_good(s) || (allow_general && GENERAL.contains(&s))
}

fn stroke_allowed(n: i64, allow_general: bool) -> bool {
    match stroke_kind(n) {
        "大吉" => true,
        "中吉" => allow_general,
        _ => false,
    }
}

fn wuge_stroke_pairs(
    surname_stroke: i64,
    allow_general: bool,
    min_s: i64,
    max_s: i64,
) -> Vec<(i64, i64)> {
    let mut pairs = Vec::new();
    let tian = surname_stroke + 1;
    for s1 in min_s.max(1)..=max_s.min(81) {
        for s2 in min_s.max(1)..=max_s.min(81) {
            let ren = surname_stroke + s1;
            let di = s1 + s2;
            let zong = surname_stroke + s1 + s2;
            let wai = s2 + 1;
            if [ren, di, zong, wai]
                .iter()
                .all(|&n| stroke_allowed(n, allow_general))
                && is_wuxing_allowed(
                    &format!("{}{}{}", wuxing_of(tian), wuxing_of(ren), wuxing_of(di)),
                    allow_general,
                )
            {
                pairs.push((s1, s2));
            }
        }
    }
    pairs
}

fn escape_like(input: &str) -> String {
    let mut out = String::with_capacity(input.len());
    for ch in input.chars() {
        if matches!(ch, '\\' | '%' | '_') {
            out.push('\\');
        }
        out.push(ch);
    }
    out
}

/// 直接从 valid_names 分片按主键索引批量查性别（不建 29 万行 UNION ALL 视图）
fn lookup_genders(valid_paths: &[PathBuf], names: &[String]) -> HashMap<String, String> {
    let mut unique: Vec<String> = Vec::new();
    let mut seen: HashSet<&str> = HashSet::new();
    for n in names {
        if !n.is_empty() && seen.insert(n.as_str()) {
            unique.push(n.clone());
        }
    }
    let mut out: HashMap<String, String> = HashMap::new();
    if unique.is_empty() || valid_paths.is_empty() {
        return out;
    }
    for path in valid_paths {
        let remaining: Vec<String> = unique
            .iter()
            .filter(|n| !out.contains_key(*n))
            .cloned()
            .collect();
        if remaining.is_empty() {
            break;
        }
        let Ok(conn) = open_ro(path) else { continue };
        for chunk in remaining.chunks(400) {
            let placeholders: Vec<String> = (1..=chunk.len()).map(|i| format!("?{i}")).collect();
            let sql = format!(
                "SELECT name_simp, gender FROM valid_names WHERE name_simp IN ({})",
                placeholders.join(",")
            );
            let params: Vec<&dyn ToSql> = chunk.iter().map(|s| s as &dyn ToSql).collect();
            if let Ok(mut stmt) = conn.prepare(&sql) {
                if let Ok(rows) = stmt.query_map(params_from_iter(params), |r| {
                    Ok((r.get::<_, String>(0)?, r.get::<_, Option<String>>(1)?))
                }) {
                    for (n, g) in rows.flatten() {
                        if let Some(g) = g {
                            out.entry(n).or_insert(g);
                        }
                    }
                }
            }
        }
    }
    out
}

#[derive(Debug, Clone)]
pub struct SearchQuery {
    pub surname: String,
    pub source: String,
    pub gender: String,
    pub allow_general: bool,
    pub dislike: String,
    pub min_stroke: i64,
    pub max_stroke: i64,
    pub limit: i64,
}

type CandRow = (String, i64, i64, String, String, String, String);
// (first_name, stroke1, stroke2, source_type, title, author, sentence)

fn search_in_dir(dir: &Path, q: &SearchQuery) -> Result<Value, String> {
    let surname_chars: Vec<char> = q.surname.trim().chars().collect();
    if surname_chars.len() != 1 {
        return Err("仅支持单姓（1 个汉字）".to_string());
    }
    let surname = surname_chars[0].to_string();
    let lim = q.limit.clamp(1, 500);
    let min_s = q.min_stroke.max(1);
    let max_s = q.max_stroke.max(min_s);
    let want_gender = q.gender.trim().to_string();
    let src = if q.source.is_empty() || q.source == "default" {
        "all".to_string()
    } else {
        q.source.trim().to_string()
    };

    let cache_key = format!(
        "{}|{dir:?}",
        serde_json::to_string(&json!([
            surname,
            src,
            want_gender,
            q.allow_general,
            q.dislike,
            min_s,
            max_s,
            lim
        ]))
        .unwrap_or_default()
    );
    if let Ok(cache) = SEARCH_CACHE
        .get_or_init(|| Mutex::new(HashMap::new()))
        .lock()
    {
        if let Some((at, val)) = cache.get(&cache_key) {
            if at.elapsed() < CACHE_TTL {
                return Ok(val.clone());
            }
        }
    }

    let (sources_paths, valid_paths) = shard_groups_in(dir);
    if sources_paths.is_empty() {
        return Err("词库分片尚未就绪，请稍候再试".to_string());
    }
    let stoke_path = stoke_file_for_dir(dir);
    let surname_stroke =
        get_stroke_from_stoke(stoke_path.as_deref(), surname_chars[0]).unwrap_or(8);
    let stroke_pairs = wuge_stroke_pairs(surname_stroke, q.allow_general, min_s, max_s);
    if stroke_pairs.is_empty() {
        return Ok(json!({ "results": [], "count": 0 }));
    }

    let dislike_chars: Vec<char> = {
        let mut set = HashSet::new();
        q.dislike
            .chars()
            .filter(|c| !c.is_whitespace())
            .filter(|c| set.insert(*c))
            .collect()
    };

    let per_pair_lim = ((lim as usize).saturating_mul(if want_gender.is_empty() { 4 } else { 12 })
        / stroke_pairs.len().max(1))
    .clamp(8, 120) as i64;
    let mut buckets: Vec<Vec<CandRow>> = Vec::new();

    for path in &sources_paths {
        let Ok(conn) = open_ro(path) else { continue };
        if !has_table(&conn, "name_candidates") || !has_table(&conn, "sources") {
            continue;
        }
        let mut where_parts = vec!["nc.stroke1 = ?1".to_string(), "nc.stroke2 = ?2".to_string()];
        let mut extra_bind: Vec<Box<dyn ToSql>> = Vec::new();
        if src != "all" {
            extra_bind.push(Box::new(src.clone()));
            where_parts.push(format!("s.source_type = ?{}", extra_bind.len() + 2));
        }
        for c in &dislike_chars {
            extra_bind.push(Box::new(format!("%{}%", escape_like(&c.to_string()))));
            where_parts.push(format!(
                "nc.first_name NOT LIKE ?{} ESCAPE '\\'",
                extra_bind.len() + 2
            ));
        }
        extra_bind.push(Box::new(per_pair_lim));
        let limit_ph = format!("?{}", extra_bind.len() + 2);
        let sql = format!(
            "SELECT DISTINCT nc.first_name, nc.stroke1, nc.stroke2, s.source_type, \
             s.title, s.author, s.sentence \
             FROM name_candidates nc JOIN sources s ON s.id = nc.sentence_id \
             WHERE {} ORDER BY nc.first_name LIMIT {}",
            where_parts.join(" AND "),
            limit_ph
        );
        if let Ok(mut stmt) = conn.prepare(&sql) {
            for &(s1, s2) in &stroke_pairs {
                let mut params: Vec<&dyn ToSql> = Vec::with_capacity(extra_bind.len() + 2);
                params.push(&s1);
                params.push(&s2);
                for b in &extra_bind {
                    params.push(b.as_ref());
                }
                let mut pair_rows: Vec<CandRow> = Vec::new();
                if let Ok(it) = stmt.query_map(params_from_iter(params), |r| {
                    Ok((
                        r.get::<_, String>(0)?,
                        r.get::<_, i64>(1)?,
                        r.get::<_, i64>(2)?,
                        r.get::<_, String>(3).unwrap_or_default(),
                        r.get::<_, Option<String>>(4)?.unwrap_or_default(),
                        r.get::<_, Option<String>>(5)?.unwrap_or_default(),
                        r.get::<_, Option<String>>(6)?.unwrap_or_default(),
                    ))
                }) {
                    for row in it.flatten() {
                        pair_rows.push(row);
                    }
                }
                if !pair_rows.is_empty() {
                    buckets.push(pair_rows);
                }
            }
        };
    }

    // 轮询交织各典籍分片，避免结果全挤在诗经/前几个笔画组合，同时按 full_name 去重
    let mut merged: Vec<CandRow> = Vec::new();
    let mut seen_names: HashSet<String> = HashSet::new();
    let max_len = buckets.iter().map(|b| b.len()).max().unwrap_or(0);
    for i in 0..max_len {
        for b in &buckets {
            if let Some(row) = b.get(i) {
                let full = format!("{}{}", surname, row.0);
                if seen_names.insert(full) {
                    merged.push(row.clone());
                }
            }
        }
    }

    let names_for_gender: Vec<String> = merged.iter().map(|r| r.0.clone()).collect();
    let gender_map = lookup_genders(&valid_paths, &names_for_gender);

    let mut results: Vec<Value> = Vec::new();
    for (first_name, s1, s2, stype, title, author, sentence) in merged {
        if s1 < min_s || s1 > max_s || s2 < min_s || s2 > max_s {
            continue;
        }
        let g = gender_map.get(&first_name).cloned().unwrap_or_default();
        if !want_gender.is_empty() && g != want_gender && g != "双" && g != "未知" {
            continue;
        }
        results.push(json!({
            "full_name": format!("{surname}{first_name}"),
            "first_name": first_name,
            "gender": g,
            "stroke1": s1,
            "stroke2": s2,
            "source": stype,
            "title": title,
            "author": author,
            "sentence": sentence,
        }));
        if results.len() as i64 >= lim {
            break;
        }
    }

    let out = json!({ "results": results, "count": results.len() });
    if let Ok(mut cache) = SEARCH_CACHE
        .get_or_init(|| Mutex::new(HashMap::new()))
        .lock()
    {
        if cache.len() > 128 {
            cache.clear();
        }
        cache.insert(cache_key, (Instant::now(), out.clone()));
    }
    Ok(out)
}

fn lookup_in_dir(dir: &Path, name: &str) -> Result<Value, String> {
    let chars: Vec<char> = name.chars().collect();
    if chars.len() != 3 {
        return Err("仅支持单姓双字名（3 个汉字）".to_string());
    }
    let (sources_paths, valid_paths) = shard_groups_in(dir);
    let stoke_path = stoke_file_for_dir(dir);
    let surname_char = chars[0];
    let surname_stroke = get_stroke_from_stoke(stoke_path.as_deref(), surname_char).unwrap_or(8);
    let first_name = format!("{}{}", chars[1], chars[2]);

    let mut found_strokes: Option<(i64, i64)> = None;
    let mut resources: Vec<Value> = Vec::new();

    for path in &sources_paths {
        let Ok(conn) = open_ro(path) else { continue };
        if !has_table(&conn, "name_candidates") {
            continue;
        }
        if found_strokes.is_none() {
            if let Ok(mut stmt) = conn.prepare(
                "SELECT stroke1, stroke2 FROM name_candidates WHERE first_name = ?1 LIMIT 1",
            ) {
                if let Ok(v) = stmt.query_row(rusqlite::params![first_name], |r| {
                    Ok((r.get::<_, i64>(0)?, r.get::<_, i64>(1)?))
                }) {
                    found_strokes = Some(v);
                }
            }
        }
        if resources.len() < 30 && has_table(&conn, "sources") {
            if let Ok(mut stmt) = conn.prepare(
                "SELECT s.source_type, s.title, s.author, s.sentence \
                 FROM name_candidates nc JOIN sources s ON s.id = nc.sentence_id \
                 WHERE nc.first_name = ?1 LIMIT 30",
            ) {
                if let Ok(it) = stmt.query_map(rusqlite::params![first_name], |r| {
                    Ok(json!({
                        "source_type": r.get::<_, Option<String>>(0)?.unwrap_or_default(),
                        "title": r.get::<_, Option<String>>(1)?.unwrap_or_default(),
                        "author": r.get::<_, Option<String>>(2)?.unwrap_or_default(),
                        "sentence": r.get::<_, Option<String>>(3)?.unwrap_or_default(),
                    }))
                }) {
                    for r in it.flatten() {
                        if resources.len() >= 30 {
                            break;
                        }
                        resources.push(r);
                    }
                }
            }
        }
        if found_strokes.is_some() && resources.len() >= 30 {
            break;
        }
    }

    let (m1, m2) = found_strokes.unwrap_or_else(|| {
        (
            get_stroke_from_stoke(stoke_path.as_deref(), chars[1]).unwrap_or(8),
            get_stroke_from_stoke(stoke_path.as_deref(), chars[2]).unwrap_or(8),
        )
    });

    let tian = surname_stroke + 1;
    let ren = surname_stroke + m1;
    let di = m1 + m2;
    let zong = surname_stroke + m1 + m2;
    let wai = zong - ren + 1;
    let sc = format!("{}{}{}", wuxing_of(tian), wuxing_of(ren), wuxing_of(di));
    let sc_kind = if is_wuxing_good(&sc) { "大吉" } else { "凶" };

    let valid_gender = lookup_genders(&valid_paths, &[first_name])
        .into_iter()
        .next()
        .map(|(_, v)| v);

    Ok(json!({
        "name": name,
        "strokes": [surname_stroke, m1, m2],
        "tian": tian, "tian_kind": stroke_kind(tian),
        "ren": ren, "ren_kind": stroke_kind(ren),
        "di": di, "di_kind": stroke_kind(di),
        "zong": zong, "zong_kind": stroke_kind(zong),
        "wai": wai, "wai_kind": stroke_kind(wai),
        "sancai": sc,
        "sancai_kind": sc_kind,
        "valid_gender": valid_gender,
        "resources": resources,
    }))
}

async fn run_blocking<T: Send + 'static>(
    f: impl FnOnce() -> Result<T, String> + Send + 'static,
) -> Result<T, String> {
    tauri::async_runtime::spawn_blocking(f)
        .await
        .map_err(|e| format!("查询任务异常：{e}"))?
}

#[tauri::command]
pub async fn name_search(
    surname: String,
    source: Option<String>,
    gender: Option<String>,
    allow_general: Option<bool>,
    dislike: Option<String>,
    min_stroke: Option<i64>,
    max_stroke: Option<i64>,
    limit: Option<i64>,
) -> Result<Value, String> {
    let q = SearchQuery {
        surname,
        source: source.unwrap_or_else(|| "all".to_string()),
        gender: gender.unwrap_or_default(),
        allow_general: allow_general.unwrap_or(false),
        dislike: dislike.unwrap_or_default(),
        min_stroke: min_stroke.unwrap_or(3),
        max_stroke: max_stroke.unwrap_or(30),
        limit: limit.unwrap_or(60),
    };
    run_blocking(move || {
        let dir =
            current_shards_dir().ok_or_else(|| "词库尚未初始化完成，请稍候重试".to_string())?;
        search_in_dir(&dir, &q)
    })
    .await
}

#[tauri::command]
pub async fn name_lookup(name: String) -> Result<Value, String> {
    run_blocking(move || {
        let dir =
            current_shards_dir().ok_or_else(|| "词库尚未初始化完成，请稍候重试".to_string())?;
        lookup_in_dir(&dir, &name)
    })
    .await
}

#[tauri::command]
pub async fn name_db_status() -> Value {
    let state = INDEX_STATE.load(Ordering::Relaxed);
    let dir = current_shards_dir();
    let (sources_count, total_count) = match &dir {
        Some(d) => {
            let files = list_sqlite_files(d);
            let srcs = shard_groups_in(d).0.len();
            (srcs, files.len())
        }
        None => (0, 0),
    };
    let available = sources_count > 0;
    let indexes_ready = state == INDEX_READY;
    let message = if available && indexes_ready {
        "典籍词库已就绪".to_string()
    } else if available {
        "词库可用（索引准备中，查询会自动加速）".to_string()
    } else {
        "词库正在后台解压准备，请稍候…".to_string()
    };
    json!({
        "available": available,
        "indexesReady": indexes_ready,
        "shardCount": total_count,
        "sourcesCount": sources_count,
        "message": message,
    })
}

/// 应用启动调用：立即返回，分片复制与索引建立全部放后台线程执行。
pub fn setup(app: &tauri::AppHandle) {
    use tauri::Manager;
    // 先指向立即可读的目录（开发期资源目录或已存在的 app_data 目录）
    let initial = fallback_shards_dir();
    set_active_shards_dir(initial);

    let app_handle = app.clone();
    INDEX_STATE.store(INDEX_BUILDING, Ordering::Relaxed);
    std::thread::spawn(move || {
        let t0 = Instant::now();
        let mut active_target: Option<PathBuf> = None;

        if let Ok(data_dir) = app_handle.path().app_data_dir() {
            let target = data_dir.join("naming-data").join("shards");
            if std::fs::create_dir_all(&target).is_ok() {
                // 复制缺失或大小不完整的分片（部分文件损坏时也能自愈）
                let mut candidates: Vec<PathBuf> = vec![
                    PathBuf::from("resources/naming-data/shards"),
                    PathBuf::from("../resources/naming-data/shards"),
                    PathBuf::from("public/naming-data/shards"),
                    PathBuf::from("../public/naming-data/shards"),
                ];
                if let Ok(res_dir) = app_handle.path().resource_dir() {
                    candidates.push(res_dir.join("naming-data").join("shards"));
                    candidates.push(res_dir.join("public").join("naming-data").join("shards"));
                    candidates.push(res_dir.join("_up_").join("naming-data").join("shards"));
                }
                let existing_target = list_sqlite_files(&target);
                let target_count = existing_target.len();
                let mut copy_src_dir: Option<PathBuf> = None;
                for src in &candidates {
                    let files = list_sqlite_files(src);
                    if files.is_empty() {
                        continue;
                    }
                    let src_names: HashSet<&std::ffi::OsStr> =
                        files.iter().filter_map(|f| f.file_name()).collect();
                    let stale: Vec<PathBuf> = existing_target
                        .iter()
                        .filter(|f| {
                            f.file_name()
                                .map(|n| !src_names.contains(n))
                                .unwrap_or(true)
                        })
                        .cloned()
                        .collect();
                    if !stale.is_empty()
                        || target_count != files.len()
                        || files.iter().any(|f| {
                            let dest = target.join(f.file_name().unwrap_or_default());
                            match (std::fs::metadata(f), std::fs::metadata(&dest)) {
                                (Ok(sm), Ok(dm)) => sm.len() != dm.len(),
                                _ => true,
                            }
                        })
                    {
                        for f in &files {
                            let Some(fname) = f.file_name() else { continue };
                            let dest = target.join(fname);
                            let need = match (std::fs::metadata(f), std::fs::metadata(&dest)) {
                                (Ok(sm), Ok(dm)) => sm.len() != dm.len(),
                                _ => true,
                            };
                            if need {
                                let tmp = target.join(format!(".{}.tmp", fname.to_string_lossy()));
                                if std::fs::copy(f, &tmp).is_ok() {
                                    let _ = std::fs::rename(&tmp, &dest);
                                } else {
                                    let _ = std::fs::remove_file(&tmp);
                                }
                            }
                        }
                        for old in stale {
                            let _ = std::fs::remove_file(&old);
                            if let Some(fname) = old.file_name() {
                                let name = fname.to_string_lossy();
                                let _ = std::fs::remove_file(target.join(format!("{name}-wal")));
                                let _ = std::fs::remove_file(target.join(format!("{name}-shm")));
                            }
                        }
                    }
                    copy_src_dir = Some(src.clone());
                    break;
                }
                if let Some(src) = copy_src_dir {
                    if let Some(parent) = src.parent() {
                        let stoke_src = parent.join("stoke.dat");
                        let stoke_dest = data_dir.join("naming-data").join("stoke.dat");
                        let need_stoke = match (
                            std::fs::metadata(&stoke_src),
                            std::fs::metadata(&stoke_dest),
                        ) {
                            (Ok(sm), Ok(dm)) => sm.len() != dm.len(),
                            (Ok(_), Err(_)) => true,
                            _ => false,
                        };
                        if need_stoke {
                            let _ = std::fs::copy(&stoke_src, &stoke_dest);
                        }
                    }
                    if !shard_groups_in(&target).0.is_empty() {
                        set_active_shards_dir(Some(target.clone()));
                    }
                    active_target = Some(target);
                }
            }
        }

        // 在可写的目标分片上建索引；无 app_data_dir（例如纯测试）时跳过索引避免改只读资源
        let index_result = match &active_target {
            Some(target) => ensure_indexes_in_dir(target),
            None => Err("无 app_data_dir 可写目录，跳过索引构建".to_string()),
        };
        match &index_result {
            Ok(n) => {
                INDEX_STATE.store(INDEX_READY, Ordering::Relaxed);
                if let Some(target) = active_target {
                    if !shard_groups_in(&target).0.is_empty() {
                        set_active_shards_dir(Some(target));
                    }
                }
                eprintln!("[naming] {} 个词库分片索引就绪，耗时 {:?}", n, t0.elapsed());
            }
            Err(e) => {
                // 索引未就绪也不影响可用性（查询仍可运行），仅标记状态
                INDEX_STATE.store(INDEX_FAILED, Ordering::Relaxed);
                eprintln!("[naming] 索引未建立：{e}（耗时 {:?}）", t0.elapsed());
            }
        }
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    fn make_synthetic_dir(tag: &str) -> PathBuf {
        let dir =
            std::env::temp_dir().join(format!("mx-naming-test-{}-{}", tag, std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();

        // 模拟宋诗第 1 分片（文件名带序号，source_type 为 songshi）+ 诗经分片
        let s1 = Connection::open(dir.join("sources-songshi-1.sqlite3")).unwrap();
        s1.execute_batch(
            "CREATE TABLE sources (id INTEGER PRIMARY KEY, source_type TEXT, title TEXT, author TEXT, sentence TEXT);
             CREATE TABLE name_candidates (first_name TEXT, stroke1 INTEGER, stroke2 INTEGER, sentence_id INTEGER);",
        )
        .unwrap();
        for i in 0..5000i64 {
            s1.execute(
                "INSERT INTO sources VALUES (?1, 'songshi', '静夜思', '李白', '床前明月光')",
                [100000 + i],
            )
            .unwrap();
            s1.execute(
                "INSERT INTO name_candidates VALUES (?1, ?2, ?3, ?4)",
                rusqlite::params![
                    format!("诗{i}"),
                    (i % 28) + 3,
                    ((i / 28) % 28) + 3,
                    100000 + i
                ],
            )
            .unwrap();
        }
        s1.execute(
            "INSERT INTO name_candidates (first_name, stroke1, stroke2, sentence_id) VALUES ('子轩', 11, 7, 100001)",
            [],
        )
        .unwrap();
        drop(s1);

        let s2 = Connection::open(dir.join("sources-shijing.sqlite3")).unwrap();
        s2.execute_batch(
            "CREATE TABLE sources (id INTEGER PRIMARY KEY, source_type TEXT, title TEXT, author TEXT, sentence TEXT);
             CREATE TABLE name_candidates (first_name TEXT, stroke1 INTEGER, stroke2 INTEGER, sentence_id INTEGER);
             INSERT INTO sources VALUES (1, 'shijing', '关雎', '', '窈窕淑女');",
        )
        .unwrap();
        for i in 0..50i64 {
            s2.execute(
                "INSERT INTO name_candidates VALUES (?1, ?2, ?3, 1)",
                rusqlite::params![format!("淑{i}"), 5, 6],
            )
            .unwrap();
        }
        drop(s2);

        let v = Connection::open(dir.join("valid_names-1.sqlite3")).unwrap();
        v.execute_batch(
            "CREATE TABLE valid_names (name_simp TEXT UNIQUE, gender TEXT, stroke1 INT, stroke2 INT);
             CREATE INDEX idx_vn ON valid_names(name_simp);",
        )
        .unwrap();
        v.execute("INSERT INTO valid_names VALUES ('子轩', '男', 11, 7)", [])
            .unwrap();
        for i in 0..5000i64 {
            v.execute(
                "INSERT INTO valid_names VALUES (?1, '男', 5, 6)",
                [format!("诗{i}")],
            )
            .unwrap();
        }
        drop(v);
        dir
    }

    #[test]
    fn indexed_search_is_fast_and_filters_correctly() {
        let dir = make_synthetic_dir("logic");
        let t_idx = Instant::now();
        let n = ensure_indexes_in_dir(&dir).unwrap();
        assert!(n >= 2);
        println!("synthetic index build: {:?}", t_idx.elapsed());

        // 测 source="songshi" 能命中带序号的 sources-songshi-1 分片，且笔画范围严格生效
        let q = SearchQuery {
            surname: "李".into(),
            source: "songshi".into(),
            gender: "男".into(),
            allow_general: false,
            dislike: "病".into(),
            min_stroke: 3,
            max_stroke: 30,
            limit: 60,
        };
        let t0 = Instant::now();
        let out = search_in_dir(&dir, &q).unwrap();
        let dt = t0.elapsed();
        println!("indexed search_in_dir elapsed: {dt:?}");
        assert!(
            dt < Duration::from_millis(500),
            "indexed search took too long: {dt:?}"
        );
        assert_eq!(out["count"], 60);
        for r in out["results"].as_array().unwrap() {
            assert_eq!(r["source"], "songshi");
            assert!(r["stroke1"].as_i64().unwrap() >= 3);
            assert!(r["gender"] == "男" || r["gender"] == "双" || r["gender"] == "未知");
        }

        // 子轩姓名 + 性别 男 过滤命中
        let q2 = SearchQuery {
            surname: "李".into(),
            source: "all".into(),
            gender: "".into(),
            allow_general: false,
            dislike: "".into(),
            min_stroke: 3,
            max_stroke: 30,
            limit: 60,
        };
        assert!(search_in_dir(&dir, &q2).unwrap()["count"].as_i64().unwrap() > 0);

        // lookup 走索引快速返回
        let tl = Instant::now();
        let lk = lookup_in_dir(&dir, "李子轩").unwrap();
        assert!(tl.elapsed() < Duration::from_millis(300));
        assert_eq!(lk["valid_gender"], "男");
        assert_eq!(lk["resources"][0]["title"], "静夜思");

        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn real_shard_indexed_query_is_millisecond_level() {
        // 复制一个大分片到临时目录验证真实数据索引性能（不修改仓库内分片）
        let repo = PathBuf::from("resources/naming-data/shards");
        if !repo.join("sources-tangshi-1.sqlite3").exists() {
            return;
        }
        let dir = std::env::temp_dir().join(format!("mx-naming-real-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        std::fs::copy(
            repo.join("sources-tangshi-1.sqlite3"),
            dir.join("sources-tangshi-1.sqlite3"),
        )
        .unwrap();
        std::fs::copy(
            repo.join("valid_names-1.sqlite3"),
            dir.join("valid_names-1.sqlite3"),
        )
        .unwrap();

        let t_idx = Instant::now();
        ensure_indexes_in_dir(&dir).unwrap();
        println!("real tangshi-1 index build: {:?}", t_idx.elapsed());

        let q = SearchQuery {
            surname: "王".into(),
            source: "tangshi".into(),
            gender: "".into(),
            allow_general: false,
            dislike: "".into(),
            min_stroke: 3,
            max_stroke: 30,
            limit: 60,
        };
        // 清掉 TTL 缓存确保计时为真实查询
        if let Ok(mut c) = SEARCH_CACHE
            .get_or_init(|| Mutex::new(HashMap::new()))
            .lock()
        {
            c.clear();
        }
        let t1 = Instant::now();
        let out = search_in_dir(&dir, &q).unwrap();
        println!(
            "real single-shard indexed search (cold cache): {:?}, count={}",
            t1.elapsed(),
            out["count"]
        );
        assert!(
            t1.elapsed() < Duration::from_millis(500),
            "indexed search too slow: {:?}",
            t1.elapsed()
        );
        assert!(out["count"].as_i64().unwrap() > 0);

        let tl = Instant::now();
        let lk = lookup_in_dir(&dir, "王李白").unwrap_or_else(|e| panic!("{e}"));
        let _ = lk;
        assert!(tl.elapsed() < Duration::from_millis(200));

        let _ = std::fs::remove_dir_all(&dir);
    }

    fn write_candidates(dir: &Path, rows: &[(&str, i64, i64)]) {
        let conn = Connection::open(dir.join("sources-test.sqlite3")).unwrap();
        conn.execute_batch(
            "CREATE TABLE sources (id INTEGER PRIMARY KEY, source_type TEXT, title TEXT, author TEXT, sentence TEXT);
             CREATE TABLE name_candidates (first_name TEXT, stroke1 INTEGER, stroke2 INTEGER, sentence_id INTEGER);
             INSERT INTO sources VALUES (1, 'shijing', '测试', '', '测试句');",
        )
        .unwrap();
        for &(name, s1, s2) in rows {
            conn.execute(
                "INSERT INTO name_candidates (first_name, stroke1, stroke2, sentence_id) VALUES (?1, ?2, ?3, 1)",
                rusqlite::params![name, s1, s2],
            )
            .unwrap();
        }
    }

    fn base_query(allow_general: bool, dislike: &str) -> SearchQuery {
        SearchQuery {
            surname: "李".into(),
            source: "all".into(),
            gender: "".into(),
            allow_general,
            dislike: dislike.into(),
            min_stroke: 3,
            max_stroke: 30,
            limit: 60,
        }
    }

    #[test]
    fn allow_general_controls_general_pairs_and_like_wildcards_are_escaped() {
        let good = wuge_stroke_pairs(7, false, 3, 30);
        let general = wuge_stroke_pairs(7, true, 3, 30);
        let good_pair = good[0];
        let gen_pair = *general.iter().find(|p| !good.contains(p)).unwrap();
        assert!(good_pair.0 >= 3 && good_pair.1 >= 3);

        let dir = std::env::temp_dir().join(format!("mx-naming-wuge-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        write_candidates(
            &dir,
            &[
                ("文锦", good_pair.0, good_pair.1),
                ("锦%文", good_pair.0, good_pair.1),
                ("锦_文", good_pair.0, good_pair.1),
                ("锦\\文", good_pair.0, good_pair.1),
                ("文野", gen_pair.0, gen_pair.1),
            ],
        );

        let names = |out: Value| -> Vec<String> {
            out["results"]
                .as_array()
                .unwrap()
                .iter()
                .map(|r| r["first_name"].as_str().unwrap().to_string())
                .collect()
        };

        let strict = names(search_in_dir(&dir, &base_query(false, "")).unwrap());
        assert!(strict.contains(&"文锦".to_string()));
        assert!(!strict.contains(&"文野".to_string()));

        let general_out = names(search_in_dir(&dir, &base_query(true, "")).unwrap());
        assert!(general_out.contains(&"文野".to_string()));

        let pct = names(search_in_dir(&dir, &base_query(true, "%")).unwrap());
        assert!(!pct.contains(&"锦%文".to_string()));
        assert!(pct.contains(&"文锦".to_string()));

        let underscore = names(search_in_dir(&dir, &base_query(true, "_")).unwrap());
        assert!(!underscore.contains(&"锦_文".to_string()));
        assert!(underscore.contains(&"锦%文".to_string()));

        let backslash = names(search_in_dir(&dir, &base_query(true, "\\")).unwrap());
        assert!(!backslash.contains(&"锦\\文".to_string()));
        assert!(backslash.contains(&"文锦".to_string()));

        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn high_stroke_valid_pair_not_starved_by_low_stroke_limit() {
        let pairs = wuge_stroke_pairs(7, false, 3, 30);
        let (hi_s1, hi_s2) = *pairs.iter().max_by_key(|p| (p.0, p.1)).unwrap();
        let (lo_s1, lo_s2) = *pairs.iter().min_by_key(|p| (p.0, p.1)).unwrap();
        assert!(hi_s1 > lo_s1);

        let dir = std::env::temp_dir().join(format!("mx-naming-highstroke-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        let mut rows: Vec<(String, i64, i64)> = Vec::new();
        for i in 0..3000 {
            rows.push((format!("低{i}"), lo_s1, lo_s2));
        }
        rows.push(("高笔".to_string(), hi_s1, hi_s2));
        let borrowed: Vec<(&str, i64, i64)> =
            rows.iter().map(|(n, a, b)| (n.as_str(), *a, *b)).collect();
        write_candidates(&dir, &borrowed);

        let mut q = base_query(false, "");
        q.limit = 60;
        let out = search_in_dir(&dir, &q).unwrap();
        let names: Vec<&str> = out["results"]
            .as_array()
            .unwrap()
            .iter()
            .map(|r| r["first_name"].as_str().unwrap())
            .collect();
        assert!(
            names.contains(&"高笔"),
            "high stroke candidate missing: {names:?}"
        );

        let _ = std::fs::remove_dir_all(&dir);
    }

    #[test]
    fn shard_groups_accepts_underscore_prefixes() {
        let dir = std::env::temp_dir().join(format!("mx-naming-prefix-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        std::fs::write(dir.join("sources_shijing.sqlite3"), b"").unwrap();
        std::fs::write(dir.join("valid_names_1.sqlite3"), b"").unwrap();
        let (sources, valids) = shard_groups_in(&dir);
        assert_eq!(sources.len(), 1);
        assert_eq!(valids.len(), 1);
        let _ = std::fs::remove_dir_all(&dir);
    }
}
