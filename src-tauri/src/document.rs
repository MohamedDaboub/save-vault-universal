use serde::Deserialize;
use serde_json::{json, Value};
use std::{
    fs,
    path::{Path, PathBuf},
};
use universal_save_editor::{
    backups,
    formats::{self, Content, Decoded, Options},
    game_match, game_ui, tree,
};

type Result<T> = std::result::Result<T, String>;
const MAX_FIELDS: usize = 250_000;
pub struct Document {
    pub path: PathBuf,
    original: Vec<u8>,
    pub(crate) options: Options,
    pub data: Decoded,
    pub panel: Option<crate::panel::Panel>,
    pointers: Vec<String>,
    clipped: bool,
}

#[derive(Deserialize)]
pub struct Change {
    pub pointer: String,
    pub value: String,
}

pub(crate) fn root(content: &Content) -> Option<&Value> {
    match content {
        Content::Json { value, .. } => Some(value),
        Content::Tree(t) => Some(&t.view),
        _ => None,
    }
}

pub(crate) fn display(value: &Value) -> String {
    value
        .as_str()
        .map(str::to_owned)
        .unwrap_or_else(|| value.to_string())
}

pub(crate) fn kind(value: &Value) -> &'static str {
    match value {
        Value::Bool(_) => "bool",
        Value::Number(_) => "number",
        Value::String(_) => "text",
        _ => "null",
    }
}

fn index(node: &Value, path: &str, pointers: &mut Vec<String>, depth: usize) -> bool {
    if depth > 128 || pointers.len() >= MAX_FIELDS {
        return false;
    }
    match node {
        Value::Object(map) => map
            .iter()
            .all(|(k, v)| index(v, &tree::child(path, k), pointers, depth + 1)),
        Value::Array(items) => items
            .iter()
            .enumerate()
            .all(|(i, v)| index(v, &format!("{path}/{i}"), pointers, depth + 1)),
        _ => {
            pointers.push(path.to_string());
            true
        }
    }
}

fn parse(old: &Value, input: &str) -> Result<Value> {
    let v = match old {
        Value::String(_) => Value::String(input.to_owned()),
        Value::Bool(_) | Value::Number(_) => {
            serde_json::from_str(input).map_err(|_| "Valeur incorrecte")?
        }
        _ => return Err("Champ en lecture seule".into()),
    };
    if kind(&v) != kind(old) || ((old.is_i64() || old.is_u64()) && !(v.is_i64() || v.is_u64())) {
        return Err("Respectez le type et la précision d’origine".into());
    }
    Ok(v)
}

pub(crate) fn read(path: &Path) -> Result<Vec<u8>> {
    let meta = fs::symlink_metadata(path).map_err(|e| e.to_string())?;
    if !meta.is_file() || meta.len() > 512 * 1024 * 1024 {
        return Err("Choisissez un fichier ordinaire de 512 Mio maximum.".into());
    }
    fs::read(path).map_err(|e| e.to_string())
}

impl Document {
    pub fn open(path: PathBuf) -> Result<Self> {
        let original = read(&path)?;
        let options = Options::for_path(&path);
        let data = crate::codecs::decode(&original, &options);
        Ok(Self::new(path, original, data, options))
    }
    // Only pass a user-supplied password to Universal. Never include it in summaries or preferences.
    pub fn unlock(&mut self, password: String) -> Result<()> {
        self.unchanged()?;
        if password.is_empty() || password.len() > 1024 {
            return Err("Invalid input".into());
        }
        let mut options = self.options.pinned(&self.data.layers);
        options.password = Some(password);
        let data = crate::codecs::decode(&self.original, &options);
        if data.layers.is_empty() || formats::same_layers(&self.data.layers, &data.layers) {
            return Err("Format non reconnu ou identifiant incorrect / Unrecognized format or incorrect credential".into());
        }
        *self = Self::new(
            self.path.clone(),
            std::mem::take(&mut self.original),
            data,
            options,
        );
        Ok(())
    }
    pub fn change_entry(&mut self, entry: String) -> Result<()> {
        self.unchanged()?;
        let mut opts = self.options.clone();
        opts.zip_entry = Some(entry);
        let data = crate::codecs::decode(&self.original, &opts);
        *self = Self::new(
            self.path.clone(),
            std::mem::take(&mut self.original),
            data,
            opts,
        );
        Ok(())
    }
    pub(crate) fn new(path: PathBuf, original: Vec<u8>, data: Decoded, options: Options) -> Self {
        let mut pointers = vec![];
        let clipped = root(&data.content).is_some_and(|v| !index(v, "", &mut pointers, 0));
        Self {
            path,
            original,
            options,
            data,
            panel: None,
            pointers,
            clipped,
        }
    }
    pub fn detect_import(path: &Path) -> Option<String> {
        let bytes = read(path).ok()?;
        let data = crate::codecs::decode(&bytes, &Options::for_path(path));
        let content = &data.content;
        let kind = content.kind();
        let screen = root(content).and_then(|v| game_ui::detect(&kind, v));
        let title = match screen {
            Some(game_ui::Game::Palworld | game_ui::Game::PalworldWorld) => Some("Palworld"),
            Some(game_ui::Game::RenPy) => None,
            other => other.and_then(|g| g.name()),
        };
        title
            .or_else(|| path.parent().and_then(crate::discovery::ubi_title))
            .or_else(|| {
                game_match::by_path(path)
                    .filter(|g| crate::discovery::ubi_family(g.name).is_none())
                    .map(|g| g.name)
            })
            .or_else(|| {
                universal_save_editor::games::GAMES
                    .iter()
                    .filter(|g| {
                        g.name.len() >= 5
                            && kind
                                .strip_prefix(g.name)
                                .is_some_and(|tail| tail.is_empty() || tail.starts_with(" save"))
                    })
                    .max_by_key(|g| g.name.len())
                    .map(|g| g.name)
            })
            .map(str::to_owned)
    }
    pub fn summary(&self) -> Value {
        let content = &self.data.content;
        let screen = root(content).and_then(|v| game_ui::detect(&content.kind(), v));
        let spider = if content.kind() == "Insomniac · DAT1" {
            root(content)
                .filter(|v| v.pointer("/Progression/SkillPoints").is_some() && v.pointer("/PlayerSave/PlayerLevel").is_some())
                .map(|v| {
                    let fields=self.pointers.iter()
                        .filter(|p|matches!(p.as_str(),"/PlayerSave/PlayerLevel"|"/Progression/SkillPoints"|"/Progression/Experience")||p.starts_with("/InventoryStacks/")||p.starts_with("/SkillFlags/"))
                        .filter_map(|p|v.pointer(p).map(|x|json!({"pointer":p,"kind":kind(x),"value":display(x),"locked":false})))
                        .collect::<Vec<_>>();
                    json!({"fields":fields,"completion":v.pointer("/PlayerSave/GamePercent")})
                })
        } else {
            None
        };
        let game = if content
            .kind()
            .starts_with("LEGO Harry Potter Collection save")
        {
            Some("LEGO Harry Potter Collection")
        } else if content.kind() == "Remnant 2 · FName" {
            Some("Remnant 2")
        } else if spider.is_some() {
            Some("Marvel's Spider-Man Remastered")
        } else {
            screen
                .and_then(|s| s.name())
                .or_else(|| self.path.parent().and_then(crate::discovery::ubi_title))
                .or_else(|| {
                    game_match::by_path(&self.path)
                        .filter(|g| crate::discovery::ubi_family(g.name).is_none())
                        .map(|g| g.name)
                })
        };
        let note = match content {
            Content::Tree(t) => t.note.as_ref(),
            _ => None,
        };
        let versions: Vec<_> = backups::list(&self.path)
            .iter()
            .map(|b| {
                json!({
                    "key":b.path,"when":b.when,"size":b.size,"name":b.name
                })
            })
            .collect();
        // Les sections viennent des clés du jeu. Un tableau racine ne doit pas créer
        // un onglet par indice, ni une liste sans fin dans le WebView.
        let mut sections = std::collections::BTreeMap::new();
        if root(content).is_some_and(Value::is_object) {
            for pointer in &self.pointers {
                if let Some((group, _)) =
                    pointer.strip_prefix('/').unwrap_or(pointer).split_once('/')
                {
                    *sections.entry(group).or_insert(0usize) += 1;
                    if sections.len() > 100 {
                        sections.clear();
                        break;
                    }
                }
            }
        }
        use sha2::{Digest, Sha256};
        json!({"fingerprint":format!("{:x}",Sha256::digest(&self.original)),"file":self.path.file_name().unwrap_or_default().to_string_lossy(),"path":self.path,
            "artwork":crate::probes::artwork(self),"okami":crate::okami::slots(self),"layout":content.kind(),"card":crate::probes::card(&self.data.layers),"sections":sections,"screen":screen.is_some(),"type":match content {Content::Binary(_)=>"binary",Content::Text(_)=>"text",Content::Json{..}=>"json",_=>"tree"},"entries":self.data.zip_entries, "layers":self.data.layers.iter().map(formats::Layer::name).collect::<Vec<_>>(),
            "unlocked":self.options.password.is_some(),"spider":spider,"game":game,"format":formats::describe(&self.data.layers,content),
            "size":self.original.len(),"count":self.pointers.len(),"clipped":self.clipped,
            "note":note.or(self.data.hint.as_ref()),"versions":versions})
    }
    #[cfg(test)]
    pub fn fields(&self, search: &str, filter: &str, page: usize) -> Value {
        self.section_fields(search, filter, page, "")
    }
    pub fn section_fields(&self, search: &str, filter: &str, page: usize, section: &str) -> Value {
        let mut count = 0usize;
        let mut rows = vec![];
        let q = search.to_lowercase();
        if let Some(value) = root(&self.data.content) {
            for ptr in &self.pointers {
                if !ptr.starts_with(section) {
                    continue;
                }
                let Some(v) = value.pointer(ptr) else {
                    continue;
                };
                let t = match &self.data.content {
                    Content::Tree(t) => Some(t),
                    _ => None,
                };
                let locked = v.is_null()
                    || t.is_some_and(|t| !t.editable.contains_key(ptr))
                    || v.as_str().is_some_and(|s| s.len() > 65536);
                if let Some(names) = filter.strip_prefix("resource|") {
                    if !(v.is_boolean() || v.is_number()) {
                        continue;
                    }
                    let last = ptr
                        .rsplit('/')
                        .next()
                        .unwrap_or("")
                        .split(" @ ")
                        .next()
                        .unwrap_or("");
                    let label = last
                        .chars()
                        .filter(char::is_ascii_alphanumeric)
                        .collect::<String>()
                        .to_ascii_lowercase();
                    if !names.split('|').any(|name| name == label) {
                        continue;
                    }
                } else if let Some(group) = filter.strip_prefix("quick-") {
                    let words: &[&str] = match group {
                        "money" => &[
                            "money", "gold", "currency", "coins", "cash", "credits", "argent",
                            "wallet", "geo", "souls", "runes", "/or",
                        ],
                        "stats" => &[
                            "health",
                            "/hp",
                            "mana",
                            "stamina",
                            "strength",
                            "vitality",
                            "santé",
                            "force",
                            "endurance",
                            "maxmp",
                        ],
                        "inventory" => &[
                            "invent",
                            "items",
                            "stack",
                            "quantit",
                            "backpack",
                            "equipment",
                            "weapon",
                            "ammo",
                            "token",
                            "potion",
                            "bag/",
                        ],
                        "skills" => &[
                            "skill",
                            "talent",
                            "perk",
                            "abilit",
                            "competence",
                            "compétence",
                            "unlocked",
                        ],
                        "progress" => &[
                            "level",
                            "experience",
                            "/xp",
                            "/exp",
                            "niveau",
                            "chapter",
                            "chapitre",
                            "quest",
                            "quête",
                            "progress",
                            "rank",
                            "mission",
                        ],
                        "level" => &[
                            "level",
                            "experience",
                            "/xp",
                            "/exp",
                            "skill",
                            "points",
                            "niveau",
                            "talent",
                        ],
                        _ => &[],
                    };
                    let key = ptr.to_lowercase();
                    if locked
                        || !(v.is_number()
                            || (v.is_boolean()
                                && matches!(group, "inventory" | "skills" | "progress")))
                        || !words.iter().any(|w| key.contains(w))
                    {
                        continue;
                    }
                } else if filter == "editable" && locked
                    || !matches!(filter, "all" | "editable") && kind(v) != filter
                {
                    continue;
                }
                if !q.is_empty()
                    && !ptr.to_lowercase().contains(&q)
                    && !display(v).to_lowercase().contains(&q)
                {
                    continue;
                }
                count += 1;
                if (count - 1) / 60 != page {
                    continue;
                }
                let range = if ptr == "/Collection/Studs"
                    && matches!(&self.data.content,Content::Tree(t) if t.kind_name.starts_with("LEGO Harry Potter Collection save"))
                {
                    Some(["0".into(), "999999999".into()])
                } else if ptr == "/PlayerSave/PlayerLevel"
                    && self.data.content.kind() == "Insomniac · DAT1"
                    && root(&self.data.content)
                        .and_then(|r| r.pointer("/Progression/SkillPoints"))
                        .is_some()
                {
                    Some(["1".into(), "50".into()])
                } else {
                    t.and_then(|t| t.range(ptr))
                        .map(|(a, b)| [display(&a), display(&b)])
                };
                let choices = t.and_then(|t| t.choices(ptr));
                let options = choices.as_deref().filter(|v| v.len() <= 500);
                let text = match v.as_str() {
                    Some(s) if s.len() > 65536 => s.chars().take(100).collect::<String>() + "…",
                    _ => display(v),
                };
                rows.push(
                    json!({"pointer":ptr,"value":text,"kind":kind(v),"locked":locked,
                    "range":range,"choices":options}),
                );
            }
        }
        json!({"rows":rows,"total":count})
    }

    pub(crate) fn unchanged(&self) -> Result<()> {
        if read(&self.path)? != self.original {
            return Err("Le fichier a changé sur le disque. Rouvrez-le avant de continuer.".into());
        }
        Ok(())
    }
    pub fn backup(&self, name: &str) -> Result<()> {
        self.unchanged()?;
        backups::take_named(&self.path, name).map(|_| ())
    }

    pub fn save(&mut self, changes: Vec<Change>) -> Result<()> {
        if changes.is_empty() {
            return Err("Aucun changement".into());
        }
        self.unchanged()?;
        let (bytes, check) = self.verified(changes)?;
        self.replace(bytes, check, None)
    }
    pub fn preview(&self, changes: Vec<Change>) -> Result<Content> {
        // Une erreur de validation ne doit jamais laisser une édition partielle en mémoire.
        let mut edited = self.data.content.clone();
        let count = changes.len();
        for change in changes {
            if change.pointer == "@raw" && count == 1 {
                match &mut edited {
                    Content::Text(t) => *t = change.value,
                    Content::Json { value, .. } => {
                        **value = serde_json::from_str(&change.value).map_err(|e| e.to_string())?
                    }
                    _ => return Err("Format structuré protégé".into()),
                }
                continue;
            }
            if let Some(offset) = change.pointer.strip_prefix("@byte/") {
                let Content::Binary(bytes) = &mut edited else {
                    return Err("Format structuré protégé".into());
                };
                let index = offset.parse::<usize>().map_err(|e| e.to_string())?;
                if change.value.len() != 2 || !change.value.bytes().all(|v| v.is_ascii_hexdigit()) {
                    return Err("Deux chiffres hexadécimaux requis".into());
                }
                *bytes.get_mut(index).ok_or("Position invalide")? =
                    u8::from_str_radix(&change.value, 16).map_err(|e| e.to_string())?;
                continue;
            }
            let ptr = &change.pointer;
            let old = root(&edited)
                .and_then(|v| v.pointer(ptr))
                .ok_or("Champ inconnu")?;
            let v = parse(old, &change.value).map_err(|e| format!("{ptr} · {e}"))?;
            match &mut edited {
                Content::Tree(t) if t.editable.contains_key(ptr) => {
                    t.set(ptr, v)
                        .map_err(|e| format!("{ptr} · {e}"))?
                        .ok_or("Champ absent")?;
                }
                Content::Json { value, .. } => *value.pointer_mut(ptr).ok_or("Champ absent")? = v,
                _ => return Err("Ce champ est protégé".into()),
            }
        }
        Ok(edited)
    }
    pub fn verified(&self, changes: Vec<Change>) -> Result<(Vec<u8>, Decoded)> {
        let edited = self.preview(changes)?;
        let opts = self.options.pinned(&self.data.layers);
        let bytes = formats::encode(&self.data.layers, &edited)?;
        let check = crate::codecs::decode(&bytes, &opts);
        if !formats::same_layers(&self.data.layers, &check.layers)
            || !formats::verified(&check.content, &edited)
        {
            return Err("Le moteur n’a pas pu vérifier le résultat. Original conservé.".into());
        }
        Ok((bytes, check))
    }
    pub fn restore(&mut self, key: &str) -> Result<()> {
        let version = backups::list(&self.path)
            .into_iter()
            .find(|b| b.path == Path::new(key))
            .ok_or("Copie introuvable")?;
        let bytes = read(&version.path)?;
        let data = crate::codecs::decode(&bytes, &self.options);
        self.replace(bytes, data, Some(&version.path))
    }
    fn replace(&mut self, bytes: Vec<u8>, data: Decoded, keep: Option<&Path>) -> Result<()> {
        self.unchanged()?;
        let path = &self.path;
        let companions = formats::companion_files(path, &bytes);
        let before = if companions.is_empty() {
            None
        } else {
            Some(backups::Kept::read(path).map_err(|e| e.to_string())?)
        };
        match keep {
            Some(b) => backups::take_keeping(path, b)?,
            None => backups::take(path)?,
        };
        self.unchanged()?;
        backups::write_verified(path, &bytes, true)?;
        if let Some(b) = before {
            backups::write_companions(&b, companions, true).map_err(|e| {
                format!(
                    "Échec sur {} · {}. Restaurations incomplètes · {:?}",
                    e.file.display(),
                    e.error,
                    e.stuck
                )
            })?;
        }
        *self = Self::new(path.clone(), bytes, data, self.options.clone());
        Ok(())
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    fn change(p: &str, v: &str) -> Change {
        Change {
            pointer: p.into(),
            value: v.into(),
        }
    }
    #[test]
    fn battlefield_profile_roundtrip() {
        // Minimal offline profile. No player data or game assets.
        let mut bytes = vec![];
        for word in [8u32, u32::MAX, 13, 0, 0, 0, 0, 0, 3] {
            bytes.extend(word.to_le_bytes());
        }
        for (key, value) in [
            ("sp01h_00", "1.000000"),
            ("kills", "42.000000"),
            ("deaths", "7.000000"),
        ] {
            bytes.extend(3u32.to_le_bytes());
            for text in [key, value] {
                bytes.extend((text.len() as u32 + 1).to_le_bytes());
                bytes.extend(text.as_bytes());
                bytes.push(0);
            }
        }
        let length = bytes.len() as u32 - 16;
        bytes[12..16].copy_from_slice(&length.to_le_bytes());
        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join("GameSettings.bin");
        fs::write(&file, &bytes).unwrap();
        let doc = Document::open(file.clone()).unwrap();
        assert_eq!(doc.summary()["screen"], true);
        let (_, decoded) = doc
            .verified(vec![change("/Statistics/Kills", "132")])
            .unwrap();
        let stats = &root(&decoded.content).unwrap()["Statistics"];
        assert_eq!(stats["Kills"], 132);
        assert_eq!(stats["Deaths"], 7);
        assert_eq!(fs::read(file).unwrap(), bytes);
    }
    #[test]
    fn encrypted_roundtrip() {
        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join("slot.es3");
        let password = "local-fixture-023";
        let layer = formats::Layer::Es3 {
            password: password.into(),
            iv: vec![4; 16],
        };
        let raw =
            formats::encode(&[layer], &Content::Text(r#"{"coins":17,"level":3}"#.into())).unwrap();
        fs::write(&file, &raw).unwrap();
        let mut d = Document::open(file.clone()).unwrap();
        assert!(d.unlock("wrong".into()).is_err());
        assert_eq!(fs::read(&file).unwrap(), raw);
        d.unlock(password.into()).unwrap();
        assert!(!d.summary().to_string().contains(password));
        let (bytes, check) = d.verified(vec![change("/coins", "45")]).unwrap();
        assert_ne!(raw, bytes);
        assert_eq!(root(&check.content).unwrap()["coins"], 45);
        assert_eq!(root(&check.content).unwrap()["level"], 3);
        assert_eq!(fs::read(&file).unwrap(), raw);
    }
    #[test]
    fn resource_detection() {
        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join("slot.json");
        fs::write(
            &file,
            br#"{"player":{"Skill_Points":4,"lastSkillPoints":5,"skills":"text","active":true}}"#,
        )
        .unwrap();
        let d = Document::open(file).unwrap();
        let found = d.fields("", "resource|skillpoints|skills|active", 0);
        assert_eq!(found["total"], 2);
    }
    #[test]
    fn guided_editable_groups() {
        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join("save.json");
        fs::write(&file, br#"{"progress":{"level":12},"skills":{"jump":true},"inventory":{"potion":8},"unrelated":14}"#).unwrap();
        let d = Document::open(file).unwrap();
        for group in ["progress", "skills", "inventory"] {
            let r = d.fields("", &format!("quick-{group}"), 0);
            assert_eq!(r["total"], 1);
            assert_eq!(r["rows"][0]["locked"], false);
        }
    }
    #[test]
    fn raw_and_hex_edits() {
        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join("save.json");
        fs::write(&file, br#"{"gold":2,"hp":5}"#).unwrap();
        let mut d = Document::open(file.clone()).unwrap();
        assert_eq!(d.fields("", "quick-money", 0)["total"], 1);
        assert!(d.save(vec![change("@raw", "{")]).is_err());
        assert!(d
            .preview(vec![change("@raw", "{}"), change("/hp", "9")])
            .is_err());
        assert!(d.preview(vec![change("@byte/0", "00")]).is_err());
        d.save(vec![change("@raw", r#"{"gold":42,"hp":8}"#)])
            .unwrap();
        assert_eq!(d.fields("gold", "number", 0)["rows"][0]["value"], "42");
        d.data.content = Content::Binary(vec![1, 2, 3]);
        assert!(d.preview(vec![change("@byte/1", "F")]).is_err());
        assert!(d.preview(vec![change("@byte/3", "FF")]).is_err());
        assert_eq!(
            d.preview(vec![change("@byte/1", "FF")])
                .unwrap()
                .to_bytes()
                .unwrap(),
            vec![1, 255, 3]
        );
    }
    #[test]
    fn edition_et_restauration() {
        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join("save.json");
        let bytes =
            br#"{"hero":{"hp":42,"name":"A","open":true},"id":18446744073709551615,"a/b~":3}"#;
        fs::write(&file, bytes).unwrap();
        let mut d = Document::open(file.clone()).unwrap();
        assert_eq!(d.fields("hero", "editable", 0)["total"], 3);
        assert_eq!(d.summary()["sections"]["hero"], 3);
        assert_eq!(d.section_fields("", "number", 0, "/hero/")["total"], 1);
        assert!(d
            .save(vec![change("/hero/hp", "2"), change("/hero/open", "oops")])
            .is_err());
        assert_eq!(fs::read(&file).unwrap(), bytes);
        d.save(vec![
            change("/hero/name", "Étoile"),
            change("/a~1b~0", "9"),
            change("/hero/open", "false"),
        ])
        .unwrap();
        let v: Value = serde_json::from_slice(&fs::read(&file).unwrap()).unwrap();
        assert_eq!(v["hero"]["hp"], 42);
        assert_eq!(v["hero"]["name"], "Étoile");
        assert_eq!(v["hero"]["open"], false);
        assert_eq!(v["id"], u64::MAX);
        assert_eq!(v["a/b~"], 9);
        let b = backups::list(&file);
        assert_eq!(fs::read(&b[0].path).unwrap(), bytes);
        assert!(d.restore("non autorisé").is_err());
        d.restore(b[0].path.to_str().unwrap()).unwrap();
        assert_eq!(fs::read(&file).unwrap(), bytes);
        fs::write(&file, "{}").unwrap();
        assert!(d.save(vec![change("/hero/hp", "10")]).is_err());
        assert_eq!(fs::read(&file).unwrap(), b"{}");
    }
    #[test]
    fn jeu_de_donnees_important() {
        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join("large.json");
        fs::write(&file, json!({"items":vec![123;10000]}).to_string()).unwrap();
        let mut d = Document::open(file.clone()).unwrap();
        assert_eq!(
            d.fields("", "number", 166)["rows"]
                .as_array()
                .unwrap()
                .len(),
            40
        );
        d.save(vec![change("/items/9999", "199")]).unwrap();
        assert_eq!(d.fields("/items/9999", "all", 0)["rows"][0]["value"], "199");
    }
    #[test]
    fn edition_structuree() {
        let dir = tempfile::tempdir().unwrap();
        let file = dir.path().join("profile.ini");
        fs::write(&file, b"[Player]\nHealth=60\nName=Anna\nLevel=7\n").unwrap();
        let mut d = Document::open(file).unwrap();
        assert!(matches!(d.data.content, Content::Tree(_)));
        let f = d.fields("Health", "editable", 0);
        d.save(vec![change(
            f["rows"][0]["pointer"].as_str().unwrap(),
            "100",
        )])
        .unwrap();
        assert_eq!(d.fields("Health", "editable", 0)["rows"][0]["value"], "100");
    }
}
#[cfg(test)]
mod integration {
    use super::*;
    #[test]
    fn edition_des_fichiers_de_jeu() {
        for (src, field, target) in [
            (
                "../engine/tests/fixtures/renpy_p2-1-LT1.save",
                "gold",
                "2490",
            ),
            (
                "../engine/tests/fixtures/renpy_p5-1-LT1.save",
                "gold",
                "2490",
            ),
            ("fixtures/palworld_player.sav", "Version", "101"),
        ] {
            let dir = tempfile::tempdir().unwrap();
            let file = dir.path().join(Path::new(src).file_name().unwrap());
            fs::copy(src, &file).unwrap();
            let mut d = Document::open(file.clone()).unwrap();
            let f = d.fields(field, "editable", 0);
            let ptr = f["rows"][0]["pointer"]
                .as_str()
                .unwrap_or_else(|| panic!("{src} {f}"));
            d.save(vec![Change {
                pointer: ptr.into(),
                value: target.into(),
            }])
            .unwrap();
            let reopened = Document::open(file).unwrap();
            assert_eq!(
                reopened.fields(field, "editable", 0)["rows"][0]["value"],
                target
            );
            assert_eq!(
                fs::read(&backups::list(&reopened.path)[0].path).unwrap(),
                fs::read(src).unwrap()
            );
        }
    }
}
