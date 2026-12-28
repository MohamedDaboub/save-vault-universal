#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod advanced;
mod backup;
mod binary_fields;
mod catalog;
mod codecs;
mod covers;
mod dat1;
mod discovery;
mod document;
mod error;
mod games;
mod hogwarts;
mod library;
mod media;
mod northlight;
mod okami;
mod panel;
mod probes;
mod profile_scan;
mod slots;
mod updates;
mod vault;
mod wgs;
use document::{Change, Document};
use serde_json::{json, Value};
use std::{path::PathBuf, sync::Mutex, time::UNIX_EPOCH};
use universal_save_editor::{games as supported, i18n};

type Result<T> = std::result::Result<T, String>;
#[derive(Default)]
struct Workspace {
    parked: Vec<Document>,
    doc: Option<Document>,
    revision: u32,
    found: Vec<PathBuf>,
    recent: Vec<PathBuf>,
}
impl Workspace {
    fn summary(&self) -> Result<Value> {
        let mut v = self.doc.as_ref().ok_or("Aucun fichier ouvert")?.summary();
        v["revision"] = self.revision.into();
        v["recent"] = json!(self.recent);
        Ok(v)
    }
    fn current(&mut self, revision: u32) -> Result<&mut Document> {
        if self.revision != revision {
            return Err("La session a changé. Rouvrez la sauvegarde.".into());
        }
        self.doc
            .as_mut()
            .ok_or_else(|| "Ouvrez une sauvegarde.".into())
    }
    fn load(&mut self, path: PathBuf) -> Result<Value> {
        if self.doc.as_ref().is_some_and(|d| d.path == path) {
            return self.summary();
        }
        let next = if let Some(i) = self.parked.iter().position(|d| d.path == path) {
            self.parked.remove(i)
        } else {
            if self.parked.len() >= 5 {
                return Err("Fermez un onglet avant d’ouvrir un autre fichier.".into());
            }
            Document::open(path.clone())?
        };
        self.activate(next)
    }
    fn activate(&mut self, next: Document) -> Result<Value> {
        let path = next.path.clone();
        if let Some(mut old) = self.doc.replace(next) {
            old.panel = None;
            self.parked.push(old)
        }
        self.recent.retain(|p| p != &path);
        self.recent.insert(0, path);
        self.recent.truncate(6);
        self.revision += 1;
        self.summary()
    }
}
static WORKSPACE: Mutex<Workspace> = Mutex::new(Workspace {
    parked: vec![],
    doc: None,
    revision: 0,
    found: vec![],
    recent: vec![],
});
async fn task<T: Send + 'static>(
    f: impl FnOnce(&mut Workspace) -> Result<T> + Send + 'static,
) -> Result<T> {
    tauri::async_runtime::spawn_blocking(move || {
        let mut state = WORKSPACE.lock().unwrap_or_else(|e| e.into_inner());
        f(&mut state)
    })
    .await
    .map_err(|_| "Le moteur n’a pas pu lire ce fichier.".to_owned())?
}

#[tauri::command]
async fn catalog(lang: Option<String>) -> Result<Vec<Value>> {
    task(move |_| {
        i18n::set(Some(lang.as_deref().unwrap_or("fr")));
        Ok(catalog::catalog())
    })
    .await
}

#[tauri::command]
async fn locate(id: usize) -> Result<Vec<Value>> {
    task(move |state| {
        let game = supported::GAMES.get(id).ok_or("Jeu inconnu")?;
        let mut found = supported::find_locating(game).0;
        if let Some(prefix) = discovery::ubi_family(game.name) {
            found.retain(|f| {
                f.path
                    .parent()
                    .and_then(discovery::ubi_title)
                    .is_some_and(|x| x.starts_with(prefix))
            });
        }
        state.found = found.iter().map(|f| f.path.clone()).collect();
        Ok(found.iter().map(|f|json!({"path":f.path,"label":f.label,"size":f.size,
            "when":f.modified.and_then(|m|m.duration_since(UNIX_EPOCH).ok()).map(|d|d.as_secs())
        })).collect())
    })
    .await
}

#[tauri::command]
async fn open_save(
    app: tauri::AppHandle,
    source: String,
    path: Option<String>,
) -> Result<Option<Value>> {
    task(move |state| {
        let path = match source.as_str() {
            "example" => {
                use tauri::Manager;
                let dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
                std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
                let file = dir.join("exemple.json");
                if !file.exists() {
                    universal_save_editor::backups::write_verified(
                        &file,
                        include_bytes!("../../public/exemple.json"),
                        false,
                    )?;
                }
                file
            }
            "picker" => match rfd::FileDialog::new()
                .set_title("Ouvrir une sauvegarde")
                .pick_file()
            {
                Some(p) => p,
                None => return Ok(None),
            },
            "recent"
                if state
                    .parked
                    .iter()
                    .any(|d| Some(d.path.to_string_lossy().as_ref()) == path.as_deref()) =>
            {
                PathBuf::from(path.unwrap())
            }
            "recent" | "found" => {
                let allowed = if source == "recent" {
                    &state.recent
                } else {
                    &state.found
                };
                allowed
                    .iter()
                    .find(|p| Some(p.to_string_lossy().as_ref()) == path.as_deref())
                    .cloned()
                    .ok_or("Sélection expirée")?
            }
            _ => return Err("Source inconnue".into()),
        };
        state.load(path).map(Some)
    })
    .await
}

#[tauri::command]
async fn fields(
    revision: u32,
    search: String,
    filter: String,
    page: usize,
    section: String,
) -> Result<Value> {
    task(move |state| {
        Ok(state
            .current(revision)?
            .section_fields(&search, &filter, page, &section))
    })
    .await
}

#[tauri::command]
async fn save(revision: u32, changes: Vec<Change>) -> Result<Value> {
    task(move |state| {
        state.current(revision)?.save(changes)?;
        state.revision += 1;
        state.summary()
    })
    .await
}

#[tauri::command]
async fn backup(revision: u32, name: String) -> Result<Value> {
    task(move |state| {
        state.current(revision)?.backup(&name)?;
        state.summary()
    })
    .await
}

#[tauri::command]
async fn restore(revision: u32, key: String) -> Result<Value> {
    task(move |state| {
        state.current(revision)?.restore(&key)?;
        state.revision += 1;
        state.summary()
    })
    .await
}

#[tauri::command]
async fn forget_tab(path: PathBuf) -> Result<()> {
    task(move |s| {
        s.parked.retain(|d| d.path != path);
        Ok(())
    })
    .await
}
#[tauri::command]
async fn unlock_save(revision: u32, password: String) -> Result<Value> {
    task(move |s| {
        s.current(revision)?.unlock(password)?;
        s.revision += 1;
        s.summary()
    })
    .await
}
#[tauri::command]
async fn reload_save(revision: u32) -> Result<Value> {
    task(move |s| {
        let path = s.current(revision)?.path.clone();
        s.doc = Some(Document::open(path)?);
        s.revision += 1;
        s.summary()
    })
    .await
}
#[tauri::command]
async fn reveal_save(revision: u32) -> Result<()> {
    task(move |s| {
        let file = &s.current(revision)?.path;
        if !file.is_file() {
            return Err("Fichier indisponible".into());
        }
        #[cfg(windows)]
        std::process::Command::new("explorer.exe")
            .arg("/select,")
            .arg(file)
            .spawn()
            .map_err(|e| e.to_string())?;
        #[cfg(target_os = "macos")]
        std::process::Command::new("open")
            .arg("-R")
            .arg(file)
            .spawn()
            .map_err(|e| e.to_string())?;
        #[cfg(target_os = "linux")]
        std::process::Command::new("xdg-open")
            .arg(file.parent().ok_or("Dossier absent")?)
            .spawn()
            .map_err(|e| e.to_string())?;
        Ok(())
    })
    .await
}
fn main() {
    let args: Vec<_> = std::env::args().skip(1).collect();
    if args.first().is_some_and(|a| {
        matches!(
            a.as_str(),
            "info"
                | "list"
                | "get"
                | "set"
                | "decode"
                | "encode"
                | "games"
                | "backup"
                | "backups"
                | "restore"
                | "presets"
        )
    }) {
        attach_console();
        std::process::exit(universal_save_editor::run_cli(&args).unwrap_or(2))
    }
    tauri::Builder::default()
        .plugin(tauri_plugin_updater::Builder::new().build())
        .invoke_handler(tauri::generate_handler![
            slots::siblings,
            slots::save_slot,
            slots::suggest_slot,
            updates::check_update,
            forget_tab,
            reload_save,
            reveal_save,
            covers::store_cover,
            catalog,
            locate,
            open_save,
            fields,
            save,
            backup,
            restore,
            advanced::inspect,
            probes::locate_value,
            profile_scan::scan_profile,
            okami::copy_okami_slot,
            advanced::compare,
            advanced::export_copy,
            advanced::paste_code,
            unlock_save,
            advanced::switch_entry,
            panel::frame,
            library::pick_path,
            library::editor_files,
            library::local_files,
            library::paths,
            library::installations,
            library::allow_cover,
            library::pick_covers,
            vault::scan_games,
            vault::get_backups_dir,
            vault::create_backup,
            vault::get_running_processes,
            vault::is_portable_mode,
            vault::list_backups,
            vault::list_all_backups,
            vault::toggle_pin_backup,
            vault::delete_backup,
            vault::delete_all_backups,
            vault::delete_save,
            vault::delete_save_files,
            vault::restore_backup,
            vault::import_save,
            vault::open_save_folder,
            vault::scan_media,
            vault::inspect_external_save,
            vault::install_external_save,
            vault::open_media_external,
            vault::export_all_games,
            vault::inspect_global_backup,
            vault::restore_global_backup
        ])
        .run(tauri::generate_context!())
        .expect("Démarrage de SaveVault Universal");
}

#[cfg(windows)]
fn attach_console() {
    extern "system" {
        fn AttachConsole(process: u32) -> i32;
    }
    const ATTACH_PARENT_PROCESS: u32 = u32::MAX;
    unsafe {
        AttachConsole(ATTACH_PARENT_PROCESS);
    }
}

#[cfg(not(windows))]
fn attach_console() {}

#[test]
fn tabs_keep_original_for_external_change_detection() {
    let dir = tempfile::tempdir().unwrap();
    let a = dir.path().join("a.json");
    let b = dir.path().join("b.json");
    for file in [&a, &b] {
        std::fs::write(file, r#"{"coins":1}"#).unwrap()
    }
    let mut ws = Workspace::default();
    ws.load(a.clone()).unwrap();
    ws.load(b.clone()).unwrap();
    std::fs::write(&a, r#"{"coins":2}"#).unwrap();
    ws.load(a.clone()).unwrap();
    assert_eq!(ws.parked.len(), 1);
    assert_eq!(ws.parked[0].path, b);
    assert!(ws
        .doc
        .as_mut()
        .unwrap()
        .save(vec![Change {
            pointer: "/coins".into(),
            value: "8".into()
        }])
        .is_err());
    assert_eq!(std::fs::read_to_string(a).unwrap(), r#"{"coins":2}"#);
}
