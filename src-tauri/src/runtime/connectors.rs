//! Account review is separate from model discovery. The renderer cannot choose
//! an endpoint, a file, a tool or a profile home. No credentials cross the IPC.
use super::{launch, local::paths, scope::access, setup, Result};
use serde::{Deserialize, Serialize};
use std::io::Write;
use std::path::Path;
use std::process::Stdio;
use tauri::Webview;

const ERROR: &str = "Connector access could not be verified. Reconnect in Hermes.";
const MISSING: &str = "Connect this profile to a supported Hermes installation first.";

#[derive(Deserialize, Serialize)]
#[serde(tag = "action", rename_all = "lowercase", deny_unknown_fields)]
pub enum Request {
    Inspect {},
    Hosted {},
    Connect { revision: String },
    Today { revision: String, account: String },
    Read { revision: String, account: String },
}

#[derive(Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
struct Account {
    label: String,
    connector: String,
    status: String,
}

#[derive(Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
struct Event {
    title: String,
    busy: bool,
    start: u64,
    end: u64,
    all_day: bool,
}

#[derive(Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
struct Day {
    events: Vec<Event>,
    start: u64,
    end: u64,
    partial: bool,
}

#[derive(Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
pub struct Report {
    today: Option<Day>,
    checked: u64,
    skill: bool,
    grant: Option<String>,
    expiry: Option<u64>,
    revision: Option<String>,
    account: Option<String>,
    card: Option<String>,
    hosted: Option<Vec<Account>>,
}

fn review(exe: &Path, home: &Path, request: Request) -> Result<Report> {
    let project = paths::installation(exe)
        .ok_or(MISSING)?
        .join("hermes-agent");
    let payload = serde_json::to_vec(&request).map_err(|_| ERROR)?;
    if payload.len() > 1024 {
        return Err(ERROR.into());
    }
    let mut child = paths::interpreter(exe, home)?
        .arg(include_str!("connectors/review.py"))
        .arg(project)
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .spawn()
        .map_err(|_| ERROR)?;
    child
        .stdin
        .take()
        .ok_or(ERROR)?
        .write_all(&payload)
        .map_err(|_| ERROR)?;
    let output = child.wait_with_output().map_err(|_| ERROR)?;
    if !output.status.success() || output.stdout.len() > 65536 {
        return Err(ERROR.into());
    }
    serde_json::from_slice(&output.stdout).map_err(|_| ERROR.into())
}

#[tauri::command]
pub async fn inspect_connector(
    webview: Webview,
    profile: String,
    request: Request,
) -> Result<Report> {
    tauri::async_runtime::spawn_blocking(move || {
        let scope = access(&webview, &profile)?;
        let binding = setup::binding(&scope.db)?.ok_or(MISSING)?;
        binding.verify()?;
        let home = launch::home(&binding, &scope.root)?;
        drop(scope);
        review(&binding.exe, &home, request)
    })
    .await
    .map_err(|_| ERROR)?
}

#[cfg(test)]
mod tests;
