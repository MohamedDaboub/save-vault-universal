use flate2::Crc;
use std::path::{Path, PathBuf};
use universal_save_editor::games::{wildcard, Base, GAMES};
fn crc32(data: &[u8]) -> u32 {
    let mut c = Crc::new();
    c.update(data);
    c.sum()
}
pub fn is_northlight(bytes: &[u8]) -> bool {
    if bytes.len() < 20 {
        return false;
    }
    let v1 = u32::from_le_bytes([bytes[0], bytes[1], bytes[2], bytes[3]]);
    let v2 = u32::from_le_bytes([bytes[4], bytes[5], bytes[6], bytes[7]]);
    if v1 != 6 || v2 != 6 {
        return false;
    }
    let stored_crc = u32::from_le_bytes([bytes[8], bytes[9], bytes[10], bytes[11]]);
    let nlen = u32::from_le_bytes([bytes[12], bytes[13], bytes[14], bytes[15]]) as usize;
    if !(2..=64).contains(&nlen) || 16 + nlen > bytes.len() {
        return false;
    }
    let name_ok = bytes[16..16 + nlen]
        .iter()
        .all(|&b| b.is_ascii_alphanumeric() || b == b'_' || b == b'-');
    name_ok && crc32(&bytes[12..]) == stored_crc
}
pub fn is_gtasa_de(bytes: &[u8]) -> bool {
    bytes.len() >= 128
        && bytes[0..4] == [0x00, 0xFF, 0x00, 0xFF]
        && bytes
            .windows(17)
            .take(128)
            .any(|w| w == b"SIMPLE_VARIABLES\0")
}
pub fn is_nbt(bytes: &[u8]) -> bool {
    if bytes.len() < 4 || bytes[0] != 0x0A {
        return false;
    }
    let name_len = u16::from_be_bytes([bytes[1], bytes[2]]) as usize;
    if 3 + name_len >= bytes.len() || name_len > 256 {
        return false;
    }
    if std::str::from_utf8(&bytes[3..3 + name_len]).is_err() {
        return false;
    }
    let next_tag = bytes[3 + name_len];
    next_tag <= 12
}
const SHARED_ENTRY_NAMES: &[&str] = &[
    "RPG Maker XP games",
    "Koei Tecmo games (Nioh, Wo Long, Stranger of Paradise)",
    "Flash and AIR games (.sol saves)",
    "OpenFL and HaxeFlixel games (Haxe saves)",
    "Xbox app / PC Game Pass saves (any game)",
    "Ren'Py visual novels",
    "RPG Maker MV / MZ games",
    "Assassin's Creed (Ubisoft Connect games)",
    "Far Cry (Ubisoft Connect games)",
    "Unity games (PlayerPrefs)",
    "PlayStation memory cards (emulators)",
    "PlayStation 2 memory cards (PCSX2)",
];

fn env_path(k: &str) -> Option<PathBuf> {
    std::env::var_os(k)
        .filter(|v| !v.is_empty())
        .map(PathBuf::from)
}

fn push_new(v: &mut Vec<PathBuf>, p: PathBuf) {
    if !v.contains(&p) {
        v.push(p);
    }
}

pub fn documents_all() -> Vec<PathBuf> {
    let mut v = Vec::new();
    if let Some(d) = dirs::document_dir() {
        push_new(&mut v, d);
    }
    if let Some(h) = dirs::home_dir() {
        push_new(&mut v, h.join("Documents"));
    }
    for var in ["OneDrive", "OneDriveConsumer", "OneDriveCommercial"] {
        if let Some(o) = env_path(var) {
            push_new(&mut v, o.join("Documents"));
        }
    }
    if let Some(p) = env_path("PUBLIC") {
        push_new(&mut v, p.join("Documents"));
    }
    v.retain(|p| fs_is_real_dir(p));
    v
}

fn saved_games_all() -> Vec<PathBuf> {
    let mut v = Vec::new();
    if let Some(h) = dirs::home_dir() {
        push_new(&mut v, h.join("Saved Games"));
    }
    for var in ["OneDrive", "OneDriveConsumer", "OneDriveCommercial"] {
        if let Some(o) = env_path(var) {
            push_new(&mut v, o.join("Saved Games"));
        }
    }
    v.retain(|p| fs_is_real_dir(p));
    v
}

fn fs_is_real_dir(p: &Path) -> bool {
    std::fs::symlink_metadata(p)
        .map(|m| !m.file_type().is_symlink() && m.is_dir())
        .unwrap_or(false)
}

fn steam_libraries_from(userdata_dirs: &[PathBuf]) -> Vec<PathBuf> {
    let mut out = Vec::new();
    for ud in userdata_dirs {
        if let Some(steam) = ud.parent().map(Path::to_path_buf) {
            if fs_is_real_dir(&steam) && !out.contains(&steam) {
                out.push(steam.clone());
            }
            for vdf in [
                steam.join("steamapps").join("libraryfolders.vdf"),
                steam.join("config").join("libraryfolders.vdf"),
            ] {
                if let Ok(text) = std::fs::read_to_string(vdf) {
                    for line in text.lines() {
                        let t = line.trim();
                        if let Some(rest) = t.strip_prefix("\"path\"") {
                            let p = rest.trim().trim_matches('"').replace("\\\\", "\\");
                            let pb = PathBuf::from(p);
                            if fs_is_real_dir(&pb) && !out.contains(&pb) {
                                out.push(pb);
                            }
                        }
                    }
                }
            }
        }
    }
    out
}

fn bases_for(base: Base, steam_libs: &[PathBuf], steam_userdata: &[PathBuf]) -> Vec<PathBuf> {
    match base {
        Base::AppData => dirs::config_dir()
            .filter(|p| fs_is_real_dir(p))
            .into_iter()
            .collect(),
        Base::LocalAppData => dirs::data_local_dir()
            .filter(|p| fs_is_real_dir(p))
            .into_iter()
            .collect(),
        Base::LocalLow => {
            let mut v = Vec::new();
            if let Some(l) = dirs::data_local_dir() {
                if let Some(a) = l.parent() {
                    let ll = a.join("LocalLow");
                    if fs_is_real_dir(&ll) {
                        push_new(&mut v, ll);
                    }
                }
            }
            if let Some(h) = dirs::home_dir() {
                let ll = h.join("AppData").join("LocalLow");
                if fs_is_real_dir(&ll) {
                    push_new(&mut v, ll);
                }
            }
            v
        }
        Base::Documents => documents_all(),
        Base::PublicDocuments => env_path("PUBLIC")
            .map(|p| p.join("Documents"))
            .filter(|p| fs_is_real_dir(p))
            .into_iter()
            .collect(),
        Base::SavedGames => saved_games_all(),
        Base::UserProfile => dirs::home_dir()
            .filter(|p| fs_is_real_dir(p))
            .into_iter()
            .collect(),
        Base::SteamUser(app) => {
            let mut v = Vec::new();
            for u in steam_userdata {
                let Ok(rd) = std::fs::read_dir(&u) else {
                    continue;
                };
                for e in rd.flatten() {
                    let Ok(ft) = e.file_type() else { continue };
                    if ft.is_symlink() || !ft.is_dir() {
                        continue;
                    }
                    let cand = e.path().join(app);
                    if fs_is_real_dir(&cand) {
                        push_new(&mut v, cand);
                    }
                }
            }
            v
        }
        Base::SteamGame(dir) => {
            let mut v = Vec::new();
            for lib in steam_libs {
                let cand = lib.join("steamapps").join("common").join(dir);
                if fs_is_real_dir(&cand) {
                    push_new(&mut v, cand);
                }
            }
            v
        }
        Base::ProgramFilesX86 => env_path("ProgramFiles(x86)")
            .filter(|p| fs_is_real_dir(p))
            .into_iter()
            .collect(),
        Base::ProgramData => env_path("ProgramData")
            .filter(|p| fs_is_real_dir(p))
            .into_iter()
            .collect(),
        Base::UnityPrefs | Base::GamePass(_) => Vec::new(),
    }
}

fn expand_safe(root: &Path, rel: &str) -> Vec<PathBuf> {
    let mut cur = vec![root.to_path_buf()];
    for part in rel.split(['\\', '/']).filter(|p| !p.is_empty()) {
        let mut next = Vec::new();
        for dir in cur {
            if part.contains('*') {
                let Ok(rd) = std::fs::read_dir(&dir) else {
                    continue;
                };
                for e in rd.flatten() {
                    let Ok(ft) = e.file_type() else { continue };
                    if !ft.is_symlink()
                        && ft.is_dir()
                        && wildcard(part, &e.file_name().to_string_lossy())
                    {
                        next.push(e.path());
                    }
                }
            } else {
                let p = dir.join(part);
                if fs_is_real_dir(&p) {
                    next.push(p);
                }
            }
        }
        cur = next;
        if cur.is_empty() {
            break;
        }
    }
    cur
}

fn dir_has_matching_save(dir: &Path, depth: usize, patterns: &[&str]) -> bool {
    let Ok(rd) = std::fs::read_dir(dir) else {
        return false;
    };
    for e in rd.flatten() {
        let Ok(ft) = e.file_type() else { continue };
        if ft.is_symlink() {
            continue;
        }
        let p = e.path();
        if ft.is_dir() {
            if depth > 0 && dir_has_matching_save(&p, depth - 1, patterns) {
                return true;
            }
        } else if ft.is_file() {
            let name = e.file_name().to_string_lossy().to_string();
            let lower = name.to_lowercase();
            let backup = [".bak", ".old", ".tmp", ".saving", "_old", ".vdf"]
                .iter()
                .any(|x| lower.ends_with(x))
                || lower.contains(".v.")
                || lower.contains("_temp");
            if !backup && patterns.iter().any(|pat| wildcard(pat, &name)) {
                return true;
            }
        }
    }
    false
}

// These three catalog entries otherwise share a wildcard for every Ubisoft account and game.
pub fn ubi_title(dir: &Path) -> Option<&'static str> {
    static IDS: std::sync::OnceLock<std::collections::HashMap<String, String>> =
        std::sync::OnceLock::new();
    if !dir
        .parent()?
        .parent()?
        .file_name()?
        .to_str()?
        .eq_ignore_ascii_case("savegames")
    {
        return None;
    }
    IDS.get_or_init(|| serde_json::from_str(include_str!("../../src/lib/ubisoft.json")).unwrap())
        .get(dir.file_name()?.to_str()?)
        .map(String::as_str)
}
pub fn ubi_family(name: &str) -> Option<&'static str> {
    match name {
        "Avatar: Frontiers of Pandora" => Some("Avatar:"),
        "Assassin's Creed (Ubisoft Connect games)" => Some("Assassin's Creed"),
        "Far Cry (Ubisoft Connect games)" => Some("Far Cry"),
        _ => None,
    }
}
#[test]
fn ubisoft_folders() {
    for (id, title) in [
        ("4740", "Avatar:"),
        ("5266", "Far Cry"),
        ("7013", "Assassin's Creed"),
    ] {
        assert!(ubi_title(&PathBuf::from("savegames/user").join(id))
            .unwrap()
            .starts_with(title));
        assert!(ubi_title(&PathBuf::from("data/user").join(id)).is_none());
    }
}
/// Dossier détecté via le catalogue `universal-save-editor`.
#[derive(Clone, Debug)]
pub struct CatalogMatch {
    pub name: &'static str,
    pub path: PathBuf,
    pub steam_app_id: Option<u32>,
}

fn is_shared_emulator_path(p: &Path) -> bool {
    let lower = p.to_string_lossy().to_ascii_lowercase().replace('\\', "/");
    [
        "/pcsx2/memcards",
        "/duckstation/memcards",
        "/dolphin emulator/gc",
        "/dolphin emulator/wii",
        "/retroarch/saves",
        "/ppsspp/psp/savedata",
        "/ryujinx/bis/user/save",
        "/yuzu/nand/user/save",
        "/project64",
        "/snes9x",
        "/visualboyadvance-m",
        "/mgba",
    ]
    .iter()
    .any(|s| lower.ends_with(s) || lower.contains(&format!("{s}/")))
}

/// Découvre sur le disque les dossiers de sauvegarde des jeux du catalogue `GAMES`
/// (hors dossiers partagés d'émulateurs et conteneurs multi-jeux gérés ailleurs).
pub fn discover_catalog_saves() -> Vec<CatalogMatch> {
    // Résout les dossiers userdata Steam une seule fois pour tout le catalogue.
    let steam_ud = universal_save_editor::platform::steam_userdata_dirs();
    let libs = steam_libraries_from(&steam_ud);
    let mut out = Vec::new();
    for g in GAMES {
        if SHARED_ENTRY_NAMES.contains(&g.name) && ubi_family(g.name).is_none() {
            continue;
        }
        for (base, rel) in g.places {
            if matches!(base, Base::GamePass(_) | Base::UnityPrefs) {
                continue;
            }
            let steam_app_id = match base {
                Base::SteamUser(id) => id.parse::<u32>().ok(),
                _ => None,
            };
            for root in bases_for(*base, &libs, &steam_ud) {
                for dir in expand_safe(&root, rel) {
                    if is_shared_emulator_path(&dir) {
                        continue;
                    }
                    let title = if let Some(family) = ubi_family(g.name) {
                        let Some(name) = ubi_title(&dir).filter(|n| n.starts_with(family)) else {
                            continue;
                        };
                        name
                    } else {
                        g.name
                    };
                    if dir_has_matching_save(&dir, g.depth.saturating_sub(1), g.patterns) {
                        out.push(CatalogMatch {
                            name: title,
                            path: dir,
                            steam_app_id,
                        });
                        break;
                    }
                }
            }
        }
    }
    out
}

/// Extensions de fichiers éditables reconnues à travers tous les motifs des jeux.
pub fn catalog_file_matches(file_name: &str) -> bool {
    let lower = file_name.to_ascii_lowercase();
    if lower.len() == 8
        && (lower.starts_with("hp1slot") || lower.starts_with("hp2slot"))
        && matches!(lower.as_bytes()[7], b'0'..=b'3')
    {
        return true;
    }
    if lower.ends_with(".bak")
        || lower.ends_with(".tmp")
        || lower.ends_with(".old")
        || lower.ends_with(".vdf")
    {
        return false;
    }
    GAMES.iter().any(|g| {
        g.patterns
            .iter()
            .any(|pat| *pat != "*" && wildcard(pat, &lower))
    })
}
