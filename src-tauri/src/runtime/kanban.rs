//! The only accepted payload is a fixed, finite Kanban continuity check.
//! Never forward free-form instructions, executable paths, or model choices.
use super::{local::paths, scope::access, setup, Result};
use serde::{Deserialize, Serialize};
use std::fs::{self, File};
use std::io::{BufRead, BufReader, Read};
use std::path::Path;
use std::process::Stdio;
use tauri::Webview;

const ERROR: &str =
    "Board unavailable. Refresh Activity to check the original task before approving another.";
const MISSING: &str = "Connect a supported Hermes installation before running a board check.";

#[derive(Deserialize)]
#[serde(tag = "action", rename_all = "lowercase", deny_unknown_fields)]
pub enum Request {
    Status,
    Start { previous: Option<String> },
    Cancel { operation: String, attempt: u64 },
}

#[derive(Deserialize, Serialize, PartialEq, Debug)]
#[serde(rename_all = "lowercase")]
enum Phase {
    Checking,
    Working,
    Stale,
    Blocked,
    Cancelled,
    Completed,
}

#[derive(Deserialize, Serialize)]
pub struct Check {
    operation: String,
    task: String,
    phase: Phase,
    attempt: Option<u64>,
    worker: Option<u32>,
    heartbeat: Option<u64>,
    ended: Option<u64>,
    samples: u32,
}

fn guard(home: &Path) -> Result<File> {
    let parent = home.parent().ok_or(ERROR)?;
    fs::create_dir_all(home).map_err(|_| ERROR)?;
    let physical = parent
        .canonicalize()
        .map_err(|_| ERROR)?
        .join("check-board");
    if home.canonicalize().map_err(|_| ERROR)? != physical {
        return Err(ERROR.into());
    }
    for name in [
        "board.lock",
        "kanban.db",
        "kanban.db-wal",
        "kanban.db-shm",
        "kanban.db.init.lock",
    ] {
        let path = home.join(name);
        if path.symlink_metadata().is_ok()
            && path.canonicalize().map_err(|_| ERROR)? != physical.join(name)
        {
            return Err(ERROR.into());
        }
    }
    let file = File::options()
        .create(true)
        .truncate(false)
        .write(true)
        .open(home.join("board.lock"))
        .map_err(|_| ERROR)?;
    file.try_lock()
        .map_err(|_| "Another board check is being reviewed. Refresh Activity.")?;
    Ok(file)
}

fn run(exe: &Path, home: &Path, request: Request) -> Result<Option<Check>> {
    let _guard = guard(home)?;
    let (action, previous, attempt) = match request {
        Request::Status => ("status", String::new(), String::new()),
        Request::Start { previous } => ("start", previous.unwrap_or_default(), String::new()),
        Request::Cancel { operation, attempt } => ("cancel", operation, attempt.to_string()),
    };
    if !previous.is_empty() && uuid::Uuid::parse_str(&previous).is_err() {
        return Err(ERROR.into());
    }
    let project = paths::installation(exe)
        .ok_or(MISSING)?
        .join("hermes-agent");
    // A worker reports its first heartbeat, then continues on its own even if
    // this process exits. No inherited UI streams, sockets, or execution input.
    let mut child = paths::interpreter(exe, home)?
        .arg(concat!(
            include_str!("governance/admission.py"),
            "\n",
            include_str!("kanban/check.py")
        ))
        .arg(project)
        .arg(action)
        .arg(previous)
        .arg(attempt)
        .arg(uuid::Uuid::new_v4().to_string())
        .stdout(Stdio::piped())
        .spawn()
        .map_err(|_| ERROR)?;
    let pipe = child.stdout.take().ok_or(ERROR)?;
    let mut reply = String::new();
    BufReader::new(pipe.take(2048))
        .read_line(&mut reply)
        .map_err(|_| ERROR)?;
    if action != "start" && !child.wait().map_err(|_| ERROR)?.success() {
        return Err(ERROR.into());
    }
    serde_json::from_str(&reply).map_err(|_| ERROR.into())
}

#[tauri::command]
pub async fn board_check(
    webview: Webview,
    profile: String,
    request: Request,
) -> Result<Option<Check>> {
    tauri::async_runtime::spawn_blocking(move || {
        let scope = access(&webview, &profile)?;
        let home = scope.root.join("check-board");
        if matches!(request, Request::Status) && !home.exists() {
            return Ok(None);
        }
        let binding = setup::binding(&scope.db)?.ok_or(MISSING)?;
        binding.verify()?;
        drop(scope);
        run(&binding.exe, &home, request)
    })
    .await
    .map_err(|_| ERROR)?
}

#[cfg(test)]
mod tests;
