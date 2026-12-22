// Lecteur adapté de Save Vault (MohamedDaboub), src-tauri/src/dat1.rs.
//! Analyseur et éditeur pour les sauvegardes Insomniac Games (`1TAD` / `DAT1`).
//! Utilisé par *Marvel's Spider-Man Remastered*, *Spider-Man: Miles Morales*,
//! *Spider-Man 2* et *Ratchet & Clank: Rift Apart*.
//!
//! Structure du conteneur :
//! - En-tête (16 octets) : magic `"1TAD"`, version/type (`u32 LE`), taille totale (`u32 LE`), nombre de sections (`u32 LE`).
//! - Table des sections (`count * 12` octets) : `(tag_hash: u32, offset: u32, size: u32)`.
//! - Table globale des chaînes (entre la table des sections et la première section) : chaînes UTF-8 terminées par `\0`.
//! - Sections Config (`0x03150044`) : arbres d'objets dont chaque nom de propriété pointe dans la table des chaînes.
//!
//! Les nombres et booléens sont réécrits à leur position initiale.
//! Les chaînes restent en lecture seule pour préserver les références.

use serde_json::Value;
use std::collections::{BTreeMap, HashMap};
use std::sync::Arc;
use universal_save_editor::tree::{self, Backend, TreeDoc};

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Dat1ValKind {
    U8,
    U16,
    U32,
    U64,
    I8,
    I16,
    I32,
    I64,
    F32,
    Bool,
    FixedAscii,
    VarString,
}

#[derive(Debug, Clone)]
pub struct Dat1Property {
    pub path: Vec<String>,
    pub value: Value,
    offset: usize,
    val_kind: Dat1ValKind,
}

#[derive(Debug, Clone)]
pub struct Dat1Doc {
    pub raw: Vec<u8>,
    pub props: Vec<Dat1Property>,
}

pub fn is_dat1(bytes: &[u8]) -> bool {
    if !bytes.starts_with(b"1TAD") || bytes.len() < 16 {
        return false;
    }
    let total = u32::from_le_bytes([bytes[8], bytes[9], bytes[10], bytes[11]]) as usize;
    let count = u32::from_le_bytes([bytes[12], bytes[13], bytes[14], bytes[15]]) as usize;
    count > 0 && count <= 256 && 16 + count * 12 <= bytes.len() && total <= bytes.len() + 64
}

#[inline]
fn align_up(v: usize, align: usize) -> usize {
    (v + align - 1) & !(align - 1)
}

#[inline]
fn read_u32(b: &[u8], o: usize) -> Option<u32> {
    b.get(o..o + 4)
        .and_then(|s| s.try_into().ok())
        .map(u32::from_le_bytes)
}

#[inline]
fn read_u16(b: &[u8], o: usize) -> Option<u16> {
    b.get(o..o + 2)
        .and_then(|s| s.try_into().ok())
        .map(u16::from_le_bytes)
}

#[inline]
fn read_u64(b: &[u8], o: usize) -> Option<u64> {
    b.get(o..o + 8)
        .and_then(|s| s.try_into().ok())
        .map(u64::from_le_bytes)
}

fn read_cstr(data: &[u8], off: usize, str_end: usize) -> Option<String> {
    if off < 16 || off >= str_end || off >= data.len() {
        return None;
    }
    let limit = str_end.min(data.len()).min(off + 256);
    let rel = data[off..limit].iter().position(|&b| b == 0)?;
    Some(String::from_utf8_lossy(&data[off..off + rel]).into_owned())
}

fn friendly_section_name(idx: usize, tag: u32, tree_keys: &[String]) -> String {
    if let Some(first) = tree_keys.first() {
        match first.as_str() {
            "Benchmarks" => return "Benchmarks".into(),
            "Segments" => return "StorySegments".into(),
            "TowerData" => return "Towers".into(),
            "LandmarkData" => return "Landmarks".into(),
            "Challenges" => return "Challenges".into(),
            "Trophies" => return "Trophies".into(),
            "CurrentLightingMode" => return "WorldState".into(),
            "CircuitPuzzleSave" => return "PlayerSave".into(),
            _ => return format!("Section_{idx}_{first}"),
        }
    }
    format!("Section_{idx}_{tag:08X}")
}

fn parse_node(
    full: &[u8],
    sec_abs_off: usize,
    buf: &[u8],
    pos: usize,
    str_end: usize,
    path: &[String],
    out: &mut Vec<Dat1Property>,
    root_keys_out: Option<&mut Vec<String>>,
    depth: usize,
) -> Option<usize> {
    if depth > 12 || pos + 12 > buf.len() {
        return None;
    }
    let magic = read_u32(buf, pos)?;
    if magic != 0x0315_0044 {
        return None;
    }
    let nprops = read_u32(buf, pos + 4)? as usize;
    let bsize = read_u32(buf, pos + 8)? as usize;
    if nprops > 512 || pos + 12 + nprops * 12 > buf.len() {
        return None;
    }
    let node_end = (pos + 12 + bsize).min(buf.len());
    let mut entries = Vec::with_capacity(nprops);
    let mut root_keys = Vec::with_capacity(nprops);

    for i in 0..nprops {
        let h = read_u32(buf, pos + 12 + i * 8)?;
        let fv = read_u32(buf, pos + 12 + i * 8 + 4)?;
        let no = read_u32(buf, pos + 12 + nprops * 8 + i * 4)? as usize;
        let name = read_cstr(full, no, str_end).unwrap_or_else(|| format!("prop_{h:08x}"));
        if depth == 0 {
            root_keys.push(name.clone());
        }
        let typ = ((fv >> 24) & 0xFF) as u8;
        let cnt = ((fv & 0x00FF_FFFF) >> 4) as usize;
        entries.push((name, typ, cnt));
    }
    if let Some(rk) = root_keys_out {
        *rk = root_keys;
    }

    let mut cur = pos + 12 + nprops * 12;
    for (nm, typ, cnt) in entries {
        // Remastered writes a one-byte placeholder even for the empty preorder field.
        if typ == 0x13
            && cnt == 0
            && nm == "PreorderWeaponInfo"
            && depth == 0
            && buf.get(cur) == Some(&0)
        {
            cur += 1;
        }
        if typ == 0x13 || cnt == 0 {
            continue;
        }
        let mut p = path.to_vec();
        p.push(nm);

        // Tableau de caractères ASCII/UTF-8 fixe (ex. SaveFilename [u8; 256])
        if typ == 0x00 && cnt >= 16 && cur + cnt <= buf.len() {
            let slice = &buf[cur..cur + cnt];
            let nul = slice.iter().position(|&b| b == 0).unwrap_or(slice.len());
            if slice[..nul].iter().all(|&b| b >= 0x20 && b != 0x7F) {
                let text = String::from_utf8_lossy(&slice[..nul]).into_owned();
                out.push(Dat1Property {
                    path: p,

                    value: Value::String(text),
                    offset: sec_abs_off + cur,
                    val_kind: Dat1ValKind::FixedAscii,
                });
                cur += cnt;
                continue;
            }
        }

        for idx in 0..cnt {
            if out.len() >= 12_000 {
                return Some(node_end);
            }
            let item_path = if cnt == 1 {
                p.clone()
            } else {
                let mut ip = p.clone();
                ip.push(format!("[{idx}]"));
                ip
            };
            match typ {
                0x00 => {
                    if cur >= buf.len() {
                        return None;
                    }
                    out.push(Dat1Property {
                        path: item_path,
                        value: Value::from(buf[cur]),
                        offset: sec_abs_off + cur,
                        val_kind: Dat1ValKind::U8,
                    });
                    cur += 1;
                }
                0x01 => {
                    cur = align_up(cur, 2);
                    let v = read_u16(buf, cur)?;
                    out.push(Dat1Property {
                        path: item_path,
                        value: Value::from(v),
                        offset: sec_abs_off + cur,
                        val_kind: Dat1ValKind::U16,
                    });
                    cur += 2;
                }
                0x02 => {
                    cur = align_up(cur, 4);
                    let v = read_u32(buf, cur)?;
                    out.push(Dat1Property {
                        path: item_path,
                        value: Value::from(v),
                        offset: sec_abs_off + cur,
                        val_kind: Dat1ValKind::U32,
                    });
                    cur += 4;
                }
                0x03 => {
                    cur = align_up(cur, 4);
                    let v = read_u64(buf, cur)?;
                    out.push(Dat1Property {
                        path: item_path,
                        value: Value::from(v),
                        offset: sec_abs_off + cur,
                        val_kind: Dat1ValKind::U64,
                    });
                    cur += 8;
                }
                0x04 => {
                    if cur >= buf.len() {
                        return None;
                    }
                    let v = buf[cur] as i8;
                    out.push(Dat1Property {
                        path: item_path,
                        value: Value::from(v),
                        offset: sec_abs_off + cur,
                        val_kind: Dat1ValKind::I8,
                    });
                    cur += 1;
                }
                0x05 => {
                    cur = align_up(cur, 2);
                    let v = read_u16(buf, cur)? as i16;
                    out.push(Dat1Property {
                        path: item_path,
                        value: Value::from(v),
                        offset: sec_abs_off + cur,
                        val_kind: Dat1ValKind::I16,
                    });
                    cur += 2;
                }
                0x06 => {
                    cur = align_up(cur, 4);
                    let v = read_u32(buf, cur)? as i32;
                    out.push(Dat1Property {
                        path: item_path,
                        value: Value::from(v),
                        offset: sec_abs_off + cur,
                        val_kind: Dat1ValKind::I32,
                    });
                    cur += 4;
                }
                0x07 => {
                    cur = align_up(cur, 4);
                    let v = read_u64(buf, cur)? as i64;
                    out.push(Dat1Property {
                        path: item_path,
                        value: Value::from(v),
                        offset: sec_abs_off + cur,
                        val_kind: Dat1ValKind::I64,
                    });
                    cur += 8;
                }
                0x08 => {
                    cur = align_up(cur, 4);
                    let bits = read_u32(buf, cur)?;
                    let f = f32::from_le_bytes(bits.to_le_bytes());
                    let val = if f.is_finite() {
                        tree::f32_value(f)
                    } else {
                        Value::Null
                    };
                    out.push(Dat1Property {
                        path: item_path,
                        value: val,
                        offset: sec_abs_off + cur,
                        val_kind: Dat1ValKind::F32,
                    });
                    cur += 4;
                }
                0x0A => {
                    cur = align_up(cur, 4);
                    let slen = read_u32(buf, cur)? as usize;
                    cur += 4;
                    if slen == 0 {
                        out.push(Dat1Property {
                            path: item_path,
                            value: Value::String(String::new()),
                            offset: sec_abs_off + cur,
                            val_kind: Dat1ValKind::VarString,
                        });
                    } else {
                        if cur + 12 + slen + 1 > buf.len() {
                            return None;
                        }
                        cur += 12; // CRC32 + CRC64 de la chaîne
                        let s = String::from_utf8_lossy(&buf[cur..cur + slen]).into_owned();
                        out.push(Dat1Property {
                            path: item_path,
                            value: Value::String(s),
                            offset: sec_abs_off + cur,
                            val_kind: Dat1ValKind::VarString,
                        });
                        cur += slen + 1;
                    }
                }
                0x0D => {
                    cur = align_up(cur, 4);
                    if cur + 4 > buf.len() {
                        return None;
                    }
                    let next = parse_node(
                        full,
                        sec_abs_off,
                        buf,
                        cur + 4,
                        str_end,
                        &item_path,
                        out,
                        None,
                        depth + 1,
                    )?;
                    cur = next;
                }
                0x0F => {
                    if cur >= buf.len() {
                        return None;
                    }
                    out.push(Dat1Property {
                        path: item_path,
                        value: Value::Bool(buf[cur] != 0),
                        offset: sec_abs_off + cur,
                        val_kind: Dat1ValKind::Bool,
                    });
                    cur += 1;
                }
                _ => return Some(node_end),
            }
        }
    }
    Some(align_up(cur, 4).max(node_end))
}

// TVNI item records have an 8-byte type/size header. Only stacks have
// this type, width and mask. Other inventory entries stay byte-identical.
fn inventory(buf: &[u8], base: usize) -> Option<Vec<Dat1Property>> {
    if buf.get(8..12)? != b"TVNI" {
        return None;
    }
    let end = 8 + read_u32(buf, 4)? as usize;
    let count = read_u32(buf, 12)? as usize;
    if end > buf.len() || count > 4096 {
        return None;
    }
    let mut result = vec![];
    let mut cursor = 16;
    for _ in 0..count {
        let kind = read_u32(buf, cursor)?;
        let len = read_u32(buf, cursor + 4)? as usize;
        cursor += 8;
        if cursor + len > end {
            return None;
        }
        if kind == 0xc69d8b53 && len == 28 && buf[cursor] == 0x3f {
            let id = read_u64(buf, cursor + 1)?;
            let qty = read_u32(buf, cursor + 17)?;
            result.push(Dat1Property {
                path: vec!["InventoryStacks".into(), format!("{id:016X}")],
                value: Value::from(qty),
                offset: base + cursor + 17,
                val_kind: Dat1ValKind::U32,
            });
        }
        cursor += len;
    }
    Some(result)
}

pub fn parse_dat1(bytes: &[u8]) -> Option<Dat1Doc> {
    if !is_dat1(bytes) {
        return None;
    }
    if bytes.len() > 32 * 1024 * 1024 {
        return None;
    }
    let count = read_u32(bytes, 12)? as usize;
    let mut secs = Vec::with_capacity(count);
    let mut min_sec_off = bytes.len();
    for i in 0..count {
        let base = 16 + i * 12;
        let tag = read_u32(bytes, base)?;
        let off = read_u32(bytes, base + 4)? as usize;
        let size = read_u32(bytes, base + 8)? as usize;
        if off.saturating_add(size) > bytes.len() || off < 16 + count * 12 {
            return None;
        }
        if off < min_sec_off {
            min_sec_off = off;
        }
        secs.push((tag, off, size));
    }

    let str_end = min_sec_off;
    let mut props = Vec::new();
    let mut nodes = 0;
    let mut section_counts: HashMap<String, usize> = HashMap::new();

    // Only expose the extra counters on the known Remastered layout.
    let mut extra = Vec::new();
    if read_u32(bytes, 4) == Some(8) {
        for &(tag, off, size) in &secs {
            let buf = &bytes[off..off + size];
            if tag == 0x586e01a8
                && buf.len() == 1807
                && buf.starts_with(&[9, 1, 0, 0, 0, 0x24, 0x0b, 0xd6, 0xf2])
                && read_u32(buf, 29) == Some(174)
            {
                for (key, index) in [("Experience", 9), ("SkillPoints", 25)] {
                    extra.push(Dat1Property {
                        path: vec!["Progression".into(), key.into()],
                        value: Value::from(read_u32(buf, index)?),
                        offset: off + index,
                        val_kind: Dat1ValKind::U32,
                    });
                }
            }
        }
        if extra.len() == 2 {
            // Candidate skill block observed in Remastered saves. Require the exact ID sequence.
            const SKILLS: [u32; 33] = [
                0x443d4d0d, 0x7e1ab49f, 0xec8b1cf9, 0x482dcd92, 0x4bac9757, 0x806e6e0f, 0x9514c323,
                0xb4e5b450, 0x8ce68237, 0x5f74ffcf, 0xf684a524, 0xd31a9d4e, 0xaa00e047, 0x9a3f8bb4,
                0x63e04726, 0x7a8b2103, 0xadc5284d, 0xbcee0ee5, 0x894c358d, 0x11ed1d71, 0x213a8502,
                0xc65bcf53, 0x5237b4ba, 0xeebe9521, 0x7ae66185, 0xc3a009ec, 0xfef2327a, 0x34cc50d4,
                0x6ca64b3b, 0x2076c169, 0x9117c09e, 0xcc08c283, 0x4beed1b3,
            ];
            let first = extra[0].offset + 24;
            if SKILLS.iter().enumerate().all(|(i, id)| {
                let at = first + i * 8;
                read_u32(bytes, at) == Some(*id)
                    && bytes[at + 4] <= 1
                    && bytes[at + 5..at + 7] == [0, 0]
                    && bytes[at + 7] <= 1
            }) {
                for (i, id) in SKILLS.iter().enumerate() {
                    let offset = first + 8 * i + 4;
                    extra.push(Dat1Property {
                        path: vec!["SkillFlags".into(), format!("{:02} · {id:08X}", i + 1)],
                        value: Value::Bool(bytes[offset] == 1),
                        offset,
                        val_kind: Dat1ValKind::Bool,
                    });
                }
            }
            for &(tag, off, size) in &secs {
                if tag == 0x00d0a9df && size >= 16 {
                    if let Some(items) = inventory(&bytes[off..off + size], off) {
                        extra.extend(items)
                    }
                }
            }
        }
    }
    for (sec_idx, (tag, off, size)) in secs.into_iter().enumerate() {
        let buf = &bytes[off..off + size];
        let mut cursor = 0usize;
        while cursor + 16 <= buf.len() {
            let Some(rel_hit) = buf[cursor..]
                .windows(4)
                .position(|w| w == [0x44, 0x00, 0x15, 0x03])
            else {
                break;
            };
            nodes += 1;
            if nodes > 4096 {
                return None;
            }
            let hit = cursor + rel_hit;
            let mut root_keys = Vec::new();
            let mut local_props = Vec::new();
            if let Some(endp) = parse_node(
                bytes,
                off,
                buf,
                hit,
                str_end,
                &[],
                &mut local_props,
                Some(&mut root_keys),
                0,
            ) {
                let sec_label = friendly_section_name(sec_idx, tag, &root_keys);
                let dup = section_counts.entry(sec_label.clone()).or_insert(0);
                *dup += 1;
                let final_sec = if *dup == 1 {
                    sec_label
                } else {
                    format!("{sec_label}_{dup}")
                };
                for mut pr in local_props {
                    let mut new_path = vec![final_sec.clone()];
                    new_path.extend(pr.path);
                    pr.path = new_path;
                    if props.len() >= 100_000 {
                        return None;
                    }
                    props.push(pr);
                }
                cursor = endp.max(hit + 4);
            } else {
                cursor = hit + 4;
            }
        }
    }

    if props
        .iter()
        .any(|p| p.path == ["PlayerSave", "PlayerLevel"])
    {
        props.extend(extra)
    }
    if props.is_empty() {
        return None;
    }

    // Dédoublonne d'éventuels chemins identiques dans un même conteneur
    let mut seen: BTreeMap<Vec<String>, usize> = BTreeMap::new();
    for p in &mut props {
        let cnt = seen.entry(p.path.clone()).or_insert(0);
        *cnt += 1;
        if *cnt > 1 {
            if let Some(last) = p.path.last_mut() {
                *last = format!("{last}#{cnt}");
            }
        }
    }

    Some(Dat1Doc {
        raw: bytes.to_vec(),
        props,
    })
}

#[derive(Clone, Debug)]
struct Writer(Arc<Dat1Doc>);
impl Backend for Writer {
    fn clone_box(&self) -> Box<dyn Backend> {
        Box::new(self.clone())
    }
    fn normalize(&self, i: usize, v: Value) -> Value {
        if self.0.props[i].val_kind == Dat1ValKind::F32 {
            tree::round_f32(v)
        } else {
            v
        }
    }
    fn check(&self, id: usize, value: &Value) -> Result<(), String> {
        if self.0.props[id].path == ["PlayerSave", "PlayerLevel"]
            && self
                .0
                .props
                .iter()
                .any(|p| p.path == ["Progression", "SkillPoints"])
        {
            tree::int_in(value, 1, 50, "PlayerLevel")?;
        }
        Ok(())
    }
    fn write(&self, _: &Value, changes: &[(usize, Value)]) -> Result<Vec<u8>, String> {
        let mut raw = self.0.raw.clone();
        for (i, v) in changes {
            let p = self.0.props.get(*i).ok_or("DAT1 index")?;
            macro_rules! int {
                ($ty:ty) => {{
                    let x = tree::int_in(v, <$ty>::MIN as i128, <$ty>::MAX as i128, "DAT1")?;
                    (x as $ty).to_le_bytes().to_vec()
                }};
            }
            use Dat1ValKind::*;
            let b = match p.val_kind {
                U8 => int!(u8),
                U16 => int!(u16),
                U32 => int!(u32),
                U64 => int!(u64),
                I8 => int!(i8),
                I16 => int!(i16),
                I32 => int!(i32),
                I64 => int!(i64),
                Bool => vec![v.as_bool().ok_or("DAT1 bool")? as u8],
                F32 => {
                    let f = v.as_f64().ok_or("DAT1 float")? as f32;
                    if !f.is_finite() {
                        return Err("DAT1 float".into());
                    }
                    f.to_le_bytes().to_vec()
                }
                FixedAscii | VarString => return Err("DAT1 · lecture seule".into()),
            };
            raw.get_mut(p.offset..p.offset + b.len())
                .ok_or("DAT1 offset")?
                .copy_from_slice(&b)
        }
        Ok(raw)
    }
}
pub fn decode(bytes: &[u8]) -> Option<TreeDoc> {
    let doc = parse_dat1(bytes)?;
    let mut view = serde_json::json!({});
    let mut editable = HashMap::<String, usize>::new();
    for (id, p) in doc.props.iter().enumerate() {
        let mut ptr = String::new();
        let mut node = &mut view;
        for key in &p.path {
            ptr = tree::child(&ptr, key);
            node = node
                .as_object_mut()?
                .entry(key.clone())
                .or_insert_with(|| serde_json::json!({}));
        }
        if !node.as_object()?.is_empty() {
            return None;
        }
        *node = p.value.clone();
        if !matches!(p.val_kind, Dat1ValKind::VarString | Dat1ValKind::FixedAscii)
            && !p.value.is_null()
        {
            editable.insert(ptr, id);
        }
    }
    Some(TreeDoc::new(
        view,
        editable,
        "Insomniac · DAT1",
        Box::new(Writer(Arc::new(doc))),
    ))
}
#[test]
fn dat1_synthetique_lecture_et_modification() {
    // Construit un conteneur 1TAD minimal avec une table des chaînes et un noeud 0x03150044
    let mut buf = Vec::new();
    buf.extend_from_slice(b"1TAD");
    buf.extend_from_slice(&8u32.to_le_bytes());
    buf.extend_from_slice(&0u32.to_le_bytes()); // total_size patché à la fin
    buf.extend_from_slice(&1u32.to_le_bytes()); // 1 section
    let sec_table_pos = buf.len();
    buf.extend_from_slice(&0x12345678u32.to_le_bytes());
    buf.extend_from_slice(&0u32.to_le_bytes()); // sec_off patché
    buf.extend_from_slice(&0u32.to_le_bytes()); // sec_size patché

    let name1_off = buf.len() as u32;
    buf.extend_from_slice(b"PlayerLevel\0");
    let name2_off = buf.len() as u32;
    buf.extend_from_slice(b"NewGamePlus\0");
    while buf.len() % 4 != 0 {
        buf.push(0);
    }

    let sec_off = buf.len();
    buf.extend_from_slice(&0u32.to_le_bytes());
    buf.extend_from_slice(&0x0315_0044u32.to_le_bytes());
    buf.extend_from_slice(&2u32.to_le_bytes()); // 2 props
    buf.extend_from_slice(&28u32.to_le_bytes()); // bsize = 2*12 + 4
    buf.extend_from_slice(&0x11111111u32.to_le_bytes());
    buf.extend_from_slice(&0x0000_0010u32.to_le_bytes()); // u8 x1
    buf.extend_from_slice(&0x22222222u32.to_le_bytes());
    buf.extend_from_slice(&0x0F00_0010u32.to_le_bytes()); // bool x1
    buf.extend_from_slice(&name1_off.to_le_bytes());
    buf.extend_from_slice(&name2_off.to_le_bytes());
    buf.push(15); // PlayerLevel = 15
    buf.push(0); // NewGamePlus = false
    buf.extend_from_slice(&[0, 0]);
    let sec_size = buf.len() - sec_off;

    let total = buf.len() as u32;
    buf[8..12].copy_from_slice(&total.to_le_bytes());
    buf[sec_table_pos + 4..sec_table_pos + 8].copy_from_slice(&(sec_off as u32).to_le_bytes());
    buf[sec_table_pos + 8..sec_table_pos + 12].copy_from_slice(&(sec_size as u32).to_le_bytes());

    let mut t = decode(&buf).unwrap();
    let key = "/Section_0_PlayerLevel/PlayerLevel";
    assert_eq!(t.to_bytes().unwrap(), buf);
    t.set(key, Value::from(42)).unwrap();
    let out = t.to_bytes().unwrap();
    assert_eq!(
        decode(&out).unwrap().view.pointer(key),
        Some(&Value::from(42))
    );
    assert_eq!(buf.iter().zip(out).filter(|(a, b)| **a != *b).count(), 1);
    t.set(key, Value::from(256)).unwrap();
    assert!(t.to_bytes().is_err());
}
#[test]
#[ignore = "Read-only local DAT1 samples via DAT1_SAMPLES"]
fn local_dat1() {
    let mut count = 0;
    for entry in walkdir::WalkDir::new(std::env::var("DAT1_SAMPLES").unwrap())
        .into_iter()
        .flatten()
        .filter(|e| e.file_type().is_file())
    {
        let bytes = std::fs::read(entry.path()).unwrap();
        if !bytes.starts_with(b"1TAD") || !entry.file_name().to_string_lossy().starts_with("slot") {
            continue;
        }
        let mut t = decode(&bytes).unwrap();
        assert_eq!(t.to_bytes().unwrap(), bytes);
        let key = t
            .editable
            .iter()
            .find_map(|(k, _)| {
                t.view
                    .pointer(k.as_ref())
                    .is_some_and(Value::is_boolean)
                    .then(|| k.to_string())
            })
            .unwrap();
        let new = !t.view.pointer(&key).unwrap().as_bool().unwrap();
        t.set(&key, Value::Bool(new)).unwrap();
        let out = t.to_bytes().unwrap();
        assert_eq!(bytes.iter().zip(&out).filter(|(a, b)| a != b).count(), 1);
        assert_eq!(decode(&out).unwrap().view, t.view);
        let doc = crate::document::Document::open(entry.path().to_owned()).unwrap();
        assert!(doc.summary()["format"].as_str().unwrap().contains("DAT1"));
        let (saved, _) = doc
            .verified(vec![crate::Change {
                pointer: key,
                value: new.to_string(),
            }])
            .unwrap();
        assert!(saved == out);
        // The first random boolean can itself be the flag checked below.
        let t = decode(&bytes).unwrap();
        assert_eq!(t.view["SkillFlags"].as_object().unwrap().len(), 33);
        let level = t
            .view
            .pointer("/PlayerSave/PlayerLevel")
            .unwrap()
            .as_u64()
            .unwrap();
        let skill = "/SkillFlags/01 · 443D4D0D";
        let (patched, _) = doc
            .verified(vec![crate::Change {
                pointer: skill.into(),
                value: (!t.view.pointer(skill).unwrap().as_bool().unwrap()).to_string(),
            }])
            .unwrap();
        assert_eq!(
            bytes.iter().zip(patched).filter(|(a, b)| **a != *b).count(),
            1
        );
        let items = t.view["InventoryStacks"].as_object().unwrap();
        println!("Level {level}, {} stacks", items.len());
        assert!((1..=50).contains(&level) && items.len() >= 6);
        for key in [
            "/PlayerSave/PlayerLevel".to_owned(),
            "/Progression/SkillPoints".into(),
            "/Progression/Experience".into(),
            format!("/InventoryStacks/{}", items.keys().next().unwrap()),
        ] {
            let old = t.view.pointer(&key).unwrap().as_u64().unwrap();
            let value = if old > 0 { old - 1 } else { 1 };
            let (out, check) = doc
                .verified(vec![crate::Change {
                    pointer: key.clone(),
                    value: value.to_string(),
                }])
                .unwrap();
            assert_eq!(out.len(), bytes.len());
            assert_eq!(
                crate::document::root(&check.content)
                    .unwrap()
                    .pointer(&key)
                    .unwrap(),
                value
            );
        }
        count += 1;
    }
    println!("DAT1 round trips: {count}");
    assert!(count > 0)
}
