//! Conservative fixed-width decoding. Never reconstruct unknown object data.
use serde_json::{json, Value};
use std::{collections::HashMap, sync::Arc};
use universal_save_editor::tree::{self, Backend, TreeDoc};
#[derive(Debug, Clone, Copy)]
enum Kind {
    Flag,
    Bool,
    I32,
    I64,
    U32,
    F32,
    F64,
}
fn word(b: &[u8], p: usize) -> Option<u32> {
    Some(u32::from_le_bytes(b.get(p..p + 4)?.try_into().ok()?))
}
#[derive(Debug, Clone)]
struct Fields(Arc<[u8]>, Vec<(usize, Kind)>);
impl Backend for Fields {
    fn clone_box(&self) -> Box<dyn Backend> {
        Box::new(self.clone())
    }
    fn normalize(&self, i: usize, v: Value) -> Value {
        if matches!(self.1[i].1, Kind::F32) {
            tree::round_f32(v)
        } else {
            v
        }
    }
    fn write(&self, _: &Value, changes: &[(usize, Value)]) -> Result<Vec<u8>, String> {
        let mut out = self.0.to_vec();
        for (i, v) in changes {
            let &(p, k) = self.1.get(*i).ok_or("index")?;
            let bytes = match k {
                Kind::Flag => vec![v.as_bool().ok_or("flag")? as u8],
                Kind::Bool => (v.as_bool().ok_or("bool")? as u32).to_le_bytes().to_vec(),
                Kind::I32 => (tree::int_in(v, i32::MIN as i128, i32::MAX as i128, "i32")? as i32)
                    .to_le_bytes()
                    .to_vec(),
                Kind::U32 => (tree::int_in(v, 0, u32::MAX as i128, "u32")? as u32)
                    .to_le_bytes()
                    .to_vec(),
                Kind::I64 => v.as_i64().ok_or("i64")?.to_le_bytes().to_vec(),
                Kind::F32 => {
                    let f = v.as_f64().ok_or("f32")? as f32;
                    if !f.is_finite() {
                        return Err("f32".into());
                    }
                    f.to_le_bytes().to_vec()
                }
                Kind::F64 => v
                    .as_f64()
                    .filter(|x| x.is_finite())
                    .ok_or("f64")?
                    .to_le_bytes()
                    .to_vec(),
            };
            out.get_mut(p..p + bytes.len())
                .ok_or("bounds")?
                .copy_from_slice(&bytes);
        }
        Ok(out)
    }
}
#[derive(Default)]
struct Index {
    slots: Vec<(usize, Kind)>,
    keys: HashMap<String, usize>,
}
impl Index {
    fn field(&mut self, b: &[u8], p: usize, k: Kind, path: String) -> Option<Value> {
        let x = if matches!(k, Kind::Flag) {
            u32::from(*b.get(p)?)
        } else {
            word(b, p)?
        };
        let val = match k {
            Kind::Bool | Kind::Flag if x <= 1 => json!(x == 1),
            Kind::Bool | Kind::Flag => return None,
            Kind::I32 => json!(x as i32),
            Kind::U32 => json!(x),
            Kind::I64 => json!(i64::from_le_bytes(b.get(p..p + 8)?.try_into().ok()?)),
            Kind::F32 => tree::f32_value(f32::from_bits(x)),
            Kind::F64 => json!(f64::from_le_bytes(b.get(p..p + 8)?.try_into().ok()?)),
        };
        if val.is_null() || self.keys.insert(path, self.slots.len()).is_some() {
            return None;
        }
        self.slots.push((p, k));
        Some(val)
    }
    fn finish(self, b: &[u8], view: Value, name: &str) -> Option<TreeDoc> {
        if self.slots.is_empty() {
            return None;
        }
        Some(TreeDoc::new(
            view,
            self.keys,
            name,
            Box::new(Fields(b.into(), self.slots)),
        ))
    }
}
// Godot 4 FileAccess.store_var. Reject object tags, shared arrays and typed containers.
fn variant(
    b: &[u8],
    p: &mut usize,
    index: &mut Index,
    path: &str,
    depth: usize,
    budget: &mut usize,
) -> Option<Value> {
    *budget = budget.checked_sub(1)?;
    if depth > 32 || path.len() > 1024 {
        return None;
    }
    let tag = word(b, *p)?;
    *p += 4;
    let at = *p;
    match tag {
        0 => Some(Value::Null),
        1 | 2 | 3 | 65538 | 65539 => {
            *p += if tag > 65535 { 8 } else { 4 };
            let k = match tag {
                1 => Kind::Bool,
                2 => Kind::I32,
                3 => Kind::F32,
                65538 => Kind::I64,
                _ => Kind::F64,
            };
            index.field(b, at, k, path.into())
        }
        4 => {
            let n = word(b, at)? as usize;
            *p += 4 + ((n + 3) & !3);
            b.get(..*p)?;
            Some(json!(std::str::from_utf8(b.get(at + 4..at + 4 + n)?).ok()?))
        }
        27 | 28 => {
            let n = word(b, at)? as usize;
            *p += 4;
            if n > *budget {
                return None;
            }
            let mut out = if tag == 27 { json!({}) } else { json!([]) };
            for i in 0..n {
                if tag == 27 {
                    if word(b, *p) != Some(4) {
                        return None;
                    }
                    let key = variant(b, p, index, path, depth + 1, budget)?;
                    let key = key.as_str()?;
                    if out.get(key).is_some() {
                        return None;
                    }
                    out[key] = variant(b, p, index, &tree::child(path, key), depth + 1, budget)?;
                } else {
                    out.as_array_mut()?.push(variant(
                        b,
                        p,
                        index,
                        &format!("{path}/{i}"),
                        depth + 1,
                        budget,
                    )?);
                }
            }
            Some(out)
        }
        _ => None,
    }
}
pub fn godot(b: &[u8]) -> Option<TreeDoc> {
    if b.len() > 16777216 || word(b, 0)? as usize != b.len() - 4 || !matches!(word(b, 4)?, 27 | 28)
    {
        return None;
    }
    let mut p = 4;
    let mut index = Index::default();
    let view = variant(b, &mut p, &mut index, "", 0, &mut 50000)?;
    if p != b.len() {
        return None;
    }
    index.finish(b, view, "Godot 4 · Variant")
}
// Read standard tagged UE properties even inside opaque struct payloads.
fn string(b: &[u8], p: usize) -> Option<(&str, usize)> {
    let len = word(b, p)? as usize;
    if !(2..=128).contains(&len) {
        return None;
    }
    let end = p + 4 + len;
    let bytes = b.get(p + 4..end)?.strip_suffix(&[0])?;
    if !bytes
        .iter()
        .all(|c| c.is_ascii_alphanumeric() || b"_ -.".contains(c))
    {
        return None;
    }
    Some((std::str::from_utf8(bytes).ok()?, end))
}
pub fn unreal(b: &[u8]) -> Option<TreeDoc> {
    if b.len() > 64 * 1024 * 1024 {
        return None;
    }
    let mut index = Index::default();
    let mut view = json!({"Properties":{}});
    let mut pos = 0;
    while pos + 32 <= b.len() {
        let start = pos;
        pos += 1;
        if b[start + 1] != 0 || b[start] == 0 {
            continue;
        }
        let Some((name, t)) = string(b, start) else {
            continue;
        };
        let Some((ty, h)) = string(b, t) else {
            continue;
        };
        let (k, n) = match ty {
            "IntProperty" => (Kind::I32, 4),
            "Int64Property" => (Kind::I64, 8),
            "UInt32Property" => (Kind::U32, 4),
            "FloatProperty" => (Kind::F32, 4),
            "DoubleProperty" => (Kind::F64, 8),
            _ => continue,
        };
        if word(b, h) != Some(n) || word(b, h + 4) != Some(0) || b.get(h + 8) != Some(&0) {
            continue;
        }
        let key = format!("{name} @ {start:08X}");
        let value = index.field(b, h + 9, k, tree::child("/Properties", &key))?;
        view["Properties"][key] = value;
        pos = h + 9 + n as usize;
        if index.slots.len() > 50000 {
            return None;
        }
    }
    if index.slots.len() < 2 && !b.starts_with(b"GVAS") {
        return None;
    }
    index.finish(b, view, "Unreal · tagged properties")
}
#[test]
fn nested_variants() {
    let mut b = [0u32, 27, 1, 4, 2, 0x7068, 28, 2, 2, 100, 1, 1]
        .into_iter()
        .flat_map(u32::to_le_bytes)
        .collect::<Vec<_>>();
    let n = (b.len() - 4) as u32;
    b[..4].copy_from_slice(&n.to_le_bytes());
    assert!(matches!(
        crate::codecs::decode(&b, &Default::default()).content,
        universal_save_editor::formats::Content::Tree(_)
    ));
    let mut t = godot(&b).unwrap();
    t.set("/hp/0", json!(50)).unwrap();
    let out = t.to_bytes().unwrap();
    assert_eq!(godot(&out).unwrap().view["hp"], json!([50, true]));
    assert!(godot(&b[..b.len() - 1]).is_none());
    b[8] = 255;
    assert!(godot(&b).is_none());
}
#[test]
fn embedded_tags() {
    let mut b = b"GVASopaque".to_vec();
    for s in ["Money", "IntProperty"] {
        b.extend(((s.len() + 1) as u32).to_le_bytes());
        b.extend(s.as_bytes());
        b.push(0)
    }
    b.extend([4, 0, 0, 0, 0, 0, 0, 0, 0, 20, 0, 0, 0]);
    assert!(matches!(
        crate::codecs::decode(&b, &Default::default()).content,
        universal_save_editor::formats::Content::Tree(_)
    ));
    let mut t = unreal(&b).unwrap();
    t.set("/Properties/Money @ 0000000A", json!(90)).unwrap();
    let out = t.to_bytes().unwrap();
    assert_eq!(unreal(&out).unwrap().view, t.view);
    assert_eq!(&out[..b.len() - 4], &b[..b.len() - 4]);
    assert!(unreal(&b[..b.len() - 1]).is_none());
}

// Remnant 2 offsets include the eight bytes omitted by Universal's chunk reader.
// Layout reference: AndrewSav/lib.remnant2.saves, Model/{SaveData,Parts/FName,Properties/Property}.
pub fn remnant(b: &[u8]) -> Option<TreeDoc> {
    fn name(b: &[u8], p: &mut usize) -> Option<String> {
        let len = word(b, *p)? as usize;
        if !(2..=1024).contains(&len) {
            return None;
        }
        *p += 4;
        let s = b.get(*p..*p + len)?;
        *p += len;
        if s.last() != Some(&0) || s[..len - 1].contains(&0) {
            return None;
        }
        Some(std::str::from_utf8(&s[..len - 1]).ok()?.to_owned())
    }
    let mut p = 16;
    if !name(b, &mut p)?.starts_with('/') {
        return None;
    }
    name(b, &mut p)?;
    let offset = |i| {
        if word(b, i + 4) == Some(0) {
            (word(b, i)? as usize).checked_sub(8)
        } else {
            None
        }
    };
    let names = offset(p)?;
    let objects = offset(p + 12)?;
    p += 20;
    if objects <= p || objects >= names || names >= b.len() || objects > 64 * 1024 * 1024 {
        return None;
    }
    let count = word(b, names)? as usize;
    if !(3..=32768).contains(&count) {
        return None;
    }
    let mut cursor = names + 4;
    let table = (0..count)
        .map(|_| name(b, &mut cursor))
        .collect::<Option<Vec<_>>>()?;
    let id = |pos| u16::from_le_bytes([b[pos], b[pos + 1]]) as usize;
    let mut view = json!({"Remnant 2":{}});
    let mut index = Index::default();
    while p + 16 <= objects {
        let at = p;
        p += 1;
        let Some(key) = table.get(id(at)) else {
            continue;
        };
        if key == "None"
            || key.ends_with("Property")
            || !key.bytes().all(|c| c.is_ascii_alphanumeric() || c == b'_')
        {
            continue;
        }
        let (kind, n) = match table.get(id(at + 2)).map(String::as_str) {
            Some("BoolProperty") if b[at + 12] <= 1 => (Kind::Flag, 0),
            Some("IntProperty") => (Kind::I32, 4),
            Some("UInt32Property") => (Kind::U32, 4),
            Some("FloatProperty") => (Kind::F32, 4),
            Some("Int64Property") => (Kind::I64, 8),
            Some("DoubleProperty") => (Kind::F64, 8),
            _ => continue,
        };
        let flag = matches!(kind, Kind::Flag);
        let next = if flag { at + 14 } else { at + 13 + n };
        if next + 2 > objects
            || word(b, at + 4)? != n as u32
            || word(b, at + 8)? != 0
            || b[at + if flag { 13 } else { 12 }] != 0
            || id(next) >= count
        {
            continue;
        }
        let label = format!("{key} @ {at:08X}");
        view["Remnant 2"][&label] = index.field(
            b,
            at + if flag { 12 } else { 13 },
            kind,
            tree::child("/Remnant 2", &label),
        )?;
        if index.slots.len() > 50000 {
            return None;
        }
        p = next;
    }
    index.finish(b, view, "Remnant 2 · FName")
}

#[test]
fn remnant_names_and_bounds() {
    fn string(b: &mut Vec<u8>, s: &str) {
        b.extend(((s.len() + 1) as u32).to_le_bytes());
        b.extend(s.as_bytes());
        b.push(0)
    }
    let mut b = vec![0; 16];
    string(&mut b, "/Script/Remnant");
    string(&mut b, "Profile");
    let header = b.len();
    b.extend([0; 20]);
    b.extend([1, 0, 2, 0, 4, 0, 0, 0, 0, 0, 0, 0, 0]);
    let value = b.len();
    b.extend(1337i32.to_le_bytes());
    let flag = b.len();
    b.extend([3, 0, 4, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0]);
    b.extend([0, 0]);
    let obj = b.len() + 8;
    b.extend([0; 4]);
    let names = b.len() + 8;
    b.extend(5u32.to_le_bytes());
    for key in [
        "None",
        "Quantity",
        "IntProperty",
        "Unlocked",
        "BoolProperty",
    ] {
        string(&mut b, key)
    }
    b[header..header + 8].copy_from_slice(&names.to_le_bytes());
    b[header + 12..header + 20].copy_from_slice(&obj.to_le_bytes());
    for end in 0..b.len() {
        assert!(remnant(&b[..end]).is_none())
    }
    let mut t = remnant(&b).unwrap();
    assert_eq!(
        t.view["Remnant 2"]
            .as_object()
            .unwrap()
            .values()
            .next()
            .unwrap(),
        1337
    );
    let k = t.view["Remnant 2"]
        .as_object()
        .unwrap()
        .keys()
        .next()
        .unwrap();
    t.set(&format!("/Remnant 2/{k}"), json!(42)).unwrap();
    t.set(&format!("/Remnant 2/Unlocked @ {flag:08X}"), json!(false))
        .unwrap();
    let out = t.to_bytes().unwrap();
    let mut expected = b.clone();
    expected[flag + 12] = 0;
    expected[value..value + 4].copy_from_slice(&42i32.to_le_bytes());
    assert_eq!(out, expected);
    assert!(remnant(&out).is_some());
    b[flag + 13] = 1;
    b[value - 1] = 1;
    assert!(remnant(&b).is_none());
}
