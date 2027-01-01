//! 明玄 · Tauri Rust 后端
//!
//! 职责：
//! 1. 通用 OpenAI 兼容转发（模型列表、流式对话、连接测试），见 ai.rs。
//! 2. 统一 KV 原子文件存储与旧命盘存档兼容读写，见 kv.rs。
//! 3. 地点搜索、黄历抓取与打印文件导出；起名查询见 naming.rs（后台建索引 + 异步线程查询）。

mod ai;
mod kv;
mod naming;

const APP_USER_AGENT: &str = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

pub(crate) fn client() -> reqwest::Client {
    reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(120))
        .connect_timeout(std::time::Duration::from_secs(10))
        .build()
        .unwrap_or_default()
}

// ===== 地点搜索（高德 / 百度 / 黄历网）=====
//
// 由 Rust 后端直接发请求，绕过浏览器 CORS；同时保护 API Key。
// 前端经 invoke 调用，无需在浏览器暴露密钥。

#[derive(serde::Serialize, Clone)]
struct LocationResultDto {
    name: String,
    longitude: f64,
    latitude: f64,
    timezone: i32,
    code: Option<String>,
    source: String,
}

/// 高德 POI 关键字搜索
async fn amap_search(api_key: &str, q: &str) -> Result<Vec<LocationResultDto>, String> {
    let url = format!(
        "https://restapi.amap.com/v3/place/text?key={}&keywords={}&offset=10&extensions=base",
        urlencoding(api_key),
        urlencoding(q),
    );
    let r = client()
        .get(&url)
        .send()
        .await
        .map_err(|e| format!("高德请求失败：{e}"))?;
    let v: serde_json::Value = r.json().await.map_err(|e| format!("解析失败：{e}"))?;
    let mut out: Vec<LocationResultDto> = Vec::new();
    if let Some(pois) = v.get("pois").and_then(|x| x.as_array()) {
        for p in pois {
            let name = p
                .get("name")
                .and_then(|x| x.as_str())
                .unwrap_or("")
                .to_string();
            let address = p
                .get("address")
                .and_then(|x| x.as_str())
                .unwrap_or("")
                .to_string();
            let location = p.get("location").and_then(|x| x.as_str()).unwrap_or("");
            let code = p
                .get("adcode")
                .and_then(|x| x.as_str())
                .map(|s| s.to_string());
            let parts: Vec<&str> = location.split(',').collect();
            if parts.len() != 2 {
                continue;
            }
            let lng: f64 = parts[0].parse().unwrap_or(0.0);
            let lat: f64 = parts[1].parse().unwrap_or(0.0);
            let tz = (lng / 15.0).round() as i32;
            out.push(LocationResultDto {
                name: format!("{} {}", name, address).trim().to_string(),
                longitude: lng,
                latitude: lat,
                timezone: tz,
                code,
                source: "amap".to_string(),
            });
        }
    }
    if let Some(cities) = v
        .get("suggestion")
        .and_then(|x| x.get("cities"))
        .and_then(|x| x.as_array())
    {
        for c in cities {
            if let Some(name) = c.get("name").and_then(|x| x.as_str()) {
                let location = c.get("location").and_then(|x| x.as_str()).unwrap_or("");
                let code = c
                    .get("adcode")
                    .and_then(|x| x.as_str())
                    .map(|s| s.to_string());
                let parts: Vec<&str> = location.split(',').collect();
                if parts.len() != 2 {
                    continue;
                }
                let lng: f64 = parts[0].parse().unwrap_or(0.0);
                let lat: f64 = parts[1].parse().unwrap_or(0.0);
                let tz = (lng / 15.0).round() as i32;
                out.push(LocationResultDto {
                    name: name.to_string(),
                    longitude: lng,
                    latitude: lat,
                    timezone: tz,
                    code,
                    source: "amap".to_string(),
                });
            }
        }
    }
    Ok(out)
}

/// 百度 Place 搜索
async fn baidu_search(api_key: &str, q: &str) -> Result<Vec<LocationResultDto>, String> {
    let url = format!(
        "https://api.map.baidu.com/place/v2/search?ak={}&output=json&query={}&region=%E5%85%A8%E5%9B%BD",
        urlencoding(api_key),
        urlencoding(q),
    );
    let r = client()
        .get(&url)
        .send()
        .await
        .map_err(|e| format!("百度请求失败：{e}"))?;
    let v: serde_json::Value = r.json().await.map_err(|e| format!("解析失败：{e}"))?;
    let mut out: Vec<LocationResultDto> = Vec::new();
    if v.get("status").and_then(|x| x.as_i64()) == Some(0) {
        if let Some(results) = v.get("results").and_then(|x| x.as_array()) {
            for r in results {
                let name = r.get("name").and_then(|x| x.as_str()).unwrap_or("");
                let address = r.get("address").and_then(|x| x.as_str()).unwrap_or("");
                let code = r
                    .get("adcode")
                    .and_then(|x| x.as_str())
                    .map(|s| s.to_string());
                let lat = r
                    .get("location")
                    .and_then(|x| x.get("lat"))
                    .and_then(|x| x.as_f64())
                    .unwrap_or(0.0);
                let lng = r
                    .get("location")
                    .and_then(|x| x.get("lng"))
                    .and_then(|x| x.as_f64())
                    .unwrap_or(0.0);
                let tz = (lng / 15.0).round() as i32;
                out.push(LocationResultDto {
                    name: format!("{} {}", name, address).trim().to_string(),
                    longitude: lng,
                    latitude: lat,
                    timezone: tz,
                    code,
                    source: "baidu".to_string(),
                });
            }
        }
    }
    Ok(out)
}

/// 高德逆地理编码
async fn amap_regeo(api_key: &str, lng: f64, lat: f64) -> Result<Option<String>, String> {
    let url = format!(
        "https://restapi.amap.com/v3/geocode/regeo?key={}&location={},{}",
        urlencoding(api_key),
        lng,
        lat,
    );
    let r = client().get(&url).send().await.map_err(|e| e.to_string())?;
    let v: serde_json::Value = r.json().await.map_err(|e| e.to_string())?;
    if v.get("status").and_then(|x| x.as_str()) == Some("1") {
        Ok(v.get("regeocode")
            .and_then(|x| x.get("formatted_address"))
            .and_then(|x| x.as_str())
            .map(|s| s.to_string()))
    } else {
        Ok(None)
    }
}

/// 百度逆地理编码
async fn baidu_regeo(api_key: &str, lng: f64, lat: f64) -> Result<Option<String>, String> {
    let url = format!(
        "https://api.map.baidu.com/geocoder/v2/?ak={}&output=json&location={},{}",
        urlencoding(api_key),
        lat,
        lng,
    );
    let r = client().get(&url).send().await.map_err(|e| e.to_string())?;
    let v: serde_json::Value = r.json().await.map_err(|e| e.to_string())?;
    if v.get("status").and_then(|x| x.as_i64()) == Some(0) {
        Ok(v.get("result")
            .and_then(|x| x.get("formatted_address"))
            .and_then(|x| x.as_str())
            .map(|s| s.to_string()))
    } else {
        Ok(None)
    }
}

#[tauri::command]
async fn location_lookup(
    provider: String,
    api_key: String,
    q: String,
) -> Result<Vec<LocationResultDto>, String> {
    if q.trim().is_empty() {
        return Ok(Vec::new());
    }
    if api_key.trim().is_empty() {
        return Err("API Key 未配置，请在「设置 → 地点服务」填入。".to_string());
    }
    match provider.as_str() {
        "amap" => amap_search(&api_key, &q).await,
        "baidu" => baidu_search(&api_key, &q).await,
        _ => Err(format!("未知 provider：{provider}")),
    }
}

#[tauri::command]
async fn location_regeo(
    provider: String,
    api_key: String,
    longitude: f64,
    latitude: f64,
) -> Result<Option<String>, String> {
    if api_key.trim().is_empty() {
        return Ok(None);
    }
    match provider.as_str() {
        "amap" => amap_regeo(&api_key, longitude, latitude).await,
        "baidu" => baidu_regeo(&api_key, longitude, latitude).await,
        _ => Ok(None),
    }
}

/// 把 HTML 转为"近似 innerText"的纯文本：保留换行（br → \n），去掉所有其他标签，
/// 解码常见 HTML 实体（&nbsp; &amp; &lt; &gt; &quot; &#39;）
fn html_to_text(html: &str) -> String {
    let mut s = html.to_string();
    s = regex::Regex::new(r"<br\s*/?>")
        .unwrap()
        .replace_all(&s, "\n")
        .into_owned();
    s = regex::Regex::new(r"</(p|div|li|tr|h\d|table)>")
        .unwrap()
        .replace_all(&s, "\n")
        .into_owned();
    s = regex::Regex::new(r"<[^>]+>")
        .unwrap()
        .replace_all(&s, "")
        .into_owned();
    s = s
        .replace("&nbsp;", " ")
        .replace("&amp;", "&")
        .replace("&lt;", "<")
        .replace("&gt;", ">")
        .replace("&quot;", "\"")
        .replace("&#39;", "'")
        .replace("&ldquo;", "“")
        .replace("&rdquo;", "”")
        .replace("&hellip;", "…");
    s = regex::Regex::new(r"\n{3,}")
        .unwrap()
        .replace_all(&s, "\n\n")
        .into_owned();
    s
}

/// 从文本中按"标签\n内容"格式抽取值（标签后跟冒号或换行）
fn pick_after(text: &str, labels: &[&str]) -> String {
    for label in labels {
        let pat = format!(
            r"(?m)^\s*{}\s*[:：]?\s*\n([^\n]+(?:\n(?![一-龥A-Za-z0-9 　{{}}（）()、，。])[^\n]*)*)",
            regex::escape(label)
        );
        if let Ok(re) = regex::Regex::new(&pat) {
            if let Some(c) = re.captures(text) {
                if let Some(m) = c.get(1) {
                    let v = m.as_str().trim();
                    if !v.is_empty() {
                        return v.to_string();
                    }
                }
            }
        }
        let pat2 = format!(r"(?m)^\s*{}\s*[:：]?\s*([^\n]+)", regex::escape(label));
        if let Ok(re) = regex::Regex::new(&pat2) {
            if let Some(c) = re.captures(text) {
                if let Some(m) = c.get(1) {
                    let v = m.as_str().trim();
                    if !v.is_empty() {
                        return v.to_string();
                    }
                }
            }
        }
    }
    String::new()
}

/// 抽取表格的某一行（标签 + 12 个 tab 分隔的字段）
fn pick_table_row(text: &str, label: &str) -> Vec<String> {
    let re = match regex::Regex::new(&format!(r"(?m)^{}\s+([^\n]+)", regex::escape(label))) {
        Ok(r) => r,
        Err(_) => return Vec::new(),
    };
    if let Some(c) = re.captures(text) {
        if let Some(m) = c.get(1) {
            return m
                .as_str()
                .split(|ch: char| ch == '\t' || ch == '　')
                .map(|s| s.trim().to_string())
                .filter(|s| !s.is_empty())
                .collect();
        }
    }
    Vec::new()
}

/// 从 HTML 表格中按行标签精确取一行
fn parse_hour_table(html: &str) -> std::collections::HashMap<String, Vec<String>> {
    let mut map: std::collections::HashMap<String, Vec<String>> = std::collections::HashMap::new();
    // 找到所有 <table ...>...</table>
    let table_re = regex::Regex::new(r"(?s)<table[^>]*>(.*?)</table>").unwrap();
    // 优先取第二个表（包含 12 时辰完整信息）
    let tables: Vec<&str> = table_re
        .captures_iter(html)
        .filter_map(|c| c.get(1).map(|m| m.as_str()))
        .collect();
    // 找包含"时辰"行的表
    let target = tables
        .iter()
        .find(|t| t.contains("时辰") && t.contains("子时") && t.contains("亥时"))
        .copied();
    if let Some(t) = target {
        let row_re = regex::Regex::new(r"(?s)<tr[^>]*>(.*?)</tr>").unwrap();
        let cell_re = regex::Regex::new(r"(?s)<(?:td|th)[^>]*>(.*?)</(?:td|th)>").unwrap();
        // 标签清理：去掉 HTML 标签
        let strip = |s: &str| -> String {
            regex::Regex::new(r"<[^>]+>")
                .unwrap()
                .replace_all(s, "")
                .into_owned()
                .replace("&nbsp;", " ")
                .replace("&amp;", "&")
                .trim()
                .to_string()
        };
        for row_cap in row_re.captures_iter(t) {
            let row_html = row_cap.get(1).map(|m| m.as_str()).unwrap_or("");
            let cells: Vec<String> = cell_re
                .captures_iter(row_html)
                .filter_map(|c| c.get(1).map(|m| strip(m.as_str())))
                .collect();
            if cells.is_empty() {
                continue;
            }
            let label = cells[0].clone();
            // 数据行第一列是标签，后面 12 个是数据；标签行第一列是"时辰"，后面 12 个是子丑寅...
            if label == "时辰" {
                continue; // 跳过表头
            }
            // 只保留 13 列的行（1 标签 + 12 数据）
            if cells.len() >= 13 {
                map.insert(label, cells[1..13].to_vec());
            }
        }
    }
    map
}

/// 从 HTML 中精确抽取"标签 + 数字干支"等极短字段
fn pick_short_after(text: &str, label: &str, len: usize) -> String {
    let pat = format!(
        r"(?m)^{}\s*([一-龥A-Za-z0-9]{{{},{}}})",
        regex::escape(label),
        len,
        len
    );
    if let Ok(re) = regex::Regex::new(&pat) {
        if let Some(c) = re.captures(text) {
            if let Some(m) = c.get(1) {
                return m.as_str().to_string();
            }
        }
    }
    String::new()
}

fn parse_ganzhi_nayin(text: &str) -> [(String, String); 3] {
    ["年", "月", "日"].map(|unit| {
        let re = regex::Regex::new(&format!(
            r"([一-龥]{{2}}){}\s*属[一-龥]\s*([一-龥]{{3}})",
            unit
        ))
        .ok();
        let cap = re.as_ref().and_then(|r| r.captures(text));
        let gz = cap
            .as_ref()
            .and_then(|c| c.get(1))
            .map(|m| m.as_str().to_string())
            .unwrap_or_default();
        let wx = cap
            .as_ref()
            .and_then(|c| c.get(2))
            .map(|m| m.as_str().to_string())
            .unwrap_or_default();
        (gz, wx)
    })
}

#[tauri::command]
async fn huangli_lookup(date: String) -> Result<serde_json::Value, String> {
    let url = format!("https://www.huangli123.net/huangli/{}.html", date);
    let r = client()
        .get(&url)
        .header("User-Agent", APP_USER_AGENT)
        .send()
        .await
        .map_err(|e| format!("黄历网请求失败：{e}"))?;
    if !r.status().is_success() {
        return Err(format!("黄历网返回 HTTP {}", r.status()));
    }
    let html = r.text().await.map_err(|e| format!("读取失败：{e}"))?;
    let text = html_to_text(&html);

    // 基础信息：从「丙午年 属马 天河水」这组三元字段拆（纳音固定 3 字）
    let [(ganzhi_year, wuxing_year), (ganzhi_month, wuxing_month), (ganzhi_day, wuxing_day)] =
        parse_ganzhi_nayin(&text);
    // 生肖：单字，立即跟在"生肖"后
    let zodiac = pick_short_after(&text, "生肖", 1);
    let constellation = pick_short_after(&text, "星座", 3);
    let wuxing_numeric = regex::Regex::new(r"甲子五行\s*(\w)")
        .ok()
        .and_then(|re| re.captures(&text))
        .and_then(|c| c.get(1))
        .map(|m| m.as_str().to_string())
        .unwrap_or_default();

    // 公历 / 农历 / 干支（来自文本块）
    let solar_full = pick_after(&text, &["公历(阳历)", "公历（阳历）"]);
    let lunar_full = pick_after(&text, &["农历(阴历)", "农历（阴历）"]);
    let pillars = regex::Regex::new(r"(\w{2}年\s*\w{2}月\s*\w{2}日)")
        .ok()
        .and_then(|re| re.captures(&text))
        .and_then(|c| c.get(1))
        .map(|m| m.as_str().trim().to_string())
        .unwrap_or_default();

    // 节气
    let terms: Vec<String> = regex::Regex::new(
        r"节气[：:]\s*([一-龥]+)\s*(\d+月\d+日)(?:\s*星期[一-龥天]+)?\s*(\d{2}:\d{2})?",
    )
    .ok()
    .map(|re| {
        re.captures_iter(&text)
            .map(|c| {
                format!(
                    "{}{}{}",
                    c.get(1).map(|m| m.as_str()).unwrap_or(""),
                    c.get(2).map(|m| m.as_str()).unwrap_or(""),
                    c.get(3)
                        .map(|m| format!(" {}", m.as_str()))
                        .unwrap_or_default()
                )
            })
            .collect()
    })
    .unwrap_or_default();

    // 农历总天数
    let lunar_year_days_total = regex::Regex::new(r"农历总共有\s*(\d+)\s*天")
        .ok()
        .and_then(|re| re.captures(&text))
        .and_then(|c| c.get(1))
        .map(|m| m.as_str().to_string())
        .unwrap_or_default();
    let lunar_year_range = pick_after(&text, &["起止日期"]);
    let lunar_year_passed = regex::Regex::new(r"已过(\d+)天")
        .ok()
        .and_then(|re| re.captures(&text))
        .and_then(|c| c.get(1))
        .map(|m| m.as_str().to_string())
        .unwrap_or_default();
    let lunar_year_remaining = regex::Regex::new(r"还剩(\d+)天")
        .ok()
        .and_then(|re| re.captures(&text))
        .and_then(|c| c.get(1))
        .map(|m| m.as_str().to_string())
        .unwrap_or_default();

    // 月令 / 物候 / 月相 / 六耀 / 日禄
    let month_order = pick_after(&text, &["月令"]);
    let phenology = pick_after(&text, &["物候"]);
    let phase = pick_after(&text, &["月相"]);
    let liu_yao = pick_after(&text, &["六耀"]);
    let ri_lu = pick_after(&text, &["日禄"]);

    // 值神 / 十二神
    let duty_god = pick_after(&text, &["值神"]);
    let twelve_star = pick_after(&text, &["十二神"]);

    // 宜 / 忌（块）
    let yi_block = regex::Regex::new(r"老黄历所宜\s*\n([\s\S]*?)\n\s*\n老黄历所忌")
        .ok()
        .and_then(|re| re.captures(&text))
        .map(|c| c.get(1).map(|m| m.as_str().to_string()).unwrap_or_default())
        .unwrap_or_default();
    let ji_block = regex::Regex::new(r"老黄历所忌\s*\n([\s\S]*?)\n\s*\n节气[：:]")
        .ok()
        .and_then(|re| re.captures(&text))
        .map(|c| c.get(1).map(|m| m.as_str().to_string()).unwrap_or_default())
        .unwrap_or_default();
    let extract_words = |s: &str| -> Vec<String> {
        s.split(|c: char| c.is_whitespace() || c == '　' || c == ',')
            .map(|t| t.trim().to_string())
            .filter(|t| !t.is_empty() && t.chars().count() >= 2 && t.chars().count() <= 8)
            .collect()
    };
    let yi: Vec<String> = extract_words(&yi_block);
    let ji: Vec<String> = extract_words(&ji_block);

    // 神位
    let cai_shen = pick_after(&text, &["财神"]);
    let xi_shen = pick_after(&text, &["喜神"]);
    let fu_shen = pick_after(&text, &["福神"]);
    let gui_yang = pick_after(&text, &["阳贵神"]);
    let gui_yin = pick_after(&text, &["阴贵神"]);

    // 胎神
    let taishen_month = pick_after(&text, &["本月：", "本月:"]);
    let taishen_day = pick_after(&text, &["今日：", "今日:"]);
    let taishen_direction = regex::Regex::new(r"占(\S{1,4})(?:，|$)")
        .ok()
        .and_then(|re| re.captures(&text))
        .and_then(|c| c.get(1))
        .map(|m| m.as_str().to_string())
        .unwrap_or_default();

    // 相冲
    let chong = pick_after(&text, &["相冲"]);

    // 吉神宜趋 / 凶煞宜忌
    let lucky_gods_block = regex::Regex::new(r"吉神宜趋\s*\n([\s\S]*?)\n\s*\n凶煞宜忌")
        .ok()
        .and_then(|re| re.captures(&text))
        .map(|c| c.get(1).map(|m| m.as_str().to_string()).unwrap_or_default())
        .unwrap_or_default();
    let lucky_gods: Vec<String> = extract_words(&lucky_gods_block);
    let evil_gods_block = regex::Regex::new(r"凶煞宜忌\s*\n([\s\S]*?)\n\s*\n彭祖百忌")
        .ok()
        .and_then(|re| re.captures(&text))
        .map(|c| c.get(1).map(|m| m.as_str().to_string()).unwrap_or_default())
        .unwrap_or_default();
    let evil_gods: Vec<String> = extract_words(&evil_gods_block);

    // 彭祖百忌：只保留「XX不YY」格式（4-12 字，必须包含"不"且前后是干支/生肖）
    let pengzu_lines: Vec<String> = text
        .lines()
        .map(|s| s.trim().to_string())
        .filter(|s| {
            let n = s.chars().count();
            if n < 4 || n > 12 {
                return false;
            }
            // 必须包含"不"
            if !s.contains('不') {
                return false;
            }
            // 必须是单行（不含换行）
            !s.contains('　') && !s.contains("；") // 排除多个宜忌堆叠的行
        })
        .filter(|s| {
            // 必须以干支或时辰前缀开头
            let first = s.chars().next().unwrap_or(' ');
            "甲乙丙丁戊己庚辛壬癸子丑寅卯辰巳午未申酉戌亥".contains(first)
        })
        .collect();

    // 大殓吉时
    let da_lian_block = regex::Regex::new(r"大殓吉时\s*\n([\s\S]*?)\n\s*\n空亡所值")
        .ok()
        .and_then(|re| re.captures(&text))
        .map(|c| c.get(1).map(|m| m.as_str().to_string()).unwrap_or_default())
        .unwrap_or_default();
    let da_lian_lucky_hours: Vec<String> = da_lian_block
        .split(|c: char| c.is_whitespace() || c == '　')
        .map(|t| t.trim().to_string())
        .filter(|t| t.ends_with("时") && t.chars().count() <= 3)
        .collect();

    // 空亡：表格内 "年 \t X \t 月 \t Y \t 日 \t Z"
    let kong_wang_table = pick_table_row(&text, "日");
    let kong_year = kong_wang_table.get(0).cloned().unwrap_or_default();
    let kong_month = kong_wang_table.get(1).cloned().unwrap_or_default();
    let kong_day = kong_wang_table.get(2).cloned().unwrap_or_default();

    // 九宫飞星
    let nine_star_desc = pick_after(&text, &["九宫飞星"]);

    // 星宿 / 的呼
    let star_sign = pick_after(&text, &["今日星宿"]);
    let ri_hu = pick_after(&text, &["的呼勿近"]);

    // 冲合
    let chong_he_block = regex::Regex::new(r"今日冲合\s*\n([\s\S]*?)\n\s*\n三煞方")
        .ok()
        .and_then(|re| re.captures(&text))
        .map(|c| c.get(1).map(|m| m.as_str().to_string()).unwrap_or_default())
        .unwrap_or_default();
    let chong_he: Vec<String> = chong_he_block
        .split(|c: char| c.is_whitespace())
        .filter(|t| t.starts_with("与肖"))
        .map(|t| t.to_string())
        .collect();

    // 三煞
    let san_sha_year = pick_after(&text, &["本年三煞"]);
    let san_sha_month = pick_after(&text, &["本月三煞"]);
    let san_sha_day = pick_after(&text, &["今日三煞"]);

    // 七煞（"年七煞："格式）
    let qi_sha_year = regex::Regex::new(r"年七煞[：:]\s*(\S{1,6})")
        .ok()
        .and_then(|re| re.captures(&text))
        .and_then(|c| c.get(1))
        .map(|m| m.as_str().to_string())
        .unwrap_or_default();
    let qi_sha_month = regex::Regex::new(r"月七煞[：:]\s*(\S{1,6})")
        .ok()
        .and_then(|re| re.captures(&text))
        .and_then(|c| c.get(1))
        .map(|m| m.as_str().to_string())
        .unwrap_or_default();
    let qi_sha_day = regex::Regex::new(r"日七煞[：:]\s*(\S{1,6})")
        .ok()
        .and_then(|re| re.captures(&text))
        .and_then(|c| c.get(1))
        .map(|m| m.as_str().to_string())
        .unwrap_or_default();

    // 岁煞 / 月煞
    let sui_sha = regex::Regex::new(r"本年岁煞[：:]\s*(\S)")
        .ok()
        .and_then(|re| re.captures(&text))
        .and_then(|c| c.get(1))
        .map(|m| m.as_str().to_string())
        .unwrap_or_default();
    let yue_sha = regex::Regex::new(r"月煞[：:]\s*(\S)")
        .ok()
        .and_then(|re| re.captures(&text))
        .and_then(|c| c.get(1))
        .map(|m| m.as_str().to_string())
        .unwrap_or_default();

    // 河图洛书
    let luoshu_poem = pick_after(&text, &["今日河图洛书九星吉凶"]);

    // 卦象
    let gua_name = pick_after(&text, &["今日卦象"]);

    // 十二神所主 / 二十八宿歌诀
    let twelve_star_poem = pick_after(&text, &["今日十二神吉凶所主"]);
    let star_sign_poem = pick_after(&text, &["今日二十八星宿吉凶"]);

    // 地母经 / 丰歉歌
    let dimu: Vec<String> = regex::Regex::new(r"地母经卜曰\s*\n([\s\S]*?)\n\s*\n地母经诗曰")
        .ok()
        .and_then(|re| re.captures(&text))
        .map(|c| c.get(1).map(|m| m.as_str().to_string()).unwrap_or_default())
        .map(|s| {
            s.lines()
                .map(|x| x.trim().to_string())
                .filter(|x| !x.is_empty() && x.chars().count() >= 4)
                .collect()
        })
        .unwrap_or_default();
    let dimu_poem: Vec<String> = regex::Regex::new(r"地母经诗曰\s*\n([\s\S]*?)\n\s*\n七月丰歉歌")
        .ok()
        .and_then(|re| re.captures(&text))
        .map(|c| c.get(1).map(|m| m.as_str().to_string()).unwrap_or_default())
        .map(|s| {
            s.lines()
                .map(|x| x.trim().to_string())
                .filter(|x| !x.is_empty() && x.chars().count() >= 4)
                .collect()
        })
        .unwrap_or_default();
    let harvest: Vec<String> = regex::Regex::new(r"七月丰歉歌\s*\n([\s\S]*?)\n时辰")
        .ok()
        .and_then(|re| re.captures(&text))
        .map(|c| c.get(1).map(|m| m.as_str().to_string()).unwrap_or_default())
        .map(|s| {
            s.lines()
                .map(|x| x.trim().to_string())
                .filter(|x| !x.is_empty() && x.chars().count() >= 4)
                .collect()
        })
        .unwrap_or_default();

    // ===== 十二时辰完整明细（直接从 HTML 表格解析） =====
    let hour_rows = parse_hour_table(&html);
    let shichens = [
        "子", "丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥",
    ];
    let time_ranges = [
        "23:00-00:59",
        "01:00-02:59",
        "03:00-04:59",
        "05:00-06:59",
        "07:00-08:59",
        "09:00-10:59",
        "11:00-12:59",
        "13:00-14:59",
        "15:00-16:59",
        "17:00-18:59",
        "19:00-20:59",
        "21:00-22:59",
    ];
    let get_row =
        |label: &str| -> Vec<String> { hour_rows.get(label).cloned().unwrap_or_default() };
    let split_words = |s: &str| -> Vec<String> {
        s.split(|c: char| c == ' ' || c == '\t' || c == '　')
            .map(|t| t.trim().to_string())
            .filter(|t| !t.is_empty())
            .collect()
    };
    let mut hours: Vec<serde_json::Value> = Vec::with_capacity(12);
    for (i, sc) in shichens.iter().enumerate() {
        let get = |k: &str| -> String { get_row(k).get(i).cloned().unwrap_or_default() };
        let fortune = get("吉凶");
        let fortune_str: &str = if fortune.contains("吉") && !fortune.contains("凶") {
            "吉"
        } else if fortune.contains("凶") {
            "凶"
        } else {
            ""
        };
        hours.push(serde_json::json!({
            "shichen": sc,
            "timeRange": time_ranges.get(i).copied().unwrap_or(""),
            "ganzhi": get("八字"),
            "starGod": get("星神"),
            "chong": get("正冲"),
            "fortune": fortune_str,
            "zodiac": get("生肖"),
            "luckyGods": split_words(&get("吉神")),
            "evilGods": split_words(&get("凶煞")),
            "yi": split_words(&get("时宜")),
            "ji": split_words(&get("时忌")),
            "wuxing": get("五行"),
            "shaDirection": get("煞方"),
            "caiShen": get("财神"),
            "xiShen": get("喜神"),
            "wuxingPct": Vec::<f64>::new(),
        }));
    }

    // 构造结果：空串/空数组/空子项对象不写入，避免前端 `|| fallback` 被 truthy 空容器截获
    let mut obj = serde_json::Map::new();
    obj.insert("date".into(), serde_json::Value::String(date.clone()));
    for (k, v) in [
        ("lunar", &lunar_full),
        ("ganzhiYear", &ganzhi_year),
        ("ganzhiMonth", &ganzhi_month),
        ("ganzhiDay", &ganzhi_day),
        ("zodiac", &zodiac),
        ("constellation", &constellation),
        ("wuxingYear", &wuxing_year),
        ("wuxingMonth", &wuxing_month),
        ("wuxingDay", &wuxing_day),
        ("wuxingNumeric", &wuxing_numeric),
        ("solarFull", &solar_full),
        ("lunarFull", &lunar_full),
        ("pillars", &pillars),
        ("dutyGod", &duty_god),
        ("twelveStar", &twelve_star),
        ("liuYao", &liu_yao),
        ("riLu", &ri_lu),
        ("caiShen", &cai_shen),
        ("xiShen", &xi_shen),
        ("fuShen", &fu_shen),
        ("chong", &chong),
        ("starSign", &star_sign),
        ("riHu", &ri_hu),
        ("twelveStarPoem", &twelve_star_poem),
        ("starSignPoem", &star_sign_poem),
    ] {
        if !v.is_empty() {
            obj.insert(k.into(), serde_json::Value::String(v.clone()));
        }
    }
    let t0 = terms.first().cloned().unwrap_or_default();
    let t1 = terms.get(1).cloned().unwrap_or_default();
    if !t0.is_empty() {
        obj.insert("solarTerm".into(), serde_json::json!({"name": t0.split_whitespace().next().unwrap_or(""), "date": t0, "time": ""}));
    }
    if !t1.is_empty() {
        obj.insert("nextSolarTerm".into(), serde_json::json!({"name": t1.split_whitespace().next().unwrap_or(""), "date": t1, "time": ""}));
    }
    if !lunar_year_days_total.is_empty() || !lunar_year_range.is_empty() {
        obj.insert(
            "lunarYearDays".into(),
            serde_json::json!({
                "year": ganzhi_year,
                "total": lunar_year_days_total.parse::<i32>().unwrap_or(0),
                "range": lunar_year_range,
                "passed": lunar_year_passed.parse::<i32>().unwrap_or(0),
                "remaining": lunar_year_remaining.parse::<i32>().unwrap_or(0),
            }),
        );
    }
    if !month_order.is_empty() || !phenology.is_empty() || !phase.is_empty() {
        obj.insert(
            "monthState".into(),
            serde_json::json!({
                "monthOrder": month_order,
                "phenology": phenology,
                "phase": phase,
            }),
        );
    }
    for (k, v) in [
        ("yi", yi),
        ("ji", ji),
        ("luckyGods", lucky_gods),
        ("evilGods", evil_gods),
        ("pengzu", pengzu_lines),
        ("daLianLuckyHours", da_lian_lucky_hours),
        ("chongHe", chong_he),
        ("dimu", dimu),
        ("dimuPoem", dimu_poem),
        ("harvestPoem", harvest),
    ] {
        if !v.is_empty() {
            obj.insert(
                k.into(),
                serde_json::Value::Array(v.into_iter().map(serde_json::Value::String).collect()),
            );
        }
    }
    if !gui_yang.is_empty() || !gui_yin.is_empty() {
        obj.insert(
            "guiShen".into(),
            serde_json::json!({"yang": gui_yang, "yin": gui_yin}),
        );
    }
    if !taishen_month.is_empty() || !taishen_day.is_empty() || !taishen_direction.is_empty() {
        obj.insert("taiShen".into(), serde_json::json!({"month": taishen_month, "day": taishen_day, "direction": taishen_direction}));
    }
    if !kong_year.is_empty() || !kong_month.is_empty() || !kong_day.is_empty() {
        obj.insert(
            "kongWang".into(),
            serde_json::json!({"year": kong_year, "month": kong_month, "day": kong_day}),
        );
    }
    if !nine_star_desc.is_empty() {
        obj.insert("nineStar".into(), serde_json::json!({"name": nine_star_desc.clone(), "description": nine_star_desc, "poem": ""}));
    }
    if !san_sha_year.is_empty() || !san_sha_month.is_empty() || !san_sha_day.is_empty() {
        obj.insert(
            "sanSha".into(),
            serde_json::json!({"year": san_sha_year, "month": san_sha_month, "day": san_sha_day}),
        );
    }
    if !qi_sha_year.is_empty() || !qi_sha_month.is_empty() || !qi_sha_day.is_empty() {
        obj.insert(
            "qiSha".into(),
            serde_json::json!({"year": qi_sha_year, "month": qi_sha_month, "day": qi_sha_day}),
        );
    }
    if !sui_sha.is_empty() || !yue_sha.is_empty() {
        obj.insert(
            "suiSha".into(),
            serde_json::json!({"year": sui_sha, "month": yue_sha}),
        );
    }
    if !luoshu_poem.is_empty() {
        obj.insert(
            "luoshu".into(),
            serde_json::json!({"name": "", "poem": luoshu_poem, "interpretation": ""}),
        );
    }
    if !gua_name.is_empty() {
        obj.insert(
            "gua".into(),
            serde_json::json!({"name": gua_name, "description": ""}),
        );
    }
    if !hour_rows.is_empty() {
        obj.insert("hours".into(), serde_json::Value::Array(hours));
    }
    obj.insert(
        "source".into(),
        serde_json::Value::String("huangli123.net".to_string()),
    );
    Ok(serde_json::Value::Object(obj))
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .setup(|app| {
            naming::setup(app.handle());
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            ai::ai_models,
            ai::ai_chat_stream,
            ai::ai_cancel_stream,
            ai::ai_chat_test,
            kv::kv_load_all,
            kv::kv_read,
            kv::kv_write,
            kv::kv_remove,
            kv::read_profiles,
            kv::write_profiles,
            location_lookup,
            location_regeo,
            huangli_lookup,
            naming::name_search,
            naming::name_lookup,
            naming::name_db_status,
            save_print_html,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}

/// 把打印报告 HTML 写入临时目录，返回文件路径。
/// 桌面端 PDF 导出流程：前端生成完整 HTML → 本命令落盘 →
/// plugin-opener 用系统默认浏览器打开（用户在其中「另存为 PDF」）。
/// WebView2 下 window.open 不可靠，故不走浏览器弹窗。
#[tauri::command]
fn save_print_html(html: String) -> Result<String, String> {
    static PRINT_SEQ: std::sync::atomic::AtomicU64 = std::sync::atomic::AtomicU64::new(0);
    let dir = std::env::temp_dir().join("mingxuan-print");
    std::fs::create_dir_all(&dir).map_err(|e| format!("创建临时目录失败：{e}"))?;
    let seq = PRINT_SEQ.fetch_add(1, std::sync::atomic::Ordering::Relaxed);
    let path = dir.join(format!("report-{}-{seq}.html", chrono_timestamp()));
    kv::atomic_write_file(&path, html.as_bytes()).map_err(|e| format!("写入打印文件失败：{e}"))?;
    Ok(path.to_string_lossy().to_string())
}

fn chrono_timestamp() -> u64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn huangli_ganzhi_and_nayin_parse_three_char_nayin() {
        let text = "公历2026年7月18日\n丙午年\n属马\n天河水\n乙未月\n属羊\n沙中金\n癸巳日\n属蛇\n长流水\n老黄历所宜\n";
        let re = regex::Regex::new(r"(\w{2})年\s*属\w\s*(\w{4})").unwrap();
        assert!(re.captures(text).is_none());
        assert!(regex::Regex::new(r"\w{2}").unwrap().is_match("丙午"));

        let parsed = parse_ganzhi_nayin(text);
        assert_eq!(parsed[0], ("丙午".to_string(), "天河水".to_string()));
        assert_eq!(parsed[1], ("乙未".to_string(), "沙中金".to_string()));
        assert_eq!(parsed[2], ("癸巳".to_string(), "长流水".to_string()));
    }

    #[test]
    fn save_print_html_does_not_overwrite_same_millisecond() {
        let p1 = save_print_html("<p>1</p>".to_string()).unwrap();
        let p2 = save_print_html("<p>2</p>".to_string()).unwrap();
        assert_ne!(p1, p2);
        assert!(std::fs::read_to_string(&p1).unwrap().contains('1'));
        assert!(std::fs::read_to_string(&p2).unwrap().contains('2'));
        let _ = std::fs::remove_file(p1);
        let _ = std::fs::remove_file(p2);
    }
}

/// 简易 URL 编码
fn urlencoding(s: &str) -> String {
    let mut out = String::with_capacity(s.len());
    for b in s.bytes() {
        match b {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' => {
                out.push(b as char);
            }
            _ => out.push_str(&format!("%{:02X}", b)),
        }
    }
    out
}
