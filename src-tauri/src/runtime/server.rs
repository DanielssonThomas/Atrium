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
static START: Mutex<()> = Mutex::new(());

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn only_a_reviewed_absolute_path_can_be_started() {
        let found = PathBuf::from(r"C:\Programs\Ollama\ollama.exe");
        assert!(approved(None, "ollama").is_err());
        assert!(approved(Some(found.clone()), "another.exe").is_err());
        assert!(approved(Some(found.clone()), found.to_str().unwrap()).is_ok());
    }
    #[test]
    fn server_has_a_fixed_command_and_local_settings() {
        let cmd = command(Path::new(r"C:\Programs\Ollama\ollama.exe"), ADDRESS);
        assert_eq!(cmd.get_args().collect::<Vec<_>>(), ["serve"]);
        let vars = cmd
            .get_envs()
            .filter_map(|(k, v)| Some((k.to_str()?, v?.to_str()?)))
            .collect::<std::collections::HashMap<_, _>>();
        assert_eq!(vars["OLLAMA_HOST"], ADDRESS);
        assert_eq!(vars["OLLAMA_NO_CLOUD"], "1");
        assert_eq!(vars["OLLAMA_CONTEXT_LENGTH"], "65536");
        assert!(!vars.contains_key("OLLAMA_ORIGINS"));
    }

    // Isolate live smoke tests from existing users, ports and model runners.
    #[test]
    fn installed_server_inventory_if_requested() {
        if std::env::var_os("ATRIUM_SERVER_SMOKE").is_none() {
            return;
        }
        let socket = TcpListener::bind("127.0.0.1:0").unwrap();
        let addr = socket.local_addr().unwrap().to_string();
        drop(socket);
        let mut child = command(&candidate().unwrap(), &addr).spawn().unwrap();
        let started = Instant::now();
        let mut success = false;
        while started.elapsed() < Duration::from_secs(15) {
            if child.try_wait().unwrap().is_some() {
                break;
            }
            std::thread::sleep(Duration::from_millis(250));
            if let Ok(mut response) = ureq::Agent::new_with_config(
                ureq::Agent::config_builder()
                    .proxy(None)
                    .max_redirects(0)
                    .timeout_global(Some(Duration::from_secs(2)))
                    .build(),
            )
            .get(format!("http://{addr}/api/tags"))
            .call()
            {
                let tags = response.body_mut().read_json::<serde_json::Value>();
                success = tags.is_ok_and(|v| v["models"].is_array());
                break;
            }
        }
        let _ = child.kill();
        let _ = child.wait();
        assert!(
            success,
            "The isolated local service did not report an inventory"
        );
    }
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
    let _guard = START.lock().map_err(|_| MISSING)?;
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
