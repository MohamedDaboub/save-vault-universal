use universal_save_editor::formats::{self, Content, Decoded, Options};

use base64::{
    engine::general_purpose::{URL_SAFE, URL_SAFE_NO_PAD},
    Engine as _,
};
use flate2::{
    read::{GzDecoder, ZlibDecoder},
    write::{GzEncoder, ZlibEncoder},
    Compression,
};
use serde_json::Value;
use std::{
    collections::HashMap,
    io::{Read, Write},
    sync::Arc,
};
use universal_save_editor::tree::{self, Backend, TreeDoc};

pub fn decode(bytes: &[u8], opts: &Options) -> Decoded {
    // A DAT1 section can contain another recognizable binary format.
    // Prefer the complete container over Universal's embedded-data heuristic.
    if let Some(t) = crate::hogwarts::decode(bytes).or_else(|| crate::dat1::decode(bytes)) {
        return Decoded {
            layers: vec![],
            content: Content::Tree(Box::new(t)),
            zip_entries: vec![],
            hint: None,
        };
    }
    let mut d = formats::decode_with(bytes, opts);
    let extra = match &d.content {
        Content::Binary(b) if matches!(d.layers.last(),Some(formats::Layer::RemedyCrc{head}) if head==&[6,0,0,0,6,0,0,0]) => {
            crate::northlight::decode(b)
        }
        Content::Binary(b) if matches!(d.layers.last(),Some(formats::Layer::Satisfactory{info}) if info.r2) => {
            crate::binary_fields::remnant(b)
        }
        Content::Binary(b) => crate::dat1::decode(b)
            .or_else(|| crate::binary_fields::godot(b))
            .or_else(|| wrapped_json(b))
            .or_else(|| crate::binary_fields::unreal(b)),
        Content::Text(t) => wrapped_json(t.as_bytes()),
        _ => None,
    };
    if let Some(t) = extra {
        d.content = Content::Tree(Box::new(t));
        d.hint = None
    }
    d
}

#[derive(Debug, Clone, Copy)]
enum Wrap {
    Godot(u32, usize),
    Hex(bool),
    Uri,
    Length32,
    Base64Url(bool),
    Utf16(bool),
    Zlib,
    Gzip,
}
const MAX: usize = 16 * 1024 * 1024;
fn word(data: &[u8], at: usize) -> Option<u32> {
    Some(u32::from_le_bytes(data.get(at..at + 4)?.try_into().ok()?))
}
fn expand(r: impl Read, limit: usize) -> Option<Vec<u8>> {
    let mut out = Vec::new();
    r.take(limit as u64 + 1).read_to_end(&mut out).ok()?;
    (out.len() <= limit).then_some(out)
}
fn unpack(b: &[u8]) -> Option<(Wrap, Vec<u8>)> {
    if b.len() > 5
        && b.len() <= MAX
        && word(b, 0) == Some((b.len() - 4) as u32)
        && matches!(b[4], b'{' | b'[')
    {
        return Some((Wrap::Length32, b[4..].to_vec()));
    }
    if b.len() > MAX {
        return None;
    }
    if b.starts_with(&[0xff, 0xfe]) || b.starts_with(&[0xfe, 0xff]) {
        if b.len() % 2 != 0 {
            return None;
        }
        let little = b[0] == 0xff;
        let words = b[2..].chunks_exact(2).map(|p| {
            if little {
                u16::from_le_bytes([p[0], p[1]])
            } else {
                u16::from_be_bytes([p[0], p[1]])
            }
        });
        let text = char::decode_utf16(words)
            .collect::<Result<String, _>>()
            .ok()?;
        return (text.len() <= MAX).then(|| (Wrap::Utf16(little), text.into_bytes()));
    }
    if b.starts_with(b"GCPF") && b.ends_with(b"GCPF") {
        let mode = word(b, 4)?;
        let block = word(b, 8)? as usize;
        let total = word(b, 12)? as usize;
        if !(1..=MAX).contains(&block) || total > MAX {
            return None;
        }
        let count = total / block + 1;
        let mut pos = 16 + count * 4;
        if count > 65536 || pos > b.len() - 4 {
            return None;
        }
        let mut out = Vec::with_capacity(total);
        for i in 0..count {
            let n = word(b, 16 + i * 4)? as usize;
            let data = b.get(pos..pos + n)?;
            pos += n;
            let expected = block.min(total - out.len());
            let part = match mode {
                1 => expand(ZlibDecoder::new(data), expected)?,
                2 => zstd::bulk::decompress(data, expected).ok()?,
                3 => expand(GzDecoder::new(data), expected)?,
                _ => return None,
            };
            if part.len() != expected {
                return None;
            }
            out.extend(part)
        }
        return (pos == b.len() - 4).then_some((Wrap::Godot(mode, block), out));
    }
    if b.starts_with(&[31, 139]) {
        return Some((Wrap::Gzip, expand(GzDecoder::new(b), MAX)?));
    }
    if b.first() == Some(&120) {
        return Some((Wrap::Zlib, expand(ZlibDecoder::new(b), MAX)?));
    }
    if b.len() >= 4 && b.len() % 2 == 0 && b.iter().all(u8::is_ascii_hexdigit) {
        let data = b
            .chunks_exact(2)
            .map(|p| u8::from_str_radix(std::str::from_utf8(p).ok()?, 16).ok())
            .collect::<Option<Vec<_>>>()?;
        return Some((Wrap::Hex(b.iter().any(u8::is_ascii_uppercase)), data));
    }
    if b.starts_with(b"%") {
        let mut out = vec![];
        let mut pos = 0;
        while pos < b.len() {
            if b[pos] == b'%' {
                out.push(
                    u8::from_str_radix(std::str::from_utf8(b.get(pos + 1..pos + 3)?).ok()?, 16)
                        .ok()?,
                );
                pos += 3;
            } else {
                out.push(b[pos]);
                pos += 1
            }
        }
        return Some((Wrap::Uri, out));
    }
    if b.len() >= 4
        && b.iter()
            .all(|c| c.is_ascii_alphanumeric() || b"-_=".contains(c))
    {
        let padded = b.ends_with(b"=");
        let decoded = if padded { URL_SAFE } else { URL_SAFE_NO_PAD }
            .decode(b)
            .ok()?;
        return Some((Wrap::Base64Url(padded), decoded));
    }
    None
}
fn compress(mode: u32, data: &[u8]) -> std::io::Result<Vec<u8>> {
    match mode {
        1 => {
            let mut w = ZlibEncoder::new(vec![], Compression::default());
            w.write_all(data)?;
            w.finish()
        }
        2 => zstd::bulk::compress(data, 3),
        3 => {
            let mut w = GzEncoder::new(vec![], Compression::default());
            w.write_all(data)?;
            w.finish()
        }
        _ => Err(std::io::ErrorKind::InvalidInput.into()),
    }
}
impl Wrap {
    fn pack(self, data: &[u8]) -> std::io::Result<Vec<u8>> {
        if data.len() > MAX {
            return Err(std::io::ErrorKind::InvalidInput.into());
        }
        Ok(match self {
            Self::Length32 => [&(data.len() as u32).to_le_bytes()[..], data].concat(),
            Self::Godot(mode, block) => {
                let count = data.len() / block + 1;
                let mut out = b"GCPF".to_vec();
                for x in [mode, block as u32, data.len() as u32] {
                    out.extend(x.to_le_bytes())
                }
                out.resize(16 + 4 * count, 0);
                for i in 0..count {
                    let bytes = compress(mode, &data[i * block..data.len().min((i + 1) * block)])?;
                    out[16 + i * 4..20 + i * 4]
                        .copy_from_slice(&(bytes.len() as u32).to_le_bytes());
                    out.extend(bytes)
                }
                out.extend(b"GCPF");
                out
            }
            Self::Base64Url(padded) => if padded { URL_SAFE } else { URL_SAFE_NO_PAD }
                .encode(data)
                .into_bytes(),
            Self::Utf16(little) => {
                let text =
                    std::str::from_utf8(data).map_err(|_| std::io::ErrorKind::InvalidData)?;
                std::iter::once(0xfeff)
                    .chain(text.encode_utf16())
                    .flat_map(|x| {
                        if little {
                            x.to_le_bytes()
                        } else {
                            x.to_be_bytes()
                        }
                    })
                    .collect()
            }
            Self::Hex(upper) => {
                let digits = if upper {
                    b"0123456789ABCDEF"
                } else {
                    b"0123456789abcdef"
                };
                data.iter()
                    .flat_map(|x| [digits[(x >> 4) as usize], digits[(x & 15) as usize]])
                    .collect()
            }
            Self::Uri => {
                let mut raw = vec![];
                for c in data {
                    if c.is_ascii_alphanumeric() || b"-_.~".contains(c) {
                        raw.push(*c)
                    } else {
                        write!(raw, "%{c:02X}")?
                    }
                }
                raw
            }
            Self::Gzip => compress(3, data)?,
            Self::Zlib => compress(1, data)?,
        })
    }
}
#[derive(Clone, Debug)]
struct JsonEnvelope(Arc<[u8]>, Vec<Wrap>);
impl Backend for JsonEnvelope {
    fn clone_box(&self) -> Box<dyn Backend> {
        Box::new(self.clone())
    }
    fn write(&self, view: &Value, changes: &[(usize, Value)]) -> Result<Vec<u8>, String> {
        if changes.is_empty() {
            return Ok(self.0.to_vec());
        }
        let mut data = serde_json::to_vec(view).map_err(|e| e.to_string())?;
        for layer in self.1.iter().rev() {
            data = layer.pack(&data).map_err(|e| e.to_string())?
        }
        Ok(data)
    }
}
fn leaves(v: &Value, p: &str, m: &mut HashMap<String, usize>) -> Option<()> {
    if m.len() >= 100000 || p.len() > 2048 {
        return None;
    }
    match v {
        Value::Array(a) => {
            for (i, v) in a.iter().enumerate() {
                leaves(v, &format!("{p}/{i}"), m)?
            }
        }
        Value::Object(o) => {
            for (k, v) in o {
                leaves(v, &tree::child(p, k), m)?
            }
        }
        Value::Null => (),
        _ => {
            m.insert(p.into(), m.len());
        }
    };
    Some(())
}
fn wrapped_json(b: &[u8]) -> Option<TreeDoc> {
    let (layer, mut data) = unpack(b)?;
    let mut layers = vec![layer];
    for _ in 0..5 {
        if let Ok(v @ (Value::Object(_) | Value::Array(_))) = serde_json::from_slice::<Value>(&data)
        {
            let mut m = HashMap::new();
            leaves(&v, "", &mut m)?;
            let mut names: Vec<_> = layers
                .iter()
                .map(|l| match l {
                    Wrap::Godot(1, _) => "Godot GCPF (Deflate)",
                    Wrap::Godot(2, _) => "Godot GCPF (Zstd)",
                    Wrap::Godot(_, _) => "Godot GCPF (gzip)",
                    Wrap::Length32 => "Length32",
                    Wrap::Base64Url(_) => "Base64 URL",
                    Wrap::Utf16(true) => "UTF-16 LE",
                    Wrap::Utf16(false) => "UTF-16 BE",
                    Wrap::Hex(_) => "Hex",
                    Wrap::Uri => "URL",
                    Wrap::Gzip => "gzip",
                    Wrap::Zlib => "zlib",
                })
                .collect();
            names.push("JSON");
            return Some(TreeDoc::new(
                v,
                m,
                names.join(" · "),
                Box::new(JsonEnvelope(b.into(), layers)),
            ));
        }
        let (next, bytes) = unpack(&data)?;
        data = bytes;
        layers.push(next)
    }
    None
}
#[test]
fn round_trip_envelopes() {
    use crate::document::{Change, Document};
    let temp = tempfile::tempdir().unwrap();
    let path = temp.path().join("slot.sav");
    for layers in [
        vec![Wrap::Godot(1, 8)],
        vec![Wrap::Godot(2, 13)],
        vec![Wrap::Godot(3, 5)],
        vec![Wrap::Uri],
        vec![Wrap::Hex(false)],
        vec![Wrap::Gzip, Wrap::Hex(true)],
    ] {
        let mut data = br#"{"coins":100}"#.to_vec();
        for l in layers {
            data = l.pack(&data).unwrap()
        }
        std::fs::write(&path, &data).unwrap();
        let doc = Document::open(path.clone()).unwrap();
        let (saved, _) = doc
            .verified(vec![Change {
                pointer: "/coins".into(),
                value: "77".into(),
            }])
            .unwrap();
        let mut plain = saved;
        while let Some((_, inner)) = unpack(&plain) {
            plain = inner
        }
        assert_eq!(
            serde_json::from_slice::<Value>(&plain).unwrap()["coins"],
            77
        );
    }
}
#[test]
fn invalid_headers() {
    for b in [
        b"GCPF".as_slice(),
        b"%7B%GG",
        &[0xff, 0xfe, 0x33],
        b"eyJ4Ijoxff__",
        b"1234",
        b"GCPF000000000000GCPF",
    ] {
        assert!(wrapped_json(b).is_none())
    }
}

#[test]
fn unity_length_json() {
    let mut b = br#"{"money":13}"#.to_vec();
    b.splice(0..0, (b.len() as u32).to_le_bytes());
    assert!(matches!(
        decode(&b, &Default::default()).content,
        Content::Tree(_)
    ));
    let mut t = wrapped_json(&b).unwrap();
    t.set("/money", serde_json::json!(500)).unwrap();
    let out = t.to_bytes().unwrap();
    assert_eq!(wrapped_json(&out).unwrap().view, t.view);
    assert!(wrapped_json(&b[..b.len() - 1]).is_none());
}

#[test]
fn nested_web_and_utf16_saves() {
    for little in [true, false] {
        for padding in [true, false] {
            let raw = Wrap::Base64Url(padding)
                .pack(
                    &Wrap::Utf16(little)
                        .pack(r#"{"name":"Zoë 🎮","coins":70}"#.as_bytes())
                        .unwrap(),
                )
                .unwrap();
            let mut t = wrapped_json(&raw).unwrap();
            assert_eq!(t.to_bytes().unwrap(), raw);
            t.set("/coins", serde_json::json!(42)).unwrap();
            let output = t.to_bytes().unwrap();
            let again = wrapped_json(&output).unwrap();
            assert_eq!(again.view, t.view);
            assert_eq!(again.view["name"], "Zoë 🎮");
            assert_eq!(again.view["coins"], 42);
        }
    }
}
