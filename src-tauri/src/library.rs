use crate::{
    error,
    games::{self, DetectedGame},
    task, Result,
};
use serde_json::{json, Value};
use std::{
    path::{Path, PathBuf},
    sync::Mutex,
    time::UNIX_EPOCH,
};
use tauri::Manager;

static LOCAL: Mutex<Vec<DetectedGame>> = Mutex::new(Vec::new());
pub fn remember(found: &[DetectedGame]) -> error::Result<()> {
    *LOCAL
        .lock()
        .map_err(|_| error::AppError::Msg("Bibliothèque indisponible".into()))? = found.to_vec();
    Ok(())
}
pub fn validate(id: &str, path: &str) -> error::Result<()> {
    if LOCAL
        .lock()
        .is_ok_and(|list| list.iter().any(|g| g.id == id && g.save_path == path))
    {
        Ok(())
    } else {
        error::msg("Dossier inconnu. Relancez la détection.")
    }
}

#[tauri::command]
pub async fn local_files(id: String) -> Result<Vec<Value>> {
    task(move |state| {
        let root = LOCAL
            .lock()
            .map_err(|_| "Bibliothèque indisponible")?
            .iter()
            .find(|g| g.id == id && !g.missing)
            .map(|g| PathBuf::from(&g.save_path))
            .ok_or("Jeu introuvable")?;
        files_in(state, root, 12)
    })
    .await
}
#[tauri::command]
pub async fn editor_files(ids: Vec<String>) -> Result<Vec<Value>> {
    task(move |state| {
        let games: Vec<_> = LOCAL
            .lock()
            .map_err(|_| "Bibliothèque indisponible")?
            .iter()
            .filter(|g| !g.missing && ids.contains(&g.id))
            .map(|g| (g.id.clone(), PathBuf::from(&g.save_path)))
            .collect();
        let mut files = vec![];
        let mut seen = std::collections::HashSet::new();
        state.found.clear();
        for (id, root) in games {
            if let Ok(rows) = scan_files(root, 12) {
                for mut row in rows {
                    let Some(path) = row["path"].as_str() else {
                        continue;
                    };
                    if seen.insert(path.to_owned()) {
                        state.found.push(PathBuf::from(path));
                        row["group"] = json!(id);
                        files.push(row)
                    }
                }
            }
        }
        files.sort_by_key(|v| std::cmp::Reverse(v["when"].as_u64()));
        Ok(files)
    })
    .await
}
pub(crate) fn files_in(
    state: &mut crate::Workspace,
    root: PathBuf,
    depth: usize,
) -> Result<Vec<Value>> {
    let rows = scan_files(root, depth)?;
    state.found = rows
        .iter()
        .filter_map(|row| row["path"].as_str().map(PathBuf::from))
        .collect();
    Ok(rows)
}
fn scan_files(root: PathBuf, depth: usize) -> Result<Vec<Value>> {
    if !root.symlink_metadata().is_ok_and(|m| m.is_dir()) {
        return Err("Dossier indisponible".into());
    }
    let labels = if crate::wgs::is_wgs_path(&root) {
        crate::wgs::index_wgs_blobs(&root)
    } else {
        Default::default()
    };
    let mut files = vec![];
    for entry in walkdir::WalkDir::new(&root)
        .max_depth(depth)
        .follow_links(false)
        .into_iter()
        .filter_entry(|e| e.file_name() != "Save Editor Backups")
        .take(30000)
        .flatten()
    {
        if !entry.file_type().is_file() {
            continue;
        }
        let p = entry.path();
        let ext = p
            .extension()
            .unwrap_or_default()
            .to_string_lossy()
            .to_ascii_lowercase();
        if games::NOT_SAVE_EXT.contains(&ext.as_str()) && ext != "txt"
            || p.to_string_lossy().contains(".savevault")
        {
            continue;
        }
        let Ok(meta) = entry.metadata() else { continue };
        if meta.len() == 0 || meta.len() > 512 * 1024 * 1024 {
            continue;
        }

        let relative = p.strip_prefix(&root).unwrap_or(p).to_string_lossy();
        let label = labels
            .get(p)
            .map(|name| format!("{name} · {relative}"))
            .unwrap_or_else(|| relative.into_owned());
        files.push(json!({"label":label,"path":p,"size":meta.len(),
                "when":meta.modified().ok().and_then(|m|m.duration_since(UNIX_EPOCH).ok()).map(|d|d.as_secs())}));
    }
    files.sort_by_key(|v| std::cmp::Reverse(v["when"].as_u64()));
    Ok(files)
}

#[tauri::command]
pub async fn paths(query: String, offset: usize) -> Result<Value> {
    tauri::async_runtime::spawn_blocking(move || {
        let q = query.to_lowercase();
        let mut count = 0;
        let mut items = vec![];
        for g in games::database() {
            if !q.is_empty()
                && !g.name.to_lowercase().contains(&q)
                && !g.paths.iter().any(|p| p.to_lowercase().contains(&q))
            {
                continue;
            }
            if (offset..offset.saturating_add(40)).contains(&count) {
                items.push(json!({"name":g.name,"paths":g.paths,"steam":g.steam_app_id}));
            }
            count += 1;
        }
        json!({"total":count,"items":items})
    })
    .await
    .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn allow_cover(app: tauri::AppHandle, path: String) -> Result<()> {
    let p = Path::new(&path);
    let ext = p
        .extension()
        .unwrap_or_default()
        .to_string_lossy()
        .to_ascii_lowercase();
    if !matches!(
        ext.as_str(),
        "png" | "jpg" | "jpeg" | "gif" | "webp" | "avif" | "bmp"
    ) || !p.symlink_metadata().is_ok_and(|m| m.is_file())
    {
        return Err("Image locale indisponible".into());
    }
    app.asset_protocol_scope()
        .allow_file(p)
        .map_err(|e| e.to_string())
}
#[tauri::command]
pub async fn pick_path(
    app: tauri::AppHandle,
    kind: String,
    default_name: Option<String>,
) -> Result<Option<String>> {
    tauri::async_runtime::spawn_blocking(move || {
        let d = rfd::FileDialog::new();
        let p = match kind.as_str() {
            "folder" => d.pick_folder(),
            "zip" => d.add_filter("ZIP", &["zip"]).pick_file(),
            "cover" => d
                .add_filter(
                    "Images",
                    &["png", "jpg", "jpeg", "webp", "bmp", "avif", "gif"],
                )
                .pick_file(),
            "save" => d
                .set_file_name(default_name.unwrap_or_default())
                .save_file(),
            "file" => d.pick_file(),
            _ => return Err("Sélection inconnue".into()),
        };
        let Some(p) = p else { return Ok(None) };
        let path = p.to_string_lossy().into_owned();
        if kind == "cover" {
            allow_cover(app, path.clone())?
        }
        Ok(Some(path))
    })
    .await
    .map_err(|e| e.to_string())?
}

// Une installation n'est jamais utilisée comme destination d'écriture.
fn steam_install(folder: &Path, text: &str) -> Option<Value> {
    let read = |key: &str| {
        text.lines().find_map(|line| {
            let mut fields = line.split('"');
            fields.next()?;
            if !fields.next()?.eq_ignore_ascii_case(key) {
                return None;
            }
            fields.nth(1)
        })
    };
    let id = read("appid")?.parse::<u32>().ok()?;
    let dir = read("installdir")?;
    let name = read("name")?;
    if id == 228980
        || name.starts_with("Steamworks ")
        || !matches!(
            Path::new(dir).components().collect::<Vec<_>>().as_slice(),
            [std::path::Component::Normal(_)]
        )
    {
        return None;
    }
    let path = folder.join("common").join(dir);
    if !path.is_dir() {
        return None;
    }
    Some(json!({"name":name,"steam":id,"launcher":"Steam","path":path}))
}
#[tauri::command]
pub async fn installations() -> Result<Vec<Value>> {
    tauri::async_runtime::spawn_blocking(|| {
        let mut rows = vec![];
        for root in games::steam_libraries() {
            let folder = root.join("steamapps");
            let Ok(entries) = std::fs::read_dir(&folder) else {
                continue;
            };
            for f in entries.flatten() {
                let file = f.file_name().to_string_lossy().to_ascii_lowercase();
                if !file.starts_with("appmanifest_") || !file.ends_with(".acf") {
                    continue;
                }
                if let Ok(text) = std::fs::read_to_string(f.path()) {
                    if let Some(item) = steam_install(&folder, &text) {
                        rows.push(item)
                    }
                }
            }
        }
        if let Some(base) = std::env::var_os("ProgramData") {
            let epic = PathBuf::from(base).join("Epic/EpicGamesLauncher/Data/Manifests");
            if let Ok(entries) = std::fs::read_dir(epic) {
                for f in entries.flatten() {
                    if f.path().extension().is_none_or(|x| x != "item") {
                        continue;
                    }
                    let Ok(bytes) = std::fs::read(f.path()) else {
                        continue;
                    };
                    let Ok(v) = serde_json::from_slice::<Value>(&bytes) else {
                        continue;
                    };
                    let (Some(name), Some(dir)) =
                        (v["DisplayName"].as_str(), v["InstallLocation"].as_str())
                    else {
                        continue;
                    };
                    if v["bIsIncompleteInstall"] != true
                        && Path::new(dir).is_absolute()
                        && Path::new(dir).is_dir()
                        && v["LaunchExecutable"]
                            .as_str()
                            .is_some_and(|s| !s.is_empty())
                    {
                        rows.push(
                            json!({"name":name,"steam":null,"launcher":"Epic Games","path":dir}),
                        );
                    }
                }
            }
        }
        rows.sort_by_cached_key(|v| v["name"].as_str().unwrap_or_default().to_lowercase());
        rows.dedup_by(|a, b| a["path"] == b["path"]);
        rows
    })
    .await
    .map_err(|e| e.to_string())
}
#[test]
fn installation_requires_real_folder() {
    let tmp = std::env::temp_dir().join(format!("sv-install-{}", std::process::id()));
    let manifest = "\"appid\" \"42\"\n\"installdir\" \"Test\"\n\"name\" \"My Game\"";
    assert!(steam_install(&tmp, manifest).is_none());
    std::fs::create_dir_all(tmp.join("common/Test")).unwrap();
    let game = steam_install(&tmp, manifest).unwrap();
    assert_eq!(game["name"], "My Game");
    assert_eq!(game["steam"], 42);
    std::fs::remove_dir_all(&tmp).unwrap();
}

#[tauri::command]
pub async fn pick_covers(app: tauri::AppHandle) -> Result<Vec<(String, String)>> {
    tauri::async_runtime::spawn_blocking(move || {
        let mut covers = vec![];
        let Some(folder) = rfd::FileDialog::new().pick_folder() else {
            return Ok(covers);
        };
        let entries = std::fs::read_dir(folder).map_err(|e| e.to_string())?;
        for entry in entries.flatten().take(10000) {
            let path = entry.path();
            let Some(stem) = path.file_stem() else {
                continue;
            };
            let file = path.to_string_lossy().to_string();
            if allow_cover(app.clone(), file.clone()).is_ok() {
                covers.push((stem.to_string_lossy().to_string(), file));
            }
        }
        Ok(covers)
    })
    .await
    .map_err(|e| e.to_string())?
}
