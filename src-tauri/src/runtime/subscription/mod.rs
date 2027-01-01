//! Only the installed Hermes runtime handles subscription grants. The
//! renderer receives a closed set of states and validated catalog slugs.
mod profile;
use super::{launch, local::paths, setup, wire::Subscription, Result};
use std::{
    path::{Path, PathBuf},
    process::Stdio,
    sync::Mutex,
};
use tauri::Webview;

const MISSING: &str = "Check the installed Hermes launcher and refresh the model list.";
const UNAVAILABLE: &str =
    "Could not verify the ChatGPT model catalog. Refresh or reconnect in Hermes.";
const SIGN_IN: &str = "Sign-in did not finish. Check Hermes and retry in your browser.";
static LOGIN: Mutex<()> = Mutex::new(());

fn approved(expected: &str) -> Result<PathBuf> {
    setup::candidate()
        .filter(|p| p.to_str() == Some(expected))
        .ok_or_else(|| MISSING.into())
}
pub(super) fn home(root: &Path, exe: &Path, create: bool) -> Result<PathBuf> {
    profile::profile(root, paths::installation(exe).ok_or(MISSING)?, create)
}
fn parse(bytes: &[u8]) -> Result<Subscription> {
    if bytes.len() > 65536 {
        return Err(UNAVAILABLE.into());
    }
    let mut list: Subscription = serde_json::from_slice(bytes).map_err(|_| UNAVAILABLE)?;
    list.models.retain(|slug| {
        !slug.is_empty()
            && slug.len() <= 128
            && slug
                .bytes()
                .all(|c| c.is_ascii_alphanumeric() || b"._-".contains(&c))
    });
    match list.state.as_str() {
        "ready" if !list.models.is_empty() => Ok(list),
        "signin" | "unavailable" | "custom" | "denied" if list.models.is_empty() => Ok(list),
        _ => Err(UNAVAILABLE.into()),
    }
}
fn catalog(exe: &Path, home: &Path) -> Result<Subscription> {
    let project = paths::installation(exe)
        .ok_or(MISSING)?
        .join("hermes-agent");
    let result = paths::interpreter(exe, home)?
        .arg(include_str!("catalog.py"))
        .arg(project)
        .output()
        .map_err(|_| UNAVAILABLE)?;
    if !result.status.success() {
        return Err(UNAVAILABLE.into());
    }
    parse(&result.stdout)
}
pub(super) fn validate(root: &Path, model: &str) -> Result<()> {
    let exe = setup::candidate().ok_or(MISSING)?;
    let installation = paths::installation(&exe).ok_or(MISSING)?;
    let catalog_home = if root.join("subscription.id").exists() {
        home(root, &exe, false)?
    } else {
        installation.to_owned()
    };
    let list = catalog(&exe, &catalog_home)?;
    if !list.models.iter().any(|name| name == model) {
        return Err(UNAVAILABLE.into());
    }
    home(root, &exe, true)?;
    Ok(())
}
#[tauri::command]
pub async fn subscription_models(webview: Webview, expected: String) -> Result<Subscription> {
    crate::trusted(&webview)?;
    tauri::async_runtime::spawn_blocking(move || {
        let exe = approved(&expected)?;
        catalog(&exe, paths::installation(&exe).ok_or(MISSING)?)
    })
    .await
    .map_err(|_| UNAVAILABLE)?
}

#[tauri::command]
pub async fn sign_in_chatgpt(webview: Webview, expected: String) -> Result<()> {
    crate::trusted(&webview)?;
    tauri::async_runtime::spawn_blocking(move || {
        let _login = LOGIN
            .try_lock()
            .map_err(|_| "A sign-in is already in progress.")?;
        let exe = approved(&expected)?;
        let root = paths::installation(&exe).ok_or(MISSING)?;
        // Hermes owns PKCE and the browser callback. Never collect codes,
        // paste a key, change the default provider or run an inference test.
        let status = launch::isolated(&exe, root)
            .args([
                "-p",
                "default",
                "auth",
                "add",
                "openai-codex",
                "--type",
                "oauth",
                "--browser",
            ])
            .stdout(Stdio::null())
            .status()
            .map_err(|_| SIGN_IN)?;
        if !status.success() {
            return Err(SIGN_IN.into());
        }
        Ok(())
    })
    .await
    .map_err(|_| SIGN_IN)?
}

#[test]
fn catalog_rejects_fallback_and_malformed_slugs() {
    assert!(parse(br#"{"state":"signin","models":["fallback"]}"#).is_err());
    assert!(parse(br#"{"state":"ready","models":["bad/url",""]}"#).is_err());
    assert!(parse(br#"{"state":"invented","models":[]}"#).is_err());
    assert_eq!(
        parse(br#"{"state":"ready","models":["sample-1.0","sample-2"]}"#)
            .unwrap()
            .models
            .len(),
        2
    );
}
#[test]
fn installed_catalog_if_requested() {
    if std::env::var_os("ATRIUM_CHATGPT_SMOKE").is_none() {
        return;
    }
    let exe = setup::candidate().unwrap();
    let list = catalog(&exe, paths::installation(&exe).unwrap()).unwrap();
    eprintln!("Verified {} ChatGPT models", list.models.len());
    assert_eq!(list.state, "ready");
    assert!(!list.models.is_empty());
}

#[test]
fn installed_cloud_session_if_requested() {
    if std::env::var_os("ATRIUM_CHATGPT_SESSION").is_none() {
        return;
    }
    use crate::runtime::{gateway_fixture, journal::Journal, wire::Provider};
    let exe = setup::candidate().unwrap();
    let list = catalog(&exe, paths::installation(&exe).unwrap()).unwrap();
    let model = list.models.first().expect("Verified account model");
    let root = std::env::temp_dir().join(uuid::Uuid::new_v4().to_string());
    std::fs::create_dir(&root).unwrap();
    let db = Journal::open(Path::new(":memory:")).unwrap();
    let result = (|| -> Result<()> {
        setup::configure(
            &db,
            &root,
            Provider::Chatgpt,
            exe.to_string_lossy().into_owned(),
            model.clone(),
            std::env::var_os("ATRIUM_AUTOSTART_SMOKE").is_some(),
        )?;
        let b = setup::binding(&db)?.ok_or(MISSING)?;
        let named = home(&root, &exe, false)?;
        if !catalog(&exe, &named)?.models.contains(model) {
            return Err("Profile did not inherit the selected model.".into());
        }
        gateway_fixture::empty_conversation(&root, &b, &db)
    })();
    remove_fixture(&root, &exe);
    std::fs::remove_dir_all(&root).unwrap();
    result.unwrap();
}

#[cfg(test)]
pub(super) fn remove_fixture(root: &Path, exe: &Path) {
    // Only remove this fixture's new home after rechecking the random identity,
    // marker, installation parent and physical location. Never delete existing profiles.
    if let Ok(owned) = home(root, exe, false) {
        for _ in 0..15 {
            if std::fs::remove_dir_all(&owned).is_ok() {
                break;
            }
            std::thread::sleep(std::time::Duration::from_millis(200));
        }
        assert!(!owned.exists());
    }
}

#[cfg(test)]
pub(super) fn first_model(exe: &Path) -> Result<String> {
    catalog(exe, paths::installation(exe).ok_or(MISSING)?)?
        .models
        .into_iter()
        .next()
        .ok_or(UNAVAILABLE.into())
}
