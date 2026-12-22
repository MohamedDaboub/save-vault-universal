use crate::backup::BackupInfo;
use crate::games::DetectedGame;
use crate::{
    backup,
    error::{AppError, Result},
    games, media,
};
use std::path::PathBuf;
use tauri::Manager;

const DEFAULT_MAX_BACKUPS: usize = 20;

fn portable_data_dir() -> Option<PathBuf> {
    let exe = std::env::current_exe().ok()?;
    let dir = exe.parent()?.join("SaveVaultData");
    dir.is_dir().then_some(dir)
}

fn backups_root(app: &tauri::AppHandle) -> Result<PathBuf> {
    let base = if let Some(p) = portable_data_dir() {
        p
    } else {
        app.path()
            .app_data_dir()
            .map_err(|e| AppError::Msg(e.to_string()))?
    };
    let dir = base.join("backups");
    std::fs::create_dir_all(&dir)?;
    Ok(dir)
}

/// Les opérations fichiers sont bloquantes : on les sort du thread principal.
pub async fn blocking<T: Send + 'static>(
    f: impl FnOnce() -> Result<T> + Send + 'static,
) -> Result<T> {
    tauri::async_runtime::spawn_blocking(f)
        .await
        .map_err(|e| AppError::Msg(e.to_string()))?
}

#[tauri::command]
pub async fn scan_games(
    app: tauri::AppHandle,
    extra_paths: Vec<String>,
) -> Result<Vec<DetectedGame>> {
    let root = backups_root(&app)?;
    blocking(move || {
        let mut found = games::scan(&extra_paths)?;
        // Ajoute les jeux dont la sauvegarde a été supprimée mais qui ont encore des backups.
        backup::sync_games(&root, &mut found);
        crate::library::remember(&found)?;
        Ok(found)
    })
    .await
}

#[tauri::command]
pub async fn get_backups_dir(app: tauri::AppHandle) -> Result<String> {
    Ok(backups_root(&app)?.to_string_lossy().into_owned())
}

#[tauri::command]
pub async fn create_backup(
    app: tauri::AppHandle,
    game_id: String,
    save_path: String,
    label: Option<String>,
    max_backups: Option<usize>,
    cloud_mirror_dir: Option<String>,
) -> Result<BackupInfo> {
    crate::library::validate(&game_id, &save_path)?;
    let root = backups_root(&app)?;
    blocking(move || {
        let info = backup::create_backup(
            &root,
            &game_id,
            PathBuf::from(save_path).as_path(),
            label.as_deref().unwrap_or("manuel"),
            max_backups.unwrap_or(DEFAULT_MAX_BACKUPS),
        )?;
        if let Some(mirror) = cloud_mirror_dir.filter(|s| !s.trim().is_empty()) {
            let _ = backup::mirror_backup_to_cloud(
                PathBuf::from(&info.path).as_path(),
                &game_id,
                PathBuf::from(mirror).as_path(),
            );
        }
        Ok(info)
    })
    .await
}
#[tauri::command]
pub async fn get_running_processes() -> Result<Vec<String>> {
    blocking(|| Ok(games::running_game_hints())).await
}

#[tauri::command]
pub async fn is_portable_mode() -> Result<bool> {
    Ok(portable_data_dir().is_some())
}

#[tauri::command]
pub async fn list_backups(app: tauri::AppHandle, game_id: String) -> Result<Vec<BackupInfo>> {
    let root = backups_root(&app)?;
    blocking(move || backup::list_backups(&root, &game_id)).await
}

#[tauri::command]
pub async fn list_all_backups(app: tauri::AppHandle) -> Result<Vec<BackupInfo>> {
    let root = backups_root(&app)?;
    blocking(move || backup::list_all_backups(&root)).await
}

#[tauri::command]
pub async fn toggle_pin_backup(
    app: tauri::AppHandle,
    game_id: String,
    backup_id: String,
) -> Result<bool> {
    let root = backups_root(&app)?;
    blocking(move || backup::toggle_pin_backup(&root, &game_id, &backup_id)).await
}

#[tauri::command]
pub async fn delete_backup(
    app: tauri::AppHandle,
    game_id: String,
    backup_id: String,
) -> Result<()> {
    let root = backups_root(&app)?;
    blocking(move || backup::delete_backup(&root, &game_id, &backup_id)).await
}

#[tauri::command]
pub async fn delete_all_backups(app: tauri::AppHandle, game_id: String) -> Result<usize> {
    let root = backups_root(&app)?;
    blocking(move || backup::delete_all_backups(&root, &game_id)).await
}

/// Supprime la sauvegarde complète d'un jeu (avec backup préalable sauf si `backup_first` est faux).
#[tauri::command]
pub async fn delete_save(
    app: tauri::AppHandle,
    game_id: String,
    game_name: String,
    source: String,
    save_path: String,
    backup_first: bool,
    max_backups: Option<usize>,
) -> Result<()> {
    crate::library::validate(&game_id, &save_path)?;
    let root = backups_root(&app)?;
    blocking(move || {
        // La fiche est écrite AVANT de supprimer : le jeu restera visible (et restaurable) ensuite.
        if backup_first {
            let meta = backup::GameMeta {
                name: game_name,
                save_path: save_path.clone(),
                source,
                launcher: None,
                engine: None,
            };
            backup::write_meta(&root, &game_id, &meta)?;
        }
        backup::delete_save(
            &root,
            &game_id,
            PathBuf::from(save_path).as_path(),
            backup_first,
            max_backups.unwrap_or(DEFAULT_MAX_BACKUPS),
        )
    })
    .await
}

/// Supprime un ou plusieurs fichiers de sauvegarde spécifiques (nettoyage de vieux slots).
#[tauri::command]
pub async fn delete_save_files(
    app: tauri::AppHandle,
    game_id: String,
    save_path: String,
    file_paths: Vec<String>,
    backup_first: bool,
    max_backups: Option<usize>,
) -> Result<usize> {
    crate::library::validate(&game_id, &save_path)?;
    let root = backups_root(&app)?;
    blocking(move || {
        backup::delete_save_files(
            &root,
            &game_id,
            PathBuf::from(save_path).as_path(),
            &file_paths,
            backup_first,
            max_backups.unwrap_or(DEFAULT_MAX_BACKUPS),
        )
    })
    .await
}

#[tauri::command]
pub async fn restore_backup(
    app: tauri::AppHandle,
    game_id: String,
    backup_id: String,
    save_path: String,
    max_backups: Option<usize>,
) -> Result<()> {
    crate::library::validate(&game_id, &save_path)?;
    let root = backups_root(&app)?;
    blocking(move || {
        backup::restore_backup(
            &root,
            &game_id,
            &backup_id,
            PathBuf::from(save_path).as_path(),
            max_backups.unwrap_or(DEFAULT_MAX_BACKUPS),
        )
    })
    .await
}

#[tauri::command]
pub async fn import_save(
    app: tauri::AppHandle,
    game_id: String,
    source_path: String,
    save_path: String,
    max_backups: Option<usize>,
) -> Result<()> {
    crate::library::validate(&game_id, &save_path)?;
    let root = backups_root(&app)?;
    blocking(move || {
        backup::import_save(
            &root,
            &game_id,
            PathBuf::from(source_path).as_path(),
            PathBuf::from(save_path).as_path(),
            max_backups.unwrap_or(DEFAULT_MAX_BACKUPS),
        )
    })
    .await
}

#[tauri::command]
pub async fn open_save_folder(path: String) -> Result<()> {
    blocking(move || {
        let p = PathBuf::from(&path).canonicalize().map_err(|_| {
            AppError::Msg("Le dossier ou fichier de sauvegarde est introuvable.".into())
        })?;
        let dir = if p.is_file() {
            p.parent().map(|d| d.to_path_buf()).unwrap_or(p)
        } else {
            p
        };
        if !dir.is_dir() || is_system_path(&dir) {
            return crate::error::coded("UNSAFE_PATH", "Ouverture refusée sur cet emplacement.");
        }
        #[cfg(target_os = "windows")]
        {
            let clean = dir
                .to_string_lossy()
                .replace('/', "\\")
                .trim_start_matches(r"\\?\")
                .to_string();
            std::process::Command::new("explorer")
                .arg(&clean)
                .spawn()
                .map_err(|e| AppError::Msg(format!("Impossible d'ouvrir l'explorateur : {e}")))?;
        }
        #[cfg(target_os = "macos")]
        {
            std::process::Command::new("open")
                .arg(&dir)
                .spawn()
                .map_err(|e| AppError::Msg(format!("Impossible d'ouvrir le dossier : {e}")))?;
        }
        #[cfg(target_os = "linux")]
        {
            std::process::Command::new("xdg-open")
                .arg(&dir)
                .spawn()
                .map_err(|e| AppError::Msg(format!("Impossible d'ouvrir le dossier : {e}")))?;
        }
        Ok(())
    })
    .await
}
#[tauri::command]
pub async fn scan_media(
    app: tauri::AppHandle,
    games: Vec<DetectedGame>,
    extra_dirs: Vec<String>,
    include_all_media: Option<bool>,
) -> Result<media::MediaLibrary> {
    blocking(move || {
        let library = media::scan_media(&games, &extra_dirs, include_all_media.unwrap_or(false))?;
        for item in library.groups.iter().flat_map(|g| &g.items) {
            let _ = app.asset_protocol_scope().allow_file(&item.path);
            if let Some(p) = &item.thumbnail_path {
                let _ = app.asset_protocol_scope().allow_file(p);
            }
        }
        Ok(library)
    })
    .await
}

#[tauri::command]
pub async fn inspect_external_save(
    source_path: String,
    games: Vec<DetectedGame>,
) -> Result<backup::ExternalSaveInspection> {
    blocking(move || backup::inspect_external_save(PathBuf::from(source_path).as_path(), &games))
        .await
}

#[tauri::command]
pub async fn install_external_save(
    app: tauri::AppHandle,
    source_path: String,
    game_id: Option<String>,
    game_name: String,
    target_save_path: String,
    max_backups: Option<usize>,
) -> Result<String> {
    let root = backups_root(&app)?;
    blocking(move || {
        backup::install_external_save(
            &root,
            PathBuf::from(source_path).as_path(),
            game_id.as_deref(),
            &game_name,
            PathBuf::from(target_save_path).as_path(),
            max_backups.unwrap_or(DEFAULT_MAX_BACKUPS),
        )
    })
    .await
}

#[tauri::command]
pub async fn open_media_external(path: String) -> Result<()> {
    blocking(move || {
        const MEDIA_EXT: &[&str] = &[
            "png", "jpg", "jpeg", "gif", "bmp", "webp", "avif", "mp4", "webm", "mkv", "avi", "mov",
            "m4v", "wmv",
        ];
        let p = PathBuf::from(&path)
            .canonicalize()
            .map_err(|_| AppError::Msg("Fichier média introuvable.".into()))?;
        if !p.is_file() || is_system_path(&p) {
            return crate::error::coded("UNSAFE_PATH", "Fichier média refusé.");
        }
        let ext = p
            .extension()
            .and_then(|e| e.to_str())
            .map(|e| e.to_ascii_lowercase())
            .unwrap_or_default();
        if !MEDIA_EXT.contains(&ext.as_str()) {
            return crate::error::coded(
                "UNSAFE_PATH",
                "Seuls les fichiers image et vidéo peuvent être ouverts.",
            );
        }
        #[cfg(target_os = "windows")]
        {
            // Appelle directement explorer.exe sans cmd /C pour éviter toute interprétation shell du nom de fichier.
            let clean = p
                .to_string_lossy()
                .replace('/', "\\")
                .trim_start_matches(r"\\?\")
                .to_string();
            std::process::Command::new("explorer")
                .arg(&clean)
                .spawn()
                .map_err(|e| AppError::Msg(format!("Impossible d'ouvrir le média : {e}")))?;
        }
        #[cfg(target_os = "macos")]
        {
            std::process::Command::new("open")
                .arg(&p)
                .spawn()
                .map_err(|e| AppError::Msg(format!("Impossible d'ouvrir le média : {e}")))?;
        }
        #[cfg(target_os = "linux")]
        {
            std::process::Command::new("xdg-open")
                .arg(&p)
                .spawn()
                .map_err(|e| AppError::Msg(format!("Impossible d'ouvrir le média : {e}")))?;
        }
        Ok(())
    })
    .await
}

#[tauri::command]
pub async fn export_all_games(
    games: Vec<DetectedGame>,
    dest_path: String,
) -> Result<backup::GlobalBackupManifest> {
    for game in &games {
        crate::library::validate(&game.id, &game.save_path)?;
    }
    blocking(move || backup::create_global_backup(&games, PathBuf::from(dest_path).as_path())).await
}

#[tauri::command]
pub async fn inspect_global_backup(archive_path: String) -> Result<backup::GlobalBackupManifest> {
    blocking(move || backup::inspect_global_backup(PathBuf::from(archive_path).as_path())).await
}

#[tauri::command]
pub async fn restore_global_backup(
    app: tauri::AppHandle,
    archive_path: String,
    selected_game_ids: Vec<String>,
    max_backups: Option<usize>,
) -> Result<backup::GlobalImportReport> {
    let root = backups_root(&app)?;
    blocking(move || {
        backup::restore_global_backup(
            &root,
            PathBuf::from(archive_path).as_path(),
            &selected_game_ids,
            max_backups.unwrap_or(DEFAULT_MAX_BACKUPS),
        )
    })
    .await
}
pub(crate) fn is_system_path(p: &std::path::Path) -> bool {
    let s = p.to_string_lossy().to_ascii_lowercase().replace('\\', "/");
    let s = s.trim_start_matches("//?/");
    // Dossiers de Windows / programmes / système Unix : jamais une sauvegarde de joueur.
    [
        "/windows/",
        "/program files/",
        "/program files (x86)/",
        "/system32/",
    ]
    .iter()
    .any(|m| s.contains(m))
        || [
            "/etc/", "/usr/", "/bin/", "/sbin/", "/boot/", "/proc/", "/sys/", "/dev/",
        ]
        .iter()
        .any(|m| s.starts_with(m))
}
