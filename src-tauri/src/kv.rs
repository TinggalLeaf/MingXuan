//! 统一 KV 文件存储：每 key 一个 JSON 文件，写临时文件后 rename 原子替换。

use parking_lot::Mutex;
use std::fs::{self, File};
use std::io::Write;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};
use tauri::Manager;

const FILE_SUFFIX: &str = ".json";
static IO_LOCK: Mutex<()> = parking_lot::const_mutex(());
static TMP_COUNTER: AtomicU64 = AtomicU64::new(0);

pub fn validate_key(key: &str) -> Result<(), String> {
    if key.is_empty() || key.len() > 200 {
        return Err("KV key 长度须为 1–200 字节".to_string());
    }
    if key.starts_with('.') || key.contains("..") {
        return Err(format!("非法 KV key：{key}"));
    }
    if !key
        .chars()
        .all(|c| c.is_ascii_alphanumeric() || matches!(c, '.' | '_' | '-'))
    {
        return Err(format!(
            "KV key 仅允许字母、数字、点、下划线、连字符：{key}"
        ));
    }
    Ok(())
}

fn kv_dir(base_dir: &Path) -> PathBuf {
    base_dir.join("kv")
}

fn key_path(dir: &Path, key: &str) -> Result<PathBuf, String> {
    validate_key(key)?;
    Ok(kv_dir(dir).join(format!("{key}{FILE_SUFFIX}")))
}

/// 原子写入任意目标文件（调用方已持有 IO_LOCK 时勿重复调用带锁包装）。
fn atomic_write_unlocked(path: &Path, data: &[u8]) -> Result<(), String> {
    let parent = path
        .parent()
        .ok_or_else(|| format!("无效文件路径：{}", path.display()))?;
    fs::create_dir_all(parent).map_err(|e| format!("创建目录失败（{}）：{e}", parent.display()))?;
    let file_name = path
        .file_name()
        .map(|s| s.to_string_lossy().to_string())
        .unwrap_or_else(|| "kv".to_string());
    let seq = TMP_COUNTER.fetch_add(1, Ordering::Relaxed);
    let tmp = parent.join(format!(".{file_name}.{}.{seq}.tmp", std::process::id()));

    let write_result = (|| -> Result<(), String> {
        let mut f = File::create(&tmp).map_err(|e| format!("创建临时文件失败：{e}"))?;
        f.write_all(data)
            .map_err(|e| format!("写入临时文件失败：{e}"))?;
        f.sync_all().map_err(|e| format!("刷盘失败：{e}"))?;
        drop(f);
        match fs::rename(&tmp, path) {
            Ok(()) => Ok(()),
            Err(first_err) => {
                // Unix rename 直接原子替换；Windows 对已存在目标需先移除再替换。
                if path.exists() {
                    fs::remove_file(path).map_err(|e| format!("替换旧文件失败：{e}"))?;
                    fs::rename(&tmp, path).map_err(|e| format!("原子重命名失败：{e}"))?;
                    Ok(())
                } else {
                    Err(format!("原子重命名失败：{first_err}"))
                }
            }
        }
    })();

    if write_result.is_err() {
        let _ = fs::remove_file(&tmp);
    }
    write_result
}

pub fn atomic_write_file(path: &Path, data: &[u8]) -> Result<(), String> {
    let _guard = IO_LOCK.lock();
    atomic_write_unlocked(path, data)
}

fn kv_load_all_in(base_dir: &Path) -> Result<Vec<(String, String)>, String> {
    let _guard = IO_LOCK.lock();
    let dir = kv_dir(base_dir);
    if !dir.exists() {
        return Ok(Vec::new());
    }
    fs::create_dir_all(&dir).map_err(|e| format!("创建 KV 目录失败：{e}"))?;
    let mut out = Vec::new();
    for entry in fs::read_dir(&dir).map_err(|e| format!("读取 KV 目录失败：{e}"))? {
        let entry = entry.map_err(|e| format!("读取 KV 目录项失败：{e}"))?;
        let ft = entry
            .file_type()
            .map_err(|e| format!("读取文件类型失败：{e}"))?;
        if !ft.is_file() {
            continue;
        }
        let name = entry.file_name().to_string_lossy().to_string();
        let Some(key) = name.strip_suffix(FILE_SUFFIX) else {
            continue;
        };
        if validate_key(key).is_err() {
            continue;
        }
        let value = fs::read_to_string(entry.path())
            .map_err(|e| format!("读取 KV 文件 {name} 失败：{e}"))?;
        out.push((key.to_string(), value));
    }
    out.sort_by(|a, b| a.0.cmp(&b.0));
    Ok(out)
}

fn kv_read_in(base_dir: &Path, key: &str) -> Result<Option<String>, String> {
    let _guard = IO_LOCK.lock();
    let path = key_path(base_dir, key)?;
    match fs::read_to_string(&path) {
        Ok(s) => Ok(Some(s)),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(None),
        Err(e) => Err(format!("读取 KV 失败：{e}")),
    }
}

fn kv_write_in(base_dir: &Path, key: &str, value: &str) -> Result<(), String> {
    let path = key_path(base_dir, key)?;
    let _guard = IO_LOCK.lock();
    atomic_write_unlocked(&path, value.as_bytes())
}

fn kv_remove_in(base_dir: &Path, key: &str) -> Result<(), String> {
    let path = key_path(base_dir, key)?;
    let _guard = IO_LOCK.lock();
    match fs::remove_file(&path) {
        Ok(()) => Ok(()),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(()),
        Err(e) => Err(format!("删除 KV 失败：{e}")),
    }
}

fn app_data_dir(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    app.path()
        .app_data_dir()
        .map_err(|e| format!("无法定位应用数据目录：{e}"))
}

async fn run_blocking_io<T: Send + 'static>(
    f: impl FnOnce() -> Result<T, String> + Send + 'static,
) -> Result<T, String> {
    tauri::async_runtime::spawn_blocking(f)
        .await
        .map_err(|e| format!("文件存储任务异常：{e}"))?
}

#[tauri::command]
pub async fn kv_load_all(app: tauri::AppHandle) -> Result<Vec<(String, String)>, String> {
    let dir = app_data_dir(&app)?;
    run_blocking_io(move || kv_load_all_in(&dir)).await
}

#[tauri::command]
pub async fn kv_read(app: tauri::AppHandle, key: String) -> Result<Option<String>, String> {
    let dir = app_data_dir(&app)?;
    run_blocking_io(move || kv_read_in(&dir, &key)).await
}

#[tauri::command]
pub async fn kv_write(app: tauri::AppHandle, key: String, value: String) -> Result<(), String> {
    let dir = app_data_dir(&app)?;
    run_blocking_io(move || kv_write_in(&dir, &key, &value)).await
}

#[tauri::command]
pub async fn kv_remove(app: tauri::AppHandle, key: String) -> Result<(), String> {
    let dir = app_data_dir(&app)?;
    run_blocking_io(move || kv_remove_in(&dir, &key)).await
}

fn profiles_path(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    Ok(app_data_dir(app)?.join("profiles.json"))
}

#[tauri::command]
pub async fn read_profiles(app: tauri::AppHandle) -> Result<String, String> {
    let path = profiles_path(&app)?;
    run_blocking_io(move || {
        let _guard = IO_LOCK.lock();
        match fs::read_to_string(&path) {
            Ok(s) => Ok(s),
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok("[]".to_string()),
            Err(e) => Err(format!("读取存档失败：{e}")),
        }
    })
    .await
}

#[tauri::command]
pub async fn write_profiles(app: tauri::AppHandle, json: String) -> Result<(), String> {
    let path = profiles_path(&app)?;
    run_blocking_io(move || atomic_write_file(&path, json.as_bytes())).await
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::atomic::{AtomicU64, Ordering};

    static DIR_SEQ: AtomicU64 = AtomicU64::new(0);

    fn temp_base(label: &str) -> PathBuf {
        let seq = DIR_SEQ.fetch_add(1, Ordering::Relaxed);
        let nanos = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap_or_default()
            .as_nanos();
        std::env::temp_dir().join(format!(
            "mingxuan-kv-{label}-{}-{nanos}-{seq}",
            std::process::id()
        ))
    }

    #[test]
    fn kv_atomic_roundtrip_overwrite_remove_and_no_tmp_residue() {
        let base = temp_base("roundtrip");
        assert!(kv_load_all_in(&base).unwrap().is_empty());
        kv_write_in(&base, "mingxuan.test.a", "{\"v\":\"梦境\"}").unwrap();
        assert_eq!(
            kv_read_in(&base, "mingxuan.test.a").unwrap().as_deref(),
            Some("{\"v\":\"梦境\"}")
        );
        kv_write_in(&base, "mingxuan.test.a", "{\"v\":2}").unwrap();
        kv_write_in(&base, "mingxuan.test.b", "[1,2,3]").unwrap();
        assert_eq!(
            kv_load_all_in(&base).unwrap(),
            vec![
                ("mingxuan.test.a".to_string(), "{\"v\":2}".to_string()),
                ("mingxuan.test.b".to_string(), "[1,2,3]".to_string()),
            ]
        );
        kv_remove_in(&base, "mingxuan.test.a").unwrap();
        kv_remove_in(&base, "mingxuan.test.a").unwrap();
        assert_eq!(kv_read_in(&base, "mingxuan.test.a").unwrap(), None);

        let kv_dir_entries: Vec<String> = fs::read_dir(base.join("kv"))
            .unwrap()
            .map(|e| e.unwrap().file_name().to_string_lossy().to_string())
            .collect();
        assert_eq!(kv_dir_entries, vec!["mingxuan.test.b.json".to_string()]);
        let _ = fs::remove_dir_all(base);
    }

    #[test]
    fn kv_rejects_path_traversal_and_illegal_keys() {
        for bad in [
            "",
            "..",
            "../x",
            "a/b",
            "a\\b",
            "a..b",
            ".hidden",
            "中文key",
            "a b",
        ] {
            assert!(validate_key(bad).is_err(), "should reject {bad:?}");
        }
        assert!(validate_key("mingxuan.ai.settings_2-ok").is_ok());

        let base = temp_base("traversal");
        assert!(kv_write_in(&base, "../escape", "x").is_err());
        assert!(!base.parent().unwrap().join("escape.json").exists());
        let _ = fs::remove_dir_all(base);
    }
}
