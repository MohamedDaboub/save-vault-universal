//! Steam HP1Slot / HP2Slot. No offsets are applied unless all integrity fields agree.
//! See THIRD_PARTY_NOTICES.md for the format reference and character table.
use serde_json::{json, Value};
use std::{
    collections::HashMap,
    sync::{Arc, OnceLock},
};
use universal_save_editor::tree::{self, Backend, TreeDoc};

type Row = (usize, bool, String);
fn characters() -> &'static [Row] {
    static ROWS: OnceLock<Vec<Row>> = OnceLock::new();
    ROWS.get_or_init(|| serde_json::from_str(include_str!("hp_characters.json")).unwrap())
}
fn word(data: &[u8], p: usize) -> u32 {
    u32::from_le_bytes(data[p..p + 4].try_into().unwrap())
}
fn crc(data: &[u8]) -> u32 {
    let mut h = flate2::Crc::new();
    h.update(data);
    h.sum()
}
fn fnv(data: &[u8]) -> u32 {
    !data
        .iter()
        .fold(u32::MAX, |h, &v| h.wrapping_mul(0x1000193) ^ u32::from(v))
}
fn put(b: &mut [u8], p: usize, n: u32) {
    b[p..p + 4].copy_from_slice(&n.to_le_bytes())
}

#[derive(Clone, Copy, Debug)]
struct Layout {
    start: usize,
    len: usize,
    studs: usize,
    bricks: usize,
    second: bool,
}
const FIRST: Layout = Layout {
    start: 44,
    len: 0x5e148,
    studs: 0x1a80,
    bricks: 0x1a8a,
    second: false,
};
const SECOND: Layout = Layout {
    start: 48,
    len: 0x54660,
    studs: 0x1a78,
    bricks: 0x1a82,
    second: true,
};
const CHAR: usize = 0x377c;
const PROGRESS: usize = 0x1a80;
fn refresh(out: &mut [u8], l: Layout) {
    let p = l.start;
    let percent = fnv(&out[p - 12..p - 8]);
    let data = fnv(&out[p..p + l.len]);
    put(out, p - 8, percent);
    put(out, p - 4, data);
    let check = crc(&out[32..]);
    put(out, 4, check);
}
#[derive(Clone, Debug)]
struct Slot(Arc<[u8]>, Layout);
impl Backend for Slot {
    fn clone_box(&self) -> Box<dyn Backend> {
        Box::new(self.clone())
    }
    fn check(&self, id: usize, v: &Value) -> Result<(), String> {
        if id == 0 && v.as_u64().is_some_and(|x| x <= 999_999_999) {
            return Ok(());
        }
        if id > 0 && self.1.second && id <= characters().len() && v.as_bool() == Some(true) {
            return Ok(());
        }
        Err("Studs 0–999999999 · Unlock only".into())
    }
    fn write(&self, _: &Value, changes: &[(usize, Value)]) -> Result<Vec<u8>, String> {
        let mut out = self.0.to_vec();
        let l = self.1;
        let p = l.start;
        let mut extra = 0;
        for (id, v) in changes {
            self.check(*id, v)?;
            if *id == 0 {
                let size = if l.second { 8 } else { 4 };
                let at = p + l.studs;
                out[at..at + size].copy_from_slice(&v.as_u64().unwrap().to_le_bytes()[..size]);
            } else {
                let (n, paid, _) = &characters()[id - 1];
                let flag = p + CHAR + 0x74 + n;
                if out[flag] == 0 {
                    out[flag] = 1;
                    out[p + CHAR + n / 8] |= 1 << (n % 8);
                    extra += u16::from(*paid)
                }
            }
        }
        if extra != 0 {
            let a = p + PROGRESS;
            let pts = (u16::from_le_bytes([out[a], out[a + 1]]) + extra).min(699);
            out[a..a + 2].copy_from_slice(&pts.to_le_bytes());
            put(
                &mut out,
                p - 12,
                ((f64::from(pts) * 100.0 / 699.0) as f32).to_bits(),
            );
        }
        refresh(&mut out, l);
        Ok(out)
    }
}
pub fn decode(b: &[u8]) -> Option<TreeDoc> {
    let l = match b.len() {
        0x5f04c => FIRST,
        0x546b0 => SECOND,
        _ => return None,
    };
    let p = l.start;
    if word(b, 0) != 1
        || b[16] != 0
        || word(b, 8) as usize != b.len() - 32
        || word(b, 12) != word(b, 8)
        || (l.second && word(b, 32) != 1)
        || word(b, p) != 0x500
        || word(b, 4) != crc(&b[32..])
        || word(b, p - 8) != fnv(&b[p - 12..p - 8])
        || word(b, p - 4) != fnv(&b[p..p + l.len])
    {
        return None;
    }
    let body = &b[p..p + l.len];
    let studs = if l.second {
        u64::from_le_bytes(body[l.studs..l.studs + 8].try_into().ok()?)
    } else {
        u64::from(word(body, l.studs))
    };
    let bricks = if l.second {
        u16::from(body[l.bricks])
    } else {
        u16::from_le_bytes(body[l.bricks..l.bricks + 2].try_into().ok()?)
    };
    let mut view = json!({"Collection":{"Studs":studs,"Gold bricks":bricks}});
    let mut keys = HashMap::from([("/Collection/Studs".into(), 0)]);
    if l.second {
        if u16::from_le_bytes([body[PROGRESS], body[PROGRESS + 1]]) > 699 {
            return None;
        }
        view["Characters"] = json!({});
        for (i, (id, _, name)) in characters().iter().enumerate() {
            let key = format!("{name} #{id}");
            let owned = body[CHAR + 0x74 + id] != 0;
            view["Characters"][&key] = json!(owned);
            if !owned {
                keys.insert(tree::child("/Characters", &key), i + 1);
            }
        }
    }
    Some(TreeDoc::new(
        view,
        keys,
        if l.second {
            "LEGO Harry Potter Collection save · 5–7"
        } else {
            "LEGO Harry Potter Collection save · 1–4"
        },
        Box::new(Slot(b.into(), l)),
    ))
}
#[test]
fn steam_slots() {
    for (size, l) in [(0x5f04c, FIRST), (0x546b0, SECOND)] {
        let mut b = vec![0; size];
        put(&mut b, 0, 1);
        put(&mut b, 8, size as u32 - 32);
        put(&mut b, 12, size as u32 - 32);
        if l.second {
            put(&mut b, 32, 1)
        }
        put(&mut b, l.start, 0x500);
        put(&mut b, l.start + l.studs, 450);
        b[size - 1] = 37;
        refresh(&mut b, l);
        let mut doc = decode(&b).unwrap();
        assert_eq!(doc.to_bytes().unwrap(), b);
        assert!(doc.set("/Collection/Studs", json!(1000000000)).is_err());
        doc.set("/Collection/Studs", json!(900)).unwrap();
        if l.second {
            doc.set("/Characters/Hagrid #115", json!(true)).unwrap();
        }
        let out = doc.to_bytes().unwrap();
        let again = decode(&out).unwrap();
        assert_eq!(again.view, doc.view);
        assert_eq!(out[size - 1], 37);
        if l.second {
            assert_eq!(out[l.start + PROGRESS], 1);
            assert_ne!(out[l.start + CHAR + 115 / 8] & (1 << 3), 0)
        }
        b[l.start + 12] ^= 1;
        assert!(decode(&b).is_none());
        assert!(decode(&out[..size - 1]).is_none())
    }
}
