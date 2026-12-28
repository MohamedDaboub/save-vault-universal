//! Search the decoded payload, never the outer container. A second observation
//! restricts matches to the same location and encoding in a different snapshot.
use crate::{document::read, task, Result};
use serde_json::{json, Value};
use universal_save_editor::formats::{self, Content};

fn pattern(n: u64, kind: &str) -> Result<Vec<u8>> {
    match kind {
        "u8" if n <= 255 => Ok(vec![n as u8]),
        "u16" if n <= 65535 => Ok((n as u16).to_le_bytes().to_vec()),
        "u32" if n <= u32::MAX as u64 => Ok((n as u32).to_le_bytes().to_vec()),
        "u64" => Ok(n.to_le_bytes().to_vec()),
        "f32" if n <= 16777216 => Ok((n as f32).to_le_bytes().to_vec()),
        "bcd" if n <= 99999999 => Ok(format!("{n:08}")
            .as_bytes()
            .chunks_exact(2)
            .rev()
            .map(|d| (d[0] - 48) * 16 + d[1] - 48)
            .collect()),
        _ => Err("Hors plage / Out of range".into()),
    }
}
fn locate(bytes: &[u8], pat: &[u8], other: Option<(&[u8], &[u8])>) -> Result<Value> {
    if let Some((b, q)) = other {
        if b.len() != bytes.len() || q.len() != pat.len() || q == pat {
            return Err("Utilisez deux valeurs distinctes et des fichiers de même taille décodée / Use distinct values and equal decoded sizes".into());
        }
    }
    let mut count = 0usize;
    let mut hits = Vec::new();
    for (pos, w) in bytes.windows(pat.len()).enumerate() {
        if w != pat || other.is_some_and(|(b, q)| &b[pos..pos + w.len()] != q) {
            continue;
        }
        count += 1;
        if count <= 12 {
            let start = pos.saturating_sub(12);
            let end = (pos + pat.len() + 12).min(bytes.len());
            hits.push(json!({"pos":pos,"start":start,"context":&bytes[start..end]}))
        }
    }
    Ok(json!({"count":count,"hits":hits,"bytes":pat,"paired":other.is_some()}))
}

#[tauri::command]
pub async fn locate_value(
    revision: u32,
    kind: String,
    current: String,
    previous: Option<String>,
) -> Result<Option<Value>> {
    let parse = |s: &str| {
        pattern(
            s.parse()
                .map_err(|_| "Nombre entier / Whole number".to_string())?,
            &kind,
        )
    };
    let pat = parse(&current)?;
    let prior = previous.as_deref().map(parse).transpose()?;
    let reference = if prior.is_some() {
        let Some(p) = rfd::AsyncFileDialog::new().pick_file().await else {
            return Ok(None);
        };
        Some(p.path().to_owned())
    } else {
        None
    };
    task(move |s| {
        let doc = s.current(revision)?;
        doc.unchanged()?;
        let Content::Binary(b) = &doc.data.content else {
            return Err("Binary only".into());
        };
        let result = if let (Some(path), Some(before)) = (reference, prior) {
            let decoded =
                crate::codecs::decode(&read(&path)?, &doc.options.pinned(&doc.data.layers));
            if card(&decoded.layers).map(|c| c["name"].clone())
                != card(&doc.data.layers).map(|c| c["name"].clone())
            {
                return Err("Entrées différentes / Different card entries".into());
            }
            if !formats::same_layers(&decoded.layers, &doc.data.layers) {
                return Err("Formats différents / Different formats".into());
            }
            let Content::Binary(other) = decoded.content else {
                return Err("Format incompatible".into());
            };
            locate(b, &pat, Some((&other, &before)))?
        } else {
            locate(b, &pat, None)?
        };
        Ok(Some(result))
    })
    .await
}

#[test]
fn paired_values() {
    let a = [9, 1, 0, 1, 0];
    let b = [9, 1, 0, 3, 0];
    let x = pattern(1, "u16").unwrap();
    let y = pattern(3, "u16").unwrap();
    assert_eq!(locate(&a, &x, None).unwrap()["count"], 2);
    let r = locate(&a, &x, Some((&b, &y))).unwrap();
    assert_eq!(r["count"], 1);
    assert_eq!(r["hits"][0]["pos"], 3);
    assert!(locate(&a, &x, Some((&b[..4], &y))).is_err());
    assert!(locate(&a, &x, Some((&b, &x))).is_err());
    assert_eq!(locate(&[0; 1000], &[0], None).unwrap()["count"], 1000);
    assert_eq!(pattern(123456, "bcd").unwrap(), [0x56, 0x34, 0x12, 0]);
    assert!(pattern(256, "u8").is_err());
    assert!(pattern(16777217, "f32").is_err());
    assert_eq!(pattern(u64::MAX, "u64").unwrap(), [255; 8]);
}

pub fn card(layers: &[formats::Layer]) -> Option<Value> {
    layers.iter().find_map(|layer|match layer {
        formats::Layer::Ps1Card{image,offset,blocks}=>{
            let p=offset+128*blocks.first()?+10;
            let name=image.get(p..p+21)?.split(|&c|c==0).next()?;
            Some(json!({"name":String::from_utf8_lossy(name),"blocks":blocks,"len":blocks.len()*8192}))
        }
        formats::Layer::Ps2Card{file,..}=>Some(json!({"name":file.name,"cluster":file.cluster,"len":file.len})),
        _=>None,
    })
}

// PSX-SPX Memory Card title/icon frames and PS2 Save Tools icon.sys layout.
// Expose only the icon area of the selected record, never the outer card bytes.
pub fn artwork(doc: &crate::Document) -> Option<Value> {
    let Content::Binary(b) = &doc.data.content else {
        return None;
    };
    let layer = doc.data.layers.last();
    if matches!(layer,Some(formats::Layer::Ps1Card{blocks,..}) if b.len()==blocks.len()*8192)
        && b.starts_with(b"SC")
        && matches!(b[2], 0x11..=0x13)
        && b[3] as usize == b.len() / 8192
    {
        let end = (b[2] as usize - 0x10 + 1) * 128;
        return Some(json!({"system":1,"bytes":&b[0..end]}));
    }
    let is_icon = |name: &str| {
        name.rsplit('/')
            .next()
            .is_some_and(|s| s.eq_ignore_ascii_case("icon.sys"))
    };
    let ps2 = match layer {
        Some(formats::Layer::Ps2Card { file, .. }) => is_icon(&file.name),
        None => doc.path.file_name()?.to_str().is_some_and(is_icon),
        _ => false,
    };
    if ps2
        && b.len() == 964
        && b.starts_with(b"PS2D")
        && (12..80)
            .step_by(4)
            .filter(|p| p % 16 != 12 || *p == 12)
            .all(|p| u32::from_le_bytes(b[p..p + 4].try_into().unwrap()) <= 128)
    {
        return Some(json!({"system":2,"bytes":&b[0..260]}));
    }
    None
}

#[test]
fn ps1_icon_in_card() {
    let mut b = vec![0; 128 * 1024];
    b[..2].copy_from_slice(b"MC");
    b[128] = 0x51;
    b[132..136].copy_from_slice(&8192u32.to_le_bytes());
    b[136..138].fill(255);
    b[138..146].copy_from_slice(b"BASLUS01");
    b[8192..8196].copy_from_slice(b"SC\x11\x01");
    b[8196..8200].copy_from_slice(b"Test");
    b[8192 + 128] = 1;
    let dir = tempfile::tempdir().unwrap();
    let file = dir.path().join("slot.mcd");
    std::fs::write(&file, &b).unwrap();
    let doc = crate::Document::open(file).unwrap();
    assert_eq!(artwork(&doc).unwrap()["system"], 1);
    let (out, _) = doc
        .verified(vec![crate::document::Change {
            pointer: "@byte/98".into(),
            value: "1F".into(),
        }])
        .unwrap();
    b[8192 + 98] = 31;
    assert_eq!(out, b);
}
#[test]
fn ps2_icon_descriptor() {
    let dir = tempfile::tempdir().unwrap();
    let file = dir.path().join("icon.sys");
    let mut b = vec![0; 964];
    b[..4].copy_from_slice(b"PS2D");
    b[192..196].copy_from_slice(b"Demo");
    std::fs::write(&file, &b).unwrap();
    let d = crate::Document::open(file.clone()).unwrap();
    assert_eq!(artwork(&d).unwrap()["system"], 2);
    let (out, _) = d
        .verified(vec![crate::document::Change {
            pointer: "@byte/16".into(),
            value: "80".into(),
        }])
        .unwrap();
    b[16] = 128;
    assert_eq!(out, b);
    b[16] = 129;
    std::fs::write(&file, b).unwrap();
    assert!(artwork(&crate::Document::open(file).unwrap()).is_none());
}
