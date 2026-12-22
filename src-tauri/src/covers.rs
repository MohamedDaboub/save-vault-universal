use serde_json::Value;
use std::io::Read;
fn normalize(s: &str) -> String {
    s.chars()
        .filter(|c| c.is_alphanumeric())
        .flat_map(char::to_lowercase)
        .collect()
}
fn query(endpoint: &str, param: &str, name: &str) -> Option<Value> {
    let resp = ureq::get(endpoint)
        .query(param, name)
        .timeout(std::time::Duration::from_secs(6))
        .call()
        .ok()?;
    serde_json::from_reader(resp.into_reader().take(2_000_000)).ok()
}
fn choose(data: &Value, name: &str, gog: bool) -> Option<String> {
    let target = normalize(name);
    if target.is_empty() {
        return None;
    }
    let list = data[if gog { "products" } else { "items" }].as_array()?;
    let item = list.iter().find(|i| {
        i[if gog { "title" } else { "name" }]
            .as_str()
            .is_some_and(|s| normalize(s) == target)
    })?;
    if gog {
        return item["coverHorizontal"]
            .as_str()
            .filter(|u| u.starts_with("https://images.gog-statics.com/"))
            .map(String::from);
    }
    let id = item["id"].as_u64()?;
    let prefix =
        format!("https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/{id}/");
    let path = item["tiny_image"]
        .as_str()
        .filter(|p| p.starts_with(&prefix))
        .and_then(|p| p.rsplit_once('/'))
        .map(|(dir, _)| format!("{dir}/"))
        .unwrap_or(prefix);
    Some(format!("{path}header.jpg"))
}
fn epic_image(data: &Value, name: &str) -> Option<String> {
    let target = normalize(name);
    if target.is_empty() {
        return None;
    }
    let offers = data["data"].as_array()?;
    for kind in [
        "DieselStoreFrontWide",
        "OfferImageWide",
        "Featured",
        "DieselGameBox",
        "Thumbnail",
        "OfferImageTall",
    ] {
        for item in offers
            .iter()
            .filter(|i| i["title"].as_str().is_some_and(|s| normalize(s) == target))
        {
            let Some(images) = item["keyImages"].as_array() else {
                continue;
            };
            for image in images.iter().filter(|v| v["type"] == kind) {
                let Some(url) = image["url"].as_str() else {
                    continue;
                };
                if tauri::Url::parse(url).is_ok_and(|u| {
                    u.scheme() == "https"
                        && u.host_str().is_some_and(|h| {
                            h.ends_with(".epicgames.com") || h.ends_with(".unrealengine.com")
                        })
                }) {
                    return Some(url.to_owned());
                }
            }
        }
    }
    None
}
#[test]
fn epic_exact_title_and_host() {
    let data = serde_json::json!({"data":[{"title":"Test DLC","keyImages":[]},{"title":"Test","keyImages":[{"type":"Featured","url":"https://fakeepicgames.com/no"},{"type":"Thumbnail","url":"https://cdn1.epicgames.com/yes"}]}]});
    assert_eq!(
        epic_image(&data, "test").as_deref(),
        Some("https://cdn1.epicgames.com/yes")
    );
    assert_eq!(epic_image(&data, "tes"), None)
}
#[tauri::command]
pub async fn store_cover(
    name: String,
    gog: bool,
    epic: Option<bool>,
    key: Option<String>,
) -> Option<String> {
    if name.len() > 180 || name.contains(['/', '\\', '@']) || name.chars().any(|c| c.is_control()) {
        return None;
    }
    tauri::async_runtime::spawn_blocking(move || {
        if epic == Some(true) {
            let key = key.filter(|k| !k.is_empty()).or_else(|| std::env::var("EGDATA_API_KEY").ok())?;
            if key.len() > 512 || !key.bytes().all(|c| c.is_ascii_graphic()) {
                return None;
            }
            let resp = ureq::AgentBuilder::new().redirects(0).build()
                .get("https://api.egdata.app/v1/search")
                .query("title", &name)
                .query("limit", "5")
                .set("X-API-Key", &key)
                .timeout(std::time::Duration::from_secs(6))
                .call().ok()?;
            let data = serde_json::from_reader(resp.into_reader().take(2_000_000)).ok()?;
            return epic_image(&data, &name);
        }
        let data = if gog {
            query(
                "https://catalog.gog.com/v1/catalog?limit=20&countryCode=US&locale=en-US&currencyCode=USD",
                "query", &name
            )
        } else {
            query("https://store.steampowered.com/api/storesearch/?l=english&cc=US", "term", &name)
        }?;
        choose(&data, &name, gog)
    }).await.ok().flatten()
}
#[test]
fn matches_exact_titles_only() {
    let items =
        serde_json::json!({"items":[{"name":"Vampyr DLC","id":9},{"name":"Vampyr®","id":427290}]});
    assert!(choose(&items, "Vampyr", false)
        .unwrap()
        .ends_with("/427290/header.jpg"));
    assert!(choose(&items, "Vamp", false).is_none());
    let data = serde_json::json!({"products":[{"title":"Test","coverHorizontal":"https://images.gog-statics.com/art.jpg"}]});
    assert_eq!(
        choose(&data, "test", true).unwrap(),
        "https://images.gog-statics.com/art.jpg"
    );
}
