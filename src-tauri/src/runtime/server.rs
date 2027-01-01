pub mod import;
use super::{ollama, Result};
use std::{
    env,
    net::TcpListener,
    os::windows::process::CommandExt,
    path::{Path, PathBuf},
    process::{Command, Stdio},
    sync::Mutex,
    time::{Duration, Instant},
};
use tauri::Webview;

const ADDRESS: &str = "127.0.0.1:11434";
const MISSING: &str = "The selected Ollama installation changed. Refresh setup.";
static LIFECYCLE: Mutex<()> = Mutex::new(());

mod ownership;
#[cfg(test)]
mod tests;

// Keep registration, startup and shutdown mutually exclusive through the
// last port check. Fail promptly so the UI never queues a stale Stop.
fn lifecycle() -> Result<std::sync::MutexGuard<'static, ()>> {
    LIFECYCLE.try_lock().map_err(|_| {
        "Ollama is starting, stopping or registering a model. Try again shortly.".into()
    })
}
fn candidate() -> Option<PathBuf> {
    let local = PathBuf::from(env::var_os("LOCALAPPDATA")?);
    [local.join("Programs/Ollama/ollama.exe"),local.join("Microsoft/WinGet/Packages/Ollama.Ollama.Portable_Microsoft.Winget.Source_8wekyb3d8bbwe/ollama.exe")]
        .into_iter().find(|p|p.is_absolute() && p.is_file())
}
fn approved(candidate: Option<PathBuf>, expected: &str) -> Result<PathBuf> {
    candidate
        .filter(|p| p.to_str() == Some(expected))
        .ok_or_else(|| MISSING.into())
}
fn command(path: &Path, address: &str) -> Command {
    let mut cmd = local_command(path, address);
    cmd.arg("serve");
    cmd
}
fn local_command(path: &Path, address: &str) -> Command {
    let mut cmd = Command::new(path);
    cmd.env_clear()
        .current_dir(path.parent().expect("installation folder"))
        .creation_flags(0x08000000)
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null());
    for key in [
        "SystemRoot",
        "WINDIR",
        "PATH",
        "LOCALAPPDATA",
        "APPDATA",
        "TEMP",
        "TMP",
        "USERPROFILE",
        "PROGRAMDATA",
        "SYSTEMDRIVE",
        "USERNAME",
        "PROGRAMFILES",
        "OLLAMA_MODELS",
    ] {
        if let Some(value) = env::var_os(key) {
            cmd.env(key, value);
        }
    }
    cmd.env("OLLAMA_HOST", address)
        .env("OLLAMA_NO_CLOUD", "1")
        .env("OLLAMA_CONTEXT_LENGTH", "65536")
        .env("OLLAMA_NUM_PARALLEL", "1");
    cmd
}

fn start(expected: &str) -> Result<()> {
    let _guard = lifecycle()?;
    let path = approved(candidate(), expected)?;
    if ollama::models().is_some() {
        return Ok(());
    }
    let port = TcpListener::bind(ADDRESS)
        .map_err(|_| "Port 11434 is occupied. Check Ollama and refresh.")?;
    drop(port);
    let mut child = command(&path, ADDRESS)
        .spawn()
        .map_err(|_| "Windows could not start Ollama. Check the installation.")?;
    if let Err(reason) = ownership::mark(&child) {
        let _ = child.kill();
        let _ = child.wait();
        return Err(reason);
    }
    let started = Instant::now();
    loop {
        if child.try_wait().map_err(|_| MISSING)?.is_some() {
            return Err("Ollama stopped during startup. Check its installation.".into());
        }
        if ollama::models().is_some() {
            return Ok(());
        }
        if started.elapsed() >= Duration::from_secs(15) {
            return Err("Ollama may still be starting. Refresh in a moment.".into());
        }
        std::thread::sleep(Duration::from_millis(300));
    }
}
#[tauri::command]
pub fn locate_server(webview: Webview) -> Result<Option<String>> {
    crate::trusted(&webview)?;
    Ok(candidate().and_then(|p| p.to_str().map(String::from)))
}
#[tauri::command]
pub async fn start_server(webview: Webview, expected: String) -> Result<()> {
    crate::trusted(&webview)?;
    tauri::async_runtime::spawn_blocking(move || start(&expected))
        .await
        .map_err(|_| MISSING)?
}

fn require_idle(reply: &serde_json::Value) -> Result<()> {
    match reply["models"].as_array() {
        Some(models) if models.is_empty() => Ok(()),
        Some(_) => {
            Err("Ollama still has a model loaded. Wait for it to unload before stopping.".into())
        }
        None => Err("Could not verify that Ollama is idle.".into()),
    }
}

fn stop(addr: &str) -> Result<()> {
    let server =
        ownership::owned(addr).ok_or("Only Ollama started by Atrium can be stopped here.")?;
    let mut reply = ollama::agent()
        .get(format!("http://{addr}/api/ps"))
        .call()
        .map_err(|_| "Could not verify that Ollama is idle.")?;
    let status = reply
        .body_mut()
        .with_config()
        .limit(1024 * 1024)
        .read_json()
        .map_err(|_| "Could not verify that Ollama is idle.")?;
    require_idle(&status)?;
    server.terminate(addr)?;
    let start = Instant::now();
    while TcpListener::bind(addr).is_err() {
        if start.elapsed() >= Duration::from_secs(2) {
            return Err("Ollama exited but the port is still occupied. Refresh setup.".into());
        }
        std::thread::sleep(Duration::from_millis(100));
    }
    Ok(())
}

#[tauri::command]
pub async fn owns_server(webview: Webview) -> Result<bool> {
    crate::trusted(&webview)?;
    tauri::async_runtime::spawn_blocking(|| ownership::owned(ADDRESS).is_some())
        .await
        .map_err(|_| MISSING.into())
}

#[tauri::command]
pub async fn stop_server(webview: Webview) -> Result<()> {
    crate::trusted(&webview)?;
    tauri::async_runtime::spawn_blocking(move || {
        let _guard = lifecycle()?;
        let _idle = crate::runtime::scope::idle_for_shutdown(&webview)?;
        stop(ADDRESS)
    })
    .await
    .map_err(|_| MISSING)?
}
