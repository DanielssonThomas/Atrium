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
    Start {
        previous: Option<String>,
        revision: Option<String>,
    },
    Cancel {
        operation: String,
        attempt: u64,
    },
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
    #[serde(skip_deserializing)]
    approved_at: Option<u64>,
    #[serde(skip_deserializing)]
    revision: Option<String>,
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
        "approvals.db",
        "approvals.db-journal",
        "approvals.db-wal",
        "approvals.db-shm",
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

// Record only the explicit owner decision. The revision is a local reference,
// never an instruction or an additional permission for the Hermes worker.
fn approvals(home: &Path) -> Result<rusqlite::Connection> {
    let db = rusqlite::Connection::open(home.join("approvals.db")).map_err(|_| ERROR)?;
    db.execute_batch(
        "CREATE TABLE IF NOT EXISTS approvals (
        operation TEXT PRIMARY KEY, approved_at INTEGER NOT NULL, revision TEXT
    )",
    )
    .map_err(|_| ERROR)?;
    Ok(db)
}

fn approve(home: &Path, operation: &str, revision: Option<String>) -> Result<()> {
    if revision
        .as_ref()
        .is_some_and(|sha| sha.len() != 40 || !sha.bytes().all(|b| b.is_ascii_hexdigit()))
    {
        return Err(ERROR.into());
    }
    approvals(home)?
        .execute(
            "INSERT INTO approvals VALUES (?,unixepoch(),?)",
            rusqlite::params![operation, revision],
        )
        .map_err(|_| ERROR)?;
    Ok(())
}

fn run(exe: &Path, home: &Path, request: Request) -> Result<Option<Check>> {
    let _guard = guard(home)?;
    let (action, previous, attempt, revision) = match request {
        Request::Status => ("status", String::new(), String::new(), None),
        Request::Start { previous, revision } => (
            "start",
            previous.unwrap_or_default(),
            String::new(),
            revision,
        ),
        Request::Cancel { operation, attempt } => ("cancel", operation, attempt.to_string(), None),
    };
    if !previous.is_empty() && uuid::Uuid::parse_str(&previous).is_err() {
        return Err(ERROR.into());
    }
    let project = paths::installation(exe)
        .ok_or(MISSING)?
        .join("hermes-agent");
    // A worker reports its first heartbeat, then continues on its own even if
    // this process exits. No inherited UI streams, sockets, or execution input.
    let operation = uuid::Uuid::new_v4().to_string();
    if action == "start" {
        approve(home, &operation, revision)?;
    }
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
        .arg(&operation)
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
    use rusqlite::OptionalExtension;
    let mut check: Option<Check> = serde_json::from_str(&reply).map_err(|_| ERROR)?;
    if let Some(item) = &mut check {
        if action == "start" && item.operation != operation {
            return Err(ERROR.into());
        }
        if home.join("approvals.db").exists() {
            if let Some((approved, revision)) = approvals(home)?
                .query_row(
                    "SELECT approved_at, revision FROM approvals WHERE operation=?",
                    [&item.operation],
                    |row| Ok((row.get(0)?, row.get(1)?)),
                )
                .optional()
                .map_err(|_| ERROR)?
            {
                item.approved_at = Some(approved);
                item.revision = revision;
            }
        }
    }
    Ok(check)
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
