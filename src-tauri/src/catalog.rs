use serde_json::{json, Value};
use universal_save_editor::{games, genres};

pub fn catalog() -> Vec<Value> {
    let genres: std::collections::HashMap<_, _> = genres::GAME_GENRES.iter().copied().collect();
    games::GAMES.iter().enumerate().map(|(id,g)| {
        let genre = genres.get(g.name).copied();
        let steam = g.places.iter().find_map(|(base,_)| match base {
            games::Base::SteamUser(id) => id.parse::<u32>().ok(),
            _ => None
        });
        let dat1=g.name.starts_with("Marvel's Spider-Man");
        let mut item=json!({"id":id,"name":g.name,"level":format!("{:?}", games::level(g)),
        "support":games::support_text(g),"folder":games::folder_text(g),"files":games::files_text(g),
        "genre":genre,"steam":steam});
        if dat1 {
            item["level"]=json!("Values");
            item["support"]=json!(if universal_save_editor::i18n::current().code=="fr"{"Insomniac DAT1 · nombres et booléens des sections reconnues. Chaînes en lecture seule."}else{"Insomniac DAT1 · numbers and flags in recognized sections. Read-only strings."});
        }
        let fr=universal_save_editor::i18n::current().code=="fr";
        if g.name=="Control" {
            item["level"]=json!("Values");
            item["support"]=json!(if fr{"Northlight · variables de persistent.chunk par identifiant sur les tables reconnues. Les autres fichiers restent en hexadécimal."}else{"Northlight · persistent.chunk variables by ID for recognized tables. Other files use hex."});
        }
        if g.name=="Marvel's Spider-Man Remastered"{
            item["level"]=json!("Screen");
            item["support"]=json!(if fr{"DAT1 · niveau, expérience, points de compétence et quantités d’inventaire. Champs expérimentaux, à vérifier sur une copie."}else{"DAT1 · level, XP, skill points and inventory quantities. Experimental fields, test on a copy."});
        }
        item
    }).collect()
}
#[test]
fn catalog_matches_browser() {
    let base = std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("../src/lib");
    for (lang, file) in [("en", "games-en.json"), ("fr", "games.json")] {
        universal_save_editor::i18n::set(Some(lang));
        let path = base.join(file);
        let bytes = serde_json::to_string(&catalog()).unwrap();
        if std::env::var_os("EXPORT_CATALOG").is_some() {
            std::fs::write(&path, &bytes).unwrap();
        }
        assert!(
            std::fs::read_to_string(path).unwrap() == bytes,
            "Actualiser le catalogue avec EXPORT_CATALOG=1"
        );
    }
}
