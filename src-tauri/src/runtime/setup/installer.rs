//! Consent starts the upstream, pinned Windows bootstrap. A partial launcher
//! must never look like a completed installation to the normal discovery path.
use super::{fs, local, Digest, Path, PathBuf, Result, Sha256};
use crate::runtime::launch;
use std::{env, fs::File, io::Write, os::windows::fs::OpenOptionsExt, process::Stdio};

const REVISION: &str = "a428f5344f777ccafe389c79d5b09384abef1437";
const SHA256: [u8; 32] = [
    0x9b, 0xd2, 0xc1, 0x40, 0x24, 0x27, 0x41, 0x4a, 0x2a, 0xc9, 0xa3, 0xc3, 0xf3, 0x3c, 0x66, 0xd7,
    0x80, 0x73, 0xba, 0x81, 0xbb, 0x2d, 0x15, 0x63, 0x4c, 0x13, 0xa5, 0x2e, 0x96, 0x15, 0xd2, 0xd7,
];
const PENDING: &str = ".atrium-bootstrap";
const EXISTING: &str = "Hermes setup already exists. Finish or repair it in Hermes, then refresh.";
const STORAGE: &str =
    "Check permissions and free space in your local app data, then retry installation.";
const DOWNLOAD: &str = "Could not download the Hermes installer. Check access to GitHub and retry.";
const CHANGED: &str = "Hermes installer mismatch. Update Atrium before trying again.";
const INCOMPLETE: &str = "Hermes installation did not finish. Check Windows PowerShell policy, disk space and network access, then retry.";

pub(in crate::runtime) fn default_home() -> Option<PathBuf> {
    env::var_os("LOCALAPPDATA")
        .map(PathBuf::from)
        .filter(|p| p.is_absolute())
        .map(|p| p.join("hermes"))
}

fn complete(home: &Path) -> bool {
    let path = home.join("hermes-agent/.hermes-bootstrap-complete");
    let Ok(bytes) = fs::read(path) else {
        return false;
    };
    let Ok(value) = serde_json::from_slice::<serde_json::Value>(
        bytes.strip_prefix(&[0xef, 0xbb, 0xbf]).unwrap_or(&bytes),
    ) else {
        return false;
    };
    value["schemaVersion"] == 1
        && value["pinnedCommit"] == REVISION
        && local::paths::installation(&home.join("bin/hermes.exe")).is_some()
}

pub(super) fn discoverable(home: &Path) -> bool {
    matches!(home.join(PENDING).try_exists(), Ok(false)) || complete(home)
}

fn claim(home: &Path) -> Result<()> {
    let marker = home.join(PENDING);
    match fs::create_dir(home) {
        Ok(()) => fs::write(&marker, REVISION).map_err(|_| STORAGE)?,
        Err(e) if e.kind() == std::io::ErrorKind::AlreadyExists => {
            if fs::read_to_string(&marker).as_deref().ok() != Some(REVISION) {
                return Err(EXISTING.into());
            }
        }
        Err(_) => return Err(STORAGE.into()),
    }
    let parent = home
        .parent()
        .ok_or(STORAGE)?
        .canonicalize()
        .map_err(|_| STORAGE)?;
    if home.canonicalize().map_err(|_| STORAGE)? != parent.join("hermes") {
        return Err(EXISTING.into());
    }
    Ok(())
}

fn download(system: &Path, home: &Path) -> Result<Vec<u8>> {
    let url = format!("https://api.github.com/repos/NousResearch/hermes-agent/contents/scripts/install.ps1?ref={REVISION}");
    let result = launch::isolated(&system.join("curl.exe"), home)
        .args([
            "--disable",
            "--fail",
            "--silent",
            "--max-time",
            "60",
            "--max-filesize",
            "120000",
            "--header",
            "Accept: application/vnd.github.raw+json",
            &url,
        ])
        .stdout(Stdio::piped())
        .output()
        .map_err(|_| DOWNLOAD)?;
    if !result.status.success() {
        return Err(DOWNLOAD.into());
    }
    if !verified(&result.stdout) {
        return Err(CHANGED.into());
    }
    Ok(result.stdout)
}

fn verified(bytes: &[u8]) -> bool {
    Sha256::digest(bytes).as_slice() == SHA256
}

fn bootstrap(system: &Path, home: &Path, script: &Path) -> Result<()> {
    // Deny writes and replacement from verification through interpreter exit.
    let _guard = File::options()
        .read(true)
        .share_mode(1)
        .open(script)
        .map_err(|_| STORAGE)?;
    if script.canonicalize().map_err(|_| STORAGE)?
        != home
            .canonicalize()
            .map_err(|_| STORAGE)?
            .join(script.file_name().ok_or(STORAGE)?)
        || !verified(&fs::read(script).map_err(|_| STORAGE)?)
    {
        return Err(CHANGED.into());
    }
    let status = launch::isolated(&system.join("WindowsPowerShell/v1.0/powershell.exe"), home)
        .args(["-NoProfile", "-NonInteractive", "-File"])
        .arg(script)
        .args([
            "-NonInteractive",
            "-SkipBrowser",
            "-SkipComputerUse",
            "-Commit",
            REVISION,
            "-HermesHome",
        ])
        .arg(home)
        .arg("-InstallDir")
        .arg(home.join("hermes-agent"))
        .stdout(Stdio::null())
        .status()
        .map_err(|_| INCOMPLETE)?;
    if !status.success() || !complete(home) {
        return Err(INCOMPLETE.into());
    }
    Ok(())
}

pub(in crate::runtime) fn run() -> Result<()> {
    let home = default_home().ok_or(STORAGE)?;
    if env::var_os("HERMES_HOME").is_some() || super::discover()?.is_some() {
        return Err(EXISTING.into());
    }
    let system = env::var_os("SystemRoot")
        .map(PathBuf::from)
        .filter(|p| p.is_absolute())
        .ok_or(STORAGE)?
        .join("System32");
    claim(&home)?;
    let bytes = download(&system, &home)?;
    let script = home.join(format!("atrium-{}.ps1", uuid::Uuid::new_v4()));
    let mut file = File::create_new(&script).map_err(|_| STORAGE)?;
    let result = file.write_all(&bytes).map_err(|_| STORAGE.to_owned());
    drop(file);
    let result = result.and_then(|()| bootstrap(&system, &home, &script));
    let _ = fs::remove_file(script);
    result?;
    fs::remove_file(home.join(PENDING)).map_err(|_| STORAGE.into())
}

#[test]
fn setup_only_resumes_its_own_partial_installation() {
    let dir = env::temp_dir().join(uuid::Uuid::new_v4().to_string());
    let home = dir.join("hermes");
    fs::create_dir_all(&home).unwrap();
    assert_eq!(claim(&home).unwrap_err(), EXISTING);
    fs::remove_dir(&home).unwrap();
    claim(&home).unwrap();
    fs::create_dir_all(home.join("bin")).unwrap();
    fs::write(home.join("bin/hermes.exe"), b"partial").unwrap();
    claim(&home).unwrap();
    assert!(!discoverable(&home));
    for name in ["hermes-agent", "tools", "installs"] {
        fs::create_dir(home.join(name)).unwrap();
    }
    fs::write(home.join("hermes-agent/hermes_bootstrap.py"), []).unwrap();
    let marker = home.join("hermes-agent/.hermes-bootstrap-complete");
    fs::write(&marker, br#"{"schemaVersion":1,"pinnedCommit":"wrong"}"#).unwrap();
    assert!(!discoverable(&home));
    let json = serde_json::json!({"schemaVersion":1,"pinnedCommit":REVISION});
    fs::write(marker, format!("\u{feff}{json}")).unwrap();
    assert!(discoverable(&home));
    assert!(!verified(b"untrusted"));
    fs::remove_dir_all(dir).unwrap();
}

#[test]
fn installer_permission_is_scoped_to_the_main_webview() {
    let config: serde_json::Value =
        serde_json::from_str(include_str!("../../../tauri.conf.json")).unwrap();
    let grants: Vec<_> = config["app"]["security"]["capabilities"]
        .as_array()
        .unwrap()
        .iter()
        .filter(|cap| {
            cap["permissions"]
                .as_array()
                .unwrap()
                .iter()
                .any(|permission| permission == "allow-install-hermes")
        })
        .collect();
    assert_eq!(grants.len(), 1);
    assert_eq!(grants[0]["webviews"], serde_json::json!(["main"]));
    assert!(grants[0]["windows"].is_null());
    assert!(grants[0]["remote"].is_null());
}
