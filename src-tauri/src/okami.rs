//! PC slot boundaries: https://github.com/Shintensu/OkamiHD-SFSAM
//! Keep whole records, including their original internal checksums.
use crate::{task, Result};
use serde_json::{json, Value};
use std::io::Write;
use universal_save_editor::formats::Content;

const SIZE: usize = 0x172a0;
const COUNT: usize = 30;
fn data(doc: &crate::Document) -> Option<&[u8]> {
    let Content::Binary(b) = &doc.data.content else {
        return None;
    };
    (doc.path
        .file_name()?
        .to_str()?
        .eq_ignore_ascii_case("OKAMI")
        && doc.data.layers.is_empty()
        && b.len() == SIZE * COUNT)
        .then_some(b)
}
pub fn slots(doc: &crate::Document) -> Option<Vec<Value>> {
    let b = data(doc)?;
    let mut unique: Vec<&[u8]> = vec![];
    Some(
        b.chunks_exact(SIZE)
            .enumerate()
            .map(|(i, s)| {
                let same = unique.iter().position(|&x| x == s);
                unique.push(s);
                json!({"slot":i+1,"zero":s.iter().all(|&x|x==0),"same":same.map(|j|j+1)})
            })
            .collect(),
    )
}
fn duplicate(b: &[u8], source: usize, target: usize) -> Result<Vec<u8>> {
    if b.len() != SIZE * COUNT
        || !(1..=COUNT).contains(&source)
        || !(1..=COUNT).contains(&target)
        || source == target
    {
        return Err("Invalid slots".into());
    }
    let from = &b[(source - 1) * SIZE..source * SIZE];
    if from.iter().all(|&x| x == 0) || from == &b[(target - 1) * SIZE..target * SIZE] {
        return Err("Empty or identical record".into());
    }
    let mut out = b.to_vec();
    out[(target - 1) * SIZE..target * SIZE].copy_from_slice(from);
    Ok(out)
}
#[tauri::command]
pub async fn copy_okami_slot(revision: u32, source: usize, target: usize) -> Result<bool> {
    let Some(dest) = rfd::AsyncFileDialog::new()
        .set_file_name("OKAMI")
        .save_file()
        .await
    else {
        return Ok(false);
    };
    task(move |s| {
        let doc = s.current(revision)?;
        doc.unchanged()?;
        let out = duplicate(data(doc).ok_or("Unknown format")?, source, target)?;
        let path = dest.path();
        let mut f = std::fs::OpenOptions::new()
            .create_new(true)
            .write(true)
            .open(path)
            .map_err(|e| e.to_string())?;
        let written = f.write_all(&out).and_then(|_| f.sync_all());
        drop(f);
        if let Err(e) = written {
            let _ = std::fs::remove_file(path);
            return Err(e.to_string());
        }
        if std::fs::read(path).map_err(|e| e.to_string())? != out {
            return Err("Readback mismatch".into());
        }
        Ok(true)
    })
    .await
}
#[test]
fn slot_boundaries() {
    let mut b = vec![0; SIZE * COUNT];
    b[..SIZE].fill(42);
    let out = duplicate(&b, 1, 30).unwrap();
    assert_eq!(&out[..29 * SIZE], &b[..29 * SIZE]);
    assert_eq!(&out[29 * SIZE..], &b[..SIZE]);
    for pair in [(0, 1), (1, 31), (1, 1), (2, 1)] {
        assert!(duplicate(&b, pair.0, pair.1).is_err())
    }
    assert!(duplicate(&b[1..], 1, 2).is_err());
}
