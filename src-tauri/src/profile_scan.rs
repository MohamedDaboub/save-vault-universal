//! Read explicit counters and compare equal-size decoded snapshots.
//! Nothing inferred by this module is written to a file.
use crate::{document::read, task, Result};
use serde_json::{json, Value};
use universal_save_editor::{
    backups,
    formats::{self, Content},
};

fn labels(b: &[u8], names: &[String]) -> Vec<Value> {
    let mut rows = Vec::new();
    // Look for delimited key/value records. No arbitrary offsets after untyped strings.
    for (i, &sep) in b.iter().enumerate() {
        if sep != b'=' && sep != b':' {
            continue;
        }
        let mut end = i;
        while end > 0 && i - end < 4 && b[end - 1] == b' ' {
            end -= 1
        }
        let quoted = end > 0 && b[end - 1] == b'"';
        if quoted {
            end -= 1
        }
        let mut p = end;
        while p > 0
            && end - p < 48
            && (b[p - 1].is_ascii_alphanumeric() || matches!(b[p - 1], b'_' | b'-'))
        {
            p -= 1
        }
        if p == end || quoted && (p == 0 || b[p - 1] != b'"') {
            continue;
        }
        let begin = p - usize::from(quoted);
        if begin > 0
            && !matches!(
                b[begin - 1],
                0 | b'{' | b',' | b';' | b' ' | b'\n' | b'\r' | b'\t'
            )
        {
            continue;
        }
        let label = std::str::from_utf8(&b[p..end]).unwrap();
        let normalized: String = label
            .bytes()
            .filter(u8::is_ascii_alphanumeric)
            .map(|c| c.to_ascii_lowercase() as char)
            .collect();
        if !names.contains(&normalized) {
            continue;
        }
        let mut start = i + 1;
        while start < b.len() && start - i <= 4 && b[start] == b' ' {
            start += 1
        }
        let mut n = start;
        while n < b.len() && n - start < 18 && b[n].is_ascii_digit() {
            n += 1
        }
        if n == start
            || n < b.len() && !matches!(b[n], 0 | b',' | b'}' | b';' | b'\n' | b'\r' | b'\t')
        {
            continue;
        }
        rows.push(
            json!({"label":label,"pos":start,"digits":std::str::from_utf8(&b[start..n]).unwrap()}),
        );
        if rows.len() == 128 {
            break;
        }
    }
    rows
}

fn differences(b: &[u8], old: &[u8], width: usize, base: usize) -> Result<Value> {
    if b.len() != old.len() || ![1, 2, 4, 8].contains(&width) {
        return Err("Taille ou codage incompatible / Size or encoding mismatch".into());
    }
    let mut hits = vec![];
    let mut count = 0usize;
    let mut changed = 0usize;
    for (i, (a, prev)) in b
        .chunks_exact(width)
        .zip(old.chunks_exact(width))
        .enumerate()
    {
        if a == prev {
            continue;
        }
        changed += 1;
        let pos = i * width;
        if pos < 12 || pos + width + 12 > b.len() {
            continue;
        }
        // Ignore adjacent changes, e.g. moved data or a different compressed stream.
        if b[pos - 12..pos] != old[pos - 12..pos]
            || b[pos + width..pos + width + 12] != old[pos + width..pos + width + 12]
        {
            continue;
        }
        count += 1;
        if hits.len() < 128 {
            let number = |x: &[u8]| {
                let mut buf = [0; 8];
                buf[..width].copy_from_slice(x);
                u64::from_le_bytes(buf).to_string()
            };
            hits.push(json!({"pos":base+pos,"before":number(prev),"now":number(a),"context":&b[pos-12..pos+width+12]}));
        }
    }
    Ok(json!({"count":count,"changed":changed,"hits":hits}))
}

#[tauri::command]
pub async fn scan_profile(
    revision: u32,
    keys: Vec<String>,
    width: usize,
    reference: Option<String>,
    slot: Option<usize>,
) -> Result<Option<Value>> {
    if keys.len() > 32 || keys.iter().any(|k| k.len() > 48) {
        return Err("Invalid field list".into());
    }
    let picked = if reference.as_deref() == Some("pick") {
        let Some(path) = rfd::AsyncFileDialog::new().pick_file().await else {
            return Ok(None);
        };
        Some(path.path().to_owned())
    } else {
        None
    };
    task(move |s| {
        let doc = s.current(revision)?;
        let Content::Binary(b) = &doc.data.content else {
            return Err("Binary only".into());
        };
        let (base, end) = if let Some(index) = slot {
            if !(1..=30).contains(&index) || crate::okami::slots(doc).is_none() {
                return Err("Invalid OKAMI slot".into());
            }
            ((index - 1) * 0x172a0, index * 0x172a0)
        } else {
            (0, b.len())
        };
        let mut found = labels(&b[base..end], &keys);
        for x in &mut found {
            x["pos"] = json!(x["pos"].as_u64().unwrap() + base as u64)
        }
        let mut result = json!({"labels":found});
        if let Some(key) = reference {
            doc.unchanged()?;
            let path = match picked {
                Some(p) => p,
                None => {
                    backups::list(&doc.path)
                        .into_iter()
                        .find(|f| f.path == std::path::Path::new(&key))
                        .ok_or("Unknown backup")?
                        .path
                }
            };
            let other = crate::codecs::decode(&read(&path)?, &doc.options.pinned(&doc.data.layers));
            let identity =
                |layers: &[formats::Layer]| crate::probes::card(layers).map(|c| c["name"].clone());
            if !formats::same_layers(&doc.data.layers, &other.layers)
                || identity(&doc.data.layers) != identity(&other.layers)
            {
                return Err("Conteneur différent / Different container".into());
            }
            let Content::Binary(old) = other.content else {
                return Err("Binary only".into());
            };
            if b.len() != old.len() {
                return Err("Tailles décodées différentes / Different decoded sizes".into());
            }
            result["delta"] = differences(&b[base..end], &old[base..end], width, base)?;
        }
        Ok(Some(result))
    })
    .await
}

#[test]
fn explicit_names_and_ambiguity() {
    let raw = b"\xff\0Skill_Points=103\0lastSkillPoints=87\0xp=23.4;{\"XP\": 876,\"xp\":54}\0\x80";
    let rows = labels(raw, &["skillpoints".into(), "xp".into()]);
    assert_eq!(rows.len(), 3);
    for r in rows {
        let pos = r["pos"].as_u64().unwrap() as usize;
        let digits = r["digits"].as_str().unwrap();
        assert!(raw[pos..].starts_with(digits.as_bytes()))
    }
}
#[test]
fn isolated_deltas() {
    let mut a = [0u8; 100];
    let mut b = a;
    a[24..28].copy_from_slice(&123456u32.to_le_bytes());
    b[24] = 11;
    a[65] = 1;
    a[69] = 3;
    let d = differences(&a, &b, 4, 100).unwrap();
    assert_eq!(d["changed"], 3);
    assert_eq!(d["count"], 1);
    assert_eq!(d["hits"][0]["pos"], 124);
    assert_eq!(d["hits"][0]["now"], "123456");
    assert_eq!(d["hits"][0]["before"], "11");
    assert!(differences(&a, &b[..80], 4, 0).is_err());
    assert!(differences(&a, &b, 0, 0).is_err());
}
