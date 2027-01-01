//! Trusted desktop boundary for a fixed capability check. Neither the UI nor
//! the chat gateway can submit a task, choose a release, or supply observations.
use super::{local::paths, scope::access, setup, Result};
use serde_json::Value;
use std::{fs, path::Path};
use tauri::Webview;

const ERROR: &str = "Worker verification unavailable. Check the Hermes installation and retry.";
const PROBE: &str = concat!(
    include_str!("governance/admission.py"),
    "\n",
    include_str!("governance/probe.py")
);

fn inspect(exe: &Path, root: &Path, check: bool) -> Result<Value> {
    let home = root.join("governance");
    fs::create_dir_all(&home).map_err(|_| ERROR)?;
    if home.canonicalize().map_err(|_| ERROR)?
        != root.canonicalize().map_err(|_| ERROR)?.join("governance")
    {
        return Err(ERROR.into());
    }
    let output = paths::interpreter(exe, &home)?
        .arg(PROBE)
        .arg(if check { "check" } else { "status" })
        .output()
        .map_err(|_| ERROR)?;
    if !output.status.success() || output.stdout.len() > 32768 {
        return Err(ERROR.into());
    }
    serde_json::from_slice(&output.stdout).map_err(|_| ERROR.into())
}

#[tauri::command]
pub async fn worker_governance(webview: Webview, profile: String, check: bool) -> Result<Value> {
    tauri::async_runtime::spawn_blocking(move || {
        let scope = access(&webview, &profile)?;
        let binding = setup::binding(&scope.db)?
            .ok_or("Connect Hermes in Models & services before checking workers.")?;
        binding.verify()?;
        let root = scope.root.clone();
        drop(scope);
        inspect(&binding.exe, &root, check)
    })
    .await
    .map_err(|_| ERROR)?
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn isolated_worker_admission_if_requested() {
        let tests = concat!(
            include_str!("governance/admission.py"),
            "\n",
            include_str!("governance/tests.py")
        );
        if std::env::var_os("ATRIUM_KANBAN_SMOKE").is_none() {
            if std::env::var_os("GITHUB_ACTIONS").is_some() {
                assert!(std::process::Command::new("python")
                    .args(["-I", "-c", tests])
                    .status()
                    .unwrap()
                    .success());
            }
            return;
        }
        let exe = setup::candidate().unwrap();
        let base = std::env::temp_dir().join(format!("Atrium-governance-{}", uuid::Uuid::new_v4()));
        fs::create_dir(&base).unwrap();
        let test = paths::interpreter(&exe, &base)
            .unwrap()
            .arg(tests)
            .stderr(std::process::Stdio::inherit())
            .status()
            .unwrap();
        assert!(test.success());
        let root = base.join("atrium");
        let probe = inspect(&exe, &root, true).unwrap();
        let receipts = probe["receipts"].as_array().unwrap();
        assert_eq!(receipts.len(), 5);
        assert!(receipts.iter().all(|r| r["decision"] == "unavailable"
            && r["expected"].is_null()
            && r["observed"].is_null()));
        assert!(probe["loaded"].is_null());
        assert_eq!(probe, inspect(&exe, &root, false).unwrap());
        let other = inspect(&exe, &base.join("other"), false).unwrap();
        assert!(other["receipts"].as_array().unwrap().is_empty());
        fs::remove_dir_all(base).unwrap();
    }
}
