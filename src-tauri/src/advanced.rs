use crate::{
    document::{display, read, root, Change},
    task, Result,
};
use serde_json::{json, Value};
use std::path::PathBuf;
use universal_save_editor::{
    backups,
    formats::{Content, Options},
};

#[tauri::command]
pub async fn inspect(
    revision: u32,
    view: String,
    offset: usize,
    needle: Option<String>,
    datatype: Option<String>,
) -> Result<Value> {
    task(move |s| {
        let doc=s.current(revision)?;
        let content=&doc.data.content;
        if view=="text" {
            let text=match content {
                Content::Text(text)=>text.clone(),
                Content::Json{value,..}=>serde_json::to_string_pretty(value).map_err(|e|e.to_string())?,
                Content::Tree(t)=>serde_json::to_string_pretty(&t.view).map_err(|e|e.to_string())?,
                Content::Binary(_)=>return Err("Données binaires".into())
            };
            if text.len()>8*1024*1024{return Err("Aperçu limité à 8 Mio. Utilisez l’export.".into())}
            return Ok(json!({"text":text}))
        }
        let bytes=content.to_bytes()?;
        let mut hits=vec![];
        if let Some(n)=needle.filter(|n|!n.is_empty()){
            let pat=match datatype.as_deref(){
                Some("u16")=>n.parse::<u16>().map_err(|e|e.to_string())?.to_le_bytes().to_vec(),
                Some("u32")=>n.parse::<u32>().map_err(|e|e.to_string())?.to_le_bytes().to_vec(),
                Some("i16")=>n.parse::<i16>().map_err(|e|e.to_string())?.to_le_bytes().to_vec(),
                Some("utf16")=>n.encode_utf16().flat_map(u16::to_le_bytes).collect(),
                Some("i32")=>n.parse::<i32>().map_err(|e|e.to_string())?.to_le_bytes().to_vec(),
                Some("i64")=>n.parse::<i64>().map_err(|e|e.to_string())?.to_le_bytes().to_vec(),
                Some("f32")=>n.parse::<f32>().map_err(|e|e.to_string())?.to_le_bytes().to_vec(),
                Some("f64")=>n.parse::<f64>().map_err(|e|e.to_string())?.to_le_bytes().to_vec(),
                _=>n.into_bytes()
            };
            if pat.len()>512{return Err("Recherche trop longue".into())}
            hits=bytes.windows(pat.len()).enumerate().filter(|(_,b)|*b==pat.as_slice()).map(|(i,_)|i).take(500).collect();
        }
        let first=offset.min(bytes.len());
        Ok(json!({"size":bytes.len(),"bytes":&bytes[first..(first+256).min(bytes.len())],"hits":hits}))
    }).await
}

#[tauri::command]
pub async fn compare(revision: u32, key: Option<String>) -> Result<Option<Value>> {
    task(move |s| {
        let doc = s.current(revision)?;
        let path = if let Some(key) = key {
            backups::list(&doc.path)
                .into_iter()
                .find(|b| b.path == PathBuf::from(&key))
                .ok_or("Copie introuvable")?
                .path
        } else if let Some(p) = rfd::FileDialog::new().pick_file() {
            p
        } else {
            return Ok(None);
        };
        let other = crate::codecs::decode(
            &read(&path)?,
            &Options::for_path(&doc.path).pinned(&doc.data.layers),
        );
        let mut rows = vec![];
        if let (Some(a), Some(b)) = (root(&doc.data.content), root(&other.content)) {
            differences("", a, b, &mut rows, 0);
            for row in &mut rows {
                let Some(ptr) = row[0].as_str() else { continue };
                let (Some(x), Some(y)) = (a.pointer(ptr), b.pointer(ptr)) else {
                    continue;
                };
                if x.is_null()
                    || x.is_array()
                    || x.is_object()
                    || crate::document::kind(x) != crate::document::kind(y)
                    || display(x).chars().count() > 180
                    || display(y).chars().count() > 180
                {
                    continue;
                }
                if let Content::Tree(t) = &doc.data.content {
                    if !t.editable.contains_key(ptr) {
                        continue;
                    }
                }
                row.as_array_mut()
                    .unwrap()
                    .push(json!(crate::document::kind(x)));
            }
        } else {
            let a = doc.data.content.to_bytes()?;
            let b = other.content.to_bytes()?;
            for i in 0..a.len().max(b.len()) {
                if a.get(i) != b.get(i) {
                    rows.push(json!([format!("0x{i:X}"), a.get(i), b.get(i)]));
                    if rows.len() == 500 {
                        break;
                    }
                }
            }
        }
        Ok(Some(
            json!({"name":path.file_name().unwrap_or_default().to_string_lossy(),"rows":rows}),
        ))
    })
    .await
}
fn differences(ptr: &str, a: &Value, b: &Value, rows: &mut Vec<Value>, depth: usize) {
    if rows.len() >= 500 || depth > 128 {
        return;
    }
    match (a, b) {
        (Value::Object(a), Value::Object(b)) => {
            for k in a.keys().chain(b.keys().filter(|k| !a.contains_key(*k))) {
                if rows.len() >= 500 {
                    break;
                }
                differences(
                    &universal_save_editor::tree::child(ptr, k),
                    a.get(k).unwrap_or(&Value::Null),
                    b.get(k).unwrap_or(&Value::Null),
                    rows,
                    depth + 1,
                );
            }
        }
        (Value::Array(a), Value::Array(b)) => {
            for i in 0..a.len().max(b.len()) {
                if rows.len() >= 500 {
                    break;
                }
                differences(
                    &format!("{ptr}/{i}"),
                    a.get(i).unwrap_or(&Value::Null),
                    b.get(i).unwrap_or(&Value::Null),
                    rows,
                    depth + 1,
                )
            }
        }
        _ if a != b => rows.push(json!([
            ptr,
            display(a).chars().take(180).collect::<String>(),
            display(b).chars().take(180).collect::<String>()
        ])),
        _ => (),
    }
}
#[tauri::command]
pub async fn export_copy(revision: u32, changes: Vec<Change>, decoded: bool) -> Result<bool> {
    task(move |s| {
        let doc = s.current(revision)?;
        let bytes = if decoded {
            let data = doc.preview(changes)?;
            if let Some(tree) = root(&data) {
                serde_json::to_vec_pretty(tree).map_err(|e| e.to_string())?
            } else {
                data.to_bytes()?
            }
        } else {
            doc.verified(changes)?.0
        };
        let prefix = if decoded { "decoded" } else { "copy" };
        let name = format!(
            "{prefix}-{}",
            doc.path.file_name().unwrap_or_default().to_string_lossy()
        );
        let name = if decoded && root(&doc.data.content).is_some() {
            format!("{name}.json")
        } else {
            name
        };
        let Some(dest) = rfd::FileDialog::new().set_file_name(name).save_file() else {
            return Ok(false);
        };
        if dest.exists() {
            return Err("Choisissez un nouveau nom pour préserver le fichier existant.".into());
        }
        backups::write_verified(&dest, &bytes, false)?;
        Ok(true)
    })
    .await
}

#[tauri::command]
pub async fn paste_code(app: tauri::AppHandle, code: String) -> Result<Value> {
    use tauri::Manager;
    task(move |s| {
        if code.trim().is_empty() || code.len() > 8 * 1024 * 1024 {
            return Err("Code vide ou trop long".into());
        }
        let folder = app
            .path()
            .app_data_dir()
            .map_err(|e| e.to_string())?
            .join("Codes");
        std::fs::create_dir_all(&folder).map_err(|e| e.to_string())?;
        let file = folder.join(format!(
            "code-{}.sav",
            chrono::Utc::now().timestamp_millis()
        ));
        backups::write_verified(&file, code.trim().as_bytes(), false)?;
        s.load(file)
    })
    .await
}

#[tauri::command]
pub async fn switch_entry(revision: u32, entry: String) -> Result<Value> {
    task(move |s| {
        let doc = s.current(revision)?;
        if !doc.data.zip_entries.contains(&entry) {
            return Err("Entrée introuvable".into());
        }
        doc.change_entry(entry)?;
        s.revision += 1;
        s.summary()
    })
    .await
}
