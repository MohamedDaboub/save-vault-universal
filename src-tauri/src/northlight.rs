//! Control persistent.chunk layout from Save Vault's northlight.rs.
//! Universal checks and rewrites the outer Remedy CRC layer.
use serde_json::{json, Value};
use std::{collections::HashMap, sync::Arc};
use universal_save_editor::tree::{self, Backend, TreeDoc};
fn word(b: &[u8], p: usize) -> Option<u32> {
    Some(u32::from_le_bytes(b.get(p..p + 4)?.try_into().ok()?))
}
#[derive(Debug, Clone)]
struct Variables(Arc<[u8]>);
impl Backend for Variables {
    fn clone_box(&self) -> Box<dyn Backend> {
        Box::new(self.clone())
    }
    fn normalize(&self, p: usize, v: Value) -> Value {
        if word(&self.0, p - 4) == Some(2) {
            tree::round_f32(v)
        } else {
            v
        }
    }
    fn write(&self, _: &Value, changes: &[(usize, Value)]) -> Result<Vec<u8>, String> {
        let mut out = self.0.to_vec();
        for (pos, v) in changes {
            let x = match word(&out, *pos - 4) {
                Some(0) => v.as_bool().ok_or("Bool")? as u32,
                Some(1) => tree::int_in(v, i32::MIN as i128, i32::MAX as i128, "i32")? as u32,
                Some(2) => {
                    let f = v.as_f64().ok_or("Float")? as f32;
                    if !f.is_finite() {
                        return Err("Float".into());
                    }
                    f.to_bits()
                }
                _ => return Err("Control · type".into()),
            };
            out[*pos..*pos + 4].copy_from_slice(&x.to_le_bytes())
        }
        Ok(out)
    }
}
pub fn decode(b: &[u8]) -> Option<TreeDoc> {
    if word(b, 0) != Some(10) || b.get(4..14)? != b"persistent" {
        return None;
    }
    'scan: for pos in 14..270.min(b.len()) {
        let count = word(b, pos)? as usize;
        if !(8..=5000).contains(&count) || pos + 4 + 20 * count > b.len() {
            continue;
        }
        let mut view = json!({"Variables":{}});
        let mut map = HashMap::<String, usize>::new();
        let mut prev = None;
        for i in 0..count {
            let p = pos + 4 + i * 20;
            let id = word(b, p)?;
            let kind = word(b, p + 8)?;
            let value = word(b, p + 12)?;
            if prev.is_some_and(|x| x >= id) || word(b, p + 4)? > 16 || kind > 4 {
                continue 'scan;
            }
            prev = Some(id);
            let val = match kind {
                0 if value <= 1 => json!(value == 1),
                1 => json!(value as i32),
                2 if f32::from_bits(value).is_finite() => tree::f32_value(f32::from_bits(value)),
                _ => continue,
            };
            let name = format!("0x{id:08X}");
            view["Variables"][&name] = val;
            map.insert(format!("/Variables/{name}"), p + 12);
        }
        if !map.is_empty() {
            return Some(TreeDoc::new(
                view,
                map,
                "Control · Northlight",
                Box::new(Variables(b.into())),
            ));
        }
    }
    None
}
#[test]
fn control_crc() {
    let mut b = 10u32.to_le_bytes().to_vec();
    b.extend(b"persistent");
    b.extend(8u32.to_le_bytes());
    for i in 0u32..8 {
        for v in [100 + i, 1, 1, 42, 0] {
            b.extend(v.to_le_bytes())
        }
    }
    let mut crc = flate2::Crc::new();
    crc.update(&b);
    let mut raw = vec![6, 0, 0, 0, 6, 0, 0, 0];
    raw.extend(crc.sum().to_le_bytes());
    raw.extend(b);
    let dir = tempfile::tempdir().unwrap();
    let file = dir.path().join("persistent.chunk");
    std::fs::write(&file, raw).unwrap();
    let doc = crate::document::Document::open(file).unwrap();
    let (bytes, _) = doc
        .verified(vec![crate::Change {
            pointer: "/Variables/0x00000064".into(),
            value: "99".into(),
        }])
        .unwrap();
    let mut check = flate2::Crc::new();
    check.update(&bytes[12..]);
    assert_eq!(word(&bytes, 8), Some(check.sum()));
    assert_eq!(word(&bytes, 42), Some(99));
}
