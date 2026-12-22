use crate::Result;
use tauri_plugin_updater::UpdaterExt;
fn endpoint(repo: &str) -> Result<String> {
    let parts: Vec<_> = repo.split('/').collect();
    if parts.len() != 2
        || parts.iter().any(|s| {
            s.is_empty()
                || *s == "."
                || *s == ".."
                || !s
                    .bytes()
                    .all(|c| c.is_ascii_alphanumeric() || b"-._".contains(&c))
        })
    {
        return Err("GitHub · propriétaire/dépôt · owner/repository".into());
    }
    Ok(format!(
        "https://github.com/{repo}/releases/latest/download/latest.json"
    ))
}
#[tauri::command]
pub async fn check_update(
    app: tauri::AppHandle,
    repo: String,
    install: Option<String>,
) -> Result<Option<String>> {
    let url = endpoint(&repo)?.parse().map_err(|_| "URL")?;
    let updater = app
        .updater_builder()
        .endpoints(vec![url])
        .map_err(|e| e.to_string())?
        .timeout(std::time::Duration::from_secs(120))
        .build()
        .map_err(|e| e.to_string())?;
    let Some(update) = updater.check().await.map_err(|e| e.to_string())? else {
        return Ok(None);
    };
    if !update
        .download_url
        .as_str()
        .starts_with(&format!("https://github.com/{repo}/releases/download/"))
    {
        return Err("URL GitHub invalide / Invalid GitHub URL".into());
    }
    if let Some(version) = install {
        if version != update.version {
            return Err("Version modifiée / Version changed".into());
        }
        update
            .download_and_install(|_, _| {}, || {})
            .await
            .map_err(|e| e.to_string())?;
    }
    Ok(Some(update.version))
}
#[test]
fn release_sources() {
    assert!(endpoint("test/save-vault").is_ok());
    for bad in ["../test", "owner/repo?x", "https://host", "a/b/c"] {
        assert!(endpoint(bad).is_err())
    }
}
