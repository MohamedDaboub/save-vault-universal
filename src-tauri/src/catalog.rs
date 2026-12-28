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
        let french=universal_save_editor::i18n::current().code=="fr";
        match g.name{
            "LEGO Harry Potter Collection"=>{
                item["level"]=json!("Screen");
                item["support"]=json!(if french{"Steam HP1Slot / HP2Slot · pièces, briques dorées en lecture seule et déblocage de personnages des années 5–7."}else{"Steam HP1Slot / HP2Slot · studs, read-only gold brick count and character unlocks in years 5–7."});
                item["files"]=json!("HP1Slot0 … HP1Slot3, HP2Slot0 … HP2Slot3");
            }
            "Remnant 2"=>{
                item["level"]=json!("Values");
                item["support"]=json!(if french{"Valeurs numériques et booléennes des propriétés FName reconnues, avec recompression et CRC."}else{"Numeric and boolean fields in recognized FName properties, with recompression and CRC."});
            }
            "PlayStation memory cards (emulators)"=>{
                item["level"]=json!("Screen");
                item["support"]=json!(if french{"Cartes PS1 · palette et aperçu des icônes SC reconnues, sélection des parties. Le contenu dépend du jeu."}else{"PS1 cards · palette and preview for recognized SC icons, save selection. Gameplay fields depend on the title."});
            }
            "PlayStation 2 memory cards (PCSX2)"=>{
                item["level"]=json!("Screen");
                item["support"]=json!(if french{"Cartes PS2 · sélectionner icon.sys pour éditer les couleurs et la transparence du fond. Les autres fichiers dépendent du jeu."}else{"PS2 cards · select icon.sys to edit background colors and opacity. Other files depend on the game."});
            }
            "Okami HD"=>{
                item["support"]=json!(if french{"Fichier PC OKAMI · 30 emplacements. Dupliquer une partie dans une copie séparée."}else{"PC OKAMI file · 30 slots. Duplicate a slot in a separate copy."});
            }
            _=>{}
        }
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
