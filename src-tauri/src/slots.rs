use crate::{task, Change, Result, Workspace};
use serde_json::Value;
use std::{fs::OpenOptions, io::Write, path::Path};
use universal_save_editor::formats;

fn suggestion(path: &Path) -> Result<String> {
    let stem = path
        .file_stem()
        .and_then(|s| s.to_str())
        .ok_or("Nom invalide")?;
    let ext = path
        .extension()
        .and_then(|s| s.to_str())
        .map(|e| format!(".{e}"))
        .unwrap_or_default();
    let prefix = stem.trim_end_matches(|c: char| c.is_ascii_digit());
    let digits = &stem[prefix.len()..];
    let n = if digits.is_empty() {
        0
    } else {
        digits.parse::<u128>().map_err(|_| "Numéro trop long")?
    };
    for i in 1..=10000 {
        let name = if digits.is_empty() {
            if i == 1 {
                format!("{stem} - copie{ext}")
            } else {
                format!("{stem} - copie {i}{ext}")
            }
        } else {
            format!(
                "{prefix}{:0width$}{ext}",
                n.checked_add(i).ok_or("Numéro hors limite")?,
                width = digits.len()
            )
        };
        if !path
            .with_file_name(&name)
            .try_exists()
            .map_err(|e| e.to_string())?
        {
            return Ok(name);
        }
    }
    Err("Aucun numéro libre".into())
}
#[tauri::command]
pub async fn suggest_slot(revision: u32) -> Result<String> {
    task(move |s| suggestion(&s.current(revision)?.path)).await
}
#[tauri::command]
pub async fn siblings(revision: u32) -> Result<Vec<Value>> {
    task(move |s| {
        let root = s
            .current(revision)?
            .path
            .parent()
            .ok_or("Dossier inconnu")?
            .to_owned();
        crate::library::files_in(s, root, 1)
    })
    .await
}
fn create(s: &mut Workspace, revision: u32, name: String, changes: Vec<Change>) -> Result<Value> {
    if s.parked.len() >= 5 {
        return Err("Fermez un onglet / Close a tab".into());
    }
    let doc = s.current(revision)?;
    let path = &doc.path;
    let base = name.split('.').next().unwrap_or("").trim().to_uppercase();
    if name.trim() != name
        || name.ends_with('.')
        || base.is_empty()
        || name.contains(['/', '\\', ':', '*', '?', '"', '<', '>', '|'])
        || name.chars().any(char::is_control)
        || matches!(
            base.as_str(),
            "CON" | "PRN" | "AUX" | "NUL" | "CONIN$" | "CONOUT$"
        )
        || ((base.starts_with("COM") || base.starts_with("LPT"))
            && base.chars().count() == 4
            && base.ends_with(char::is_numeric))
        || Path::new(&name).extension() != path.extension()
    {
        return Err("Nom ou extension invalide / Invalid filename or extension".into());
    }
    doc.unchanged()?;
    let dest = path.with_file_name(&name);
    let (bytes, checked) = doc.verified(changes)?;
    let mut options = formats::Options::for_path(&dest);
    options.password = doc.options.password.clone();
    options = options.pinned(&checked.layers);
    let reopened = crate::codecs::decode(&bytes, &options);
    if !formats::same_layers(&checked.layers, &reopened.layers)
        || !formats::verified(&reopened.content, &checked.content)
    {
        return Err(
            "Copie illisible à destination / Copy cannot be reopened at destination".into(),
        );
    }
    if crate::wgs::is_wgs_path(path)
        || !formats::companion_files(path, &bytes).is_empty()
        || !formats::companion_files(&dest, &bytes).is_empty()
    {
        return Err("Sauvegarde liée / Linked save".into());
    }
    if s.parked.iter().any(|d| d.path == dest) {
        return Err("Fichier ouvert / File open".into());
    }
    let mut out = OpenOptions::new()
        .write(true)
        .create_new(true)
        .open(&dest)
        .map_err(|e| e.to_string())?;
    let result = out.write_all(&bytes).and_then(|_| out.sync_all());
    drop(out);
    if let Err(e) = result {
        let _ = std::fs::remove_file(dest);
        return Err(e.to_string());
    }
    s.activate(crate::Document::new(dest, bytes, reopened, options))
}
#[tauri::command]
pub async fn save_slot(revision: u32, name: String, changes: Vec<Change>) -> Result<Value> {
    task(move |s| create(s, revision, name, changes)).await
}
#[test]
fn numbered_copy_is_exclusive() {
    let dir = tempfile::tempdir().unwrap();
    let p = dir.path().join("Auto_SavedGame_010.json");
    let original = r#"{"coins":1}"#;
    std::fs::write(&p, original).unwrap();
    let mut s = Workspace::default();
    s.load(p.clone()).unwrap();
    let name = suggestion(&p).unwrap();
    assert_eq!(name, "Auto_SavedGame_011.json");
    for bad in [
        "../bad.json",
        "bad.exe",
        "CON.json",
        "Auto_SavedGame_010.json",
    ] {
        assert!(create(&mut s, 1, bad.into(), vec![]).is_err())
    }
    create(
        &mut s,
        1,
        name.clone(),
        vec![Change {
            pointer: "/coins".into(),
            value: "8".into(),
        }],
    )
    .unwrap();
    assert_eq!(std::fs::read_to_string(&p).unwrap(), original);
    assert_eq!(
        serde_json::from_slice::<Value>(&std::fs::read(p.with_file_name(name)).unwrap()).unwrap()
            ["coins"],
        8
    );
    assert_eq!(suggestion(&p).unwrap(), "Auto_SavedGame_012.json");
    assert_eq!(
        suggestion(&p.with_file_name("hero.sav")).unwrap(),
        "hero - copie.sav"
    );
}
