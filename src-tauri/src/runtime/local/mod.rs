//! One application-owned, window-independent Hermes Local router. Only its
//! inference state is linked into profile homes. No secrets cross the webview.
pub(super) mod paths;
#[cfg(test)]
mod tests;
use super::{launch, ollama, scope, setup, wire::LocalService, Result};
use std::{
    fs::{self, File},
    net::TcpListener,
    path::{Path, PathBuf},
    thread::sleep,
    time::{Duration, Instant},
};
use tauri::{Manager, Webview};

pub(super) const HOME: &str = "hermes-local";
const FAILED: &str =
    "Hermes Local could not start. Check the Hermes engine installation and model folder.";
#[derive(serde::Deserialize)]
pub(super) struct Router {
    pub(super) id: String,
    pub(super) port: u16,
    pub(super) models: Vec<String>,
    #[cfg(test)]
    unloaded: bool,
}

pub(super) fn ready(home: &Path) -> Option<Router> {
    let guard = File::open(home.join("owner.lock")).ok()?;
    if !matches!(
        guard.try_lock_shared(),
        Err(std::fs::TryLockError::WouldBlock)
    ) {
        return None;
    }
    let path = home.join("ready.json");
    if path.metadata().ok()?.len() > 1024 * 1024 {
        return None;
    }
    let state: Router = serde_json::from_slice(&fs::read(path).ok()?).ok()?;
    (state.port > 0 && uuid::Uuid::parse_str(&state.id).ok()?.to_string() == state.id)
        .then_some(state)
}
fn online(router: &Router) -> bool {
    ollama::agent()
        .get(format!("http://127.0.0.1:{}/health", router.port))
        .call()
        .is_ok()
}
pub(super) fn inspect(root: &Path, exe: Option<&Path>) -> LocalService {
    let router = root.parent().and_then(|base| ready(&base.join(HOME)));
    LocalService {
        installed: exe.and_then(paths::installed).is_some(),
        port: router.as_ref().map(|r| r.port),
        models: router.filter(online).map(|r| r.models).unwrap_or_default(),
    }
}
pub(super) fn prepare(root: &Path, model: &str) -> Result<()> {
    let home = root.parent().ok_or(FAILED)?.join(HOME);
    let router = ready(&home)
        .filter(online)
        .ok_or("Start Hermes Local in Settings and try again.")?;
    let library = home.join("models").canonicalize().map_err(|_| FAILED)?;
    let staged = super::catalog::files()
        .into_iter()
        .filter(|item| item.name == model)
        .filter_map(|item| PathBuf::from(item.file?).canonicalize().ok())
        .any(|file| file.parent() == Some(library.as_path()));
    if !staged || !router.models.iter().any(|name| name == model) {
        return Err("Hermes Local has no compatible launch preset for this model. Check its context or restart the service after adding models.".into());
    }
    paths::connect(root, &home)
}
fn start(base: &Path, exe: &Path) -> Result<()> {
    let _guard = scope::service_lease(base, false)?;
    let home = base.join(HOME);
    if ready(&home).is_some() {
        return Ok(());
    }
    let mut command = paths::owner(base, exe)?;
    #[cfg(test)]
    command.stderr(std::process::Stdio::inherit());
    let mut child = command.spawn().map_err(|_| FAILED)?;
    let begin = Instant::now();
    loop {
        if ready(&home).is_some_and(|r| online(&r)) {
            return Ok(());
        }
        if child.try_wait().map_err(|_| FAILED)?.is_some() {
            return Err(FAILED.into());
        }
        if begin.elapsed() > Duration::from_secs(60) {
            return Err("Hermes Local is still starting. Refresh in a moment.".into());
        }
        sleep(Duration::from_millis(250));
    }
}
fn stop(base: &Path) -> Result<()> {
    let home = base.join(HOME);
    let router = ready(&home).ok_or("No Atrium-managed Hermes Local service is running.")?;
    fs::write(home.join(format!("stop-{}", router.id)), [])
        .map_err(|_| "Could not request shutdown.")?;
    let begin = Instant::now();
    while ready(&home).is_some() || TcpListener::bind(("127.0.0.1", router.port)).is_err() {
        if begin.elapsed() > Duration::from_secs(15) {
            return Err("The port is still busy. Refresh to check the service.".into());
        }
        sleep(Duration::from_millis(200));
    }
    Ok(())
}
fn data(webview: &Webview) -> Result<PathBuf> {
    crate::trusted(webview)?;
    webview
        .path()
        .app_local_data_dir()
        .map_err(|_| FAILED.into())
}
#[tauri::command]
pub async fn start_local(webview: Webview, expected: String) -> Result<()> {
    let base = data(&webview)?;
    let exe = setup::candidate()
        .filter(|p| p.to_str() == Some(&expected))
        .ok_or("The Hermes launcher changed. Refresh setup.")?;
    tauri::async_runtime::spawn_blocking(move || start(&base, &exe))
        .await
        .map_err(|_| FAILED)?
}
#[tauri::command]
pub async fn stop_local(webview: Webview) -> Result<()> {
    let base = data(&webview)?;
    tauri::async_runtime::spawn_blocking(move || {
        let _idle = scope::idle_for_shutdown(&webview)?;
        stop(&base)
    })
    .await
    .map_err(|_| FAILED)?
}
