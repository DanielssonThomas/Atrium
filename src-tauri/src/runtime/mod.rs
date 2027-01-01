#[cfg(test)]
mod gateway_tests;
mod journal;
mod launch;
mod measurements;
mod ollama;
mod protocol;
mod recovery;
mod session;
mod setup;
mod socket;
#[cfg(test)]
mod tests;
mod turn;
pub mod wire;

use journal::Journal;
use session::Session;
use std::{
    fs::{self, File},
    path::PathBuf,
    sync::Mutex,
};
use tauri::{ipc::Channel, Manager, Webview};
use wire::{Progress, Setup, Snapshot};

pub type Result<T> = std::result::Result<T, String>;
#[derive(Default)]
pub struct Broker {
    session: Mutex<Option<Session>>,
    stop: Mutex<Option<String>>,
}
struct Access {
    _lease: File,
    root: PathBuf,
    db: Journal,
}
fn access(webview: &Webview) -> Result<Access> {
    if webview.label() != "main" || crate::lab_mode() {
        return Err("Use the trusted Atrium workspace.".into());
    }
    let root = webview
        .path()
        .app_local_data_dir()
        .map_err(|_| "No local data directory.")?
        .join("atrium");
    fs::create_dir_all(&root).map_err(|_| "Unable to create local Atrium storage.")?;
    let lease = File::options()
        .create(true)
        .truncate(false)
        .write(true)
        .open(root.join("viewer.lock"))
        .map_err(|_| "Local storage is unavailable.")?;
    lease
        .try_lock()
        .map_err(|_| "Another Atrium window is connecting or sending. Reconnect shortly.")?;
    let db = Journal::open(&root.join("operations.sqlite3"))?;
    Ok(Access {
        root,
        _lease: lease,
        db,
    })
}

#[tauri::command]
pub async fn inspect_runtime(webview: Webview) -> Result<Setup> {
    tauri::async_runtime::spawn_blocking(move || setup::inspect(&access(&webview)?.db))
        .await
        .map_err(|_| "Discovery interrupted.")?
}

#[tauri::command]
pub async fn clear_usage(webview: Webview) -> Result<wire::Usage> {
    tauri::async_runtime::spawn_blocking(move || access(&webview)?.db.clear_usage())
        .await
        .map_err(|_| "Could not clear usage.")?
}

#[tauri::command]
pub async fn configure_runtime(
    webview: Webview,
    launcher: String,
    model: String,
    automatic: bool,
) -> Result<()> {
    tauri::async_runtime::spawn_blocking(move || {
        setup::configure(&access(&webview)?.db, launcher, model, automatic)
    })
    .await
    .map_err(|_| "Setup interrupted.")?
}

#[tauri::command]
pub async fn resume_session(webview: Webview) -> Result<Snapshot> {
    tauri::async_runtime::spawn_blocking(move || {
        let access = access(&webview)?;
        let state = webview.state::<Broker>();
        let mut slot = state.session.try_lock().map_err(|_| "Session is busy.")?;
        let b = setup::binding(&access.db)?.ok_or("Review local setup before connecting.")?;
        let (view, snapshot) = match slot.take() {
            Some(mut v) => {
                let snapshot = v.refresh(&access.db)?;
                (v, snapshot)
            }
            None => Session::connect(&access.root, &b, &access.db)?,
        };
        *slot = Some(view);
        Ok(snapshot)
    })
    .await
    .map_err(|_| "Connection interrupted.")?
}

#[tauri::command]
pub async fn send_turn(
    webview: Webview,
    operation: String,
    session: String,
    text: String,
    updates: Channel<Progress>,
) -> Result<Snapshot> {
    tauri::async_runtime::spawn_blocking(move || {
        let access = access(&webview)?;
        let state = webview.state::<Broker>();
        let mut slot = state.session.try_lock().map_err(|_| "Session is busy.")?;
        let mut view = slot.take().ok_or("Reconnect before sending.")?;
        let snapshot = view.dispatch(
            &access.db,
            turn::Turn {
                operation,
                session,
                text,
                updates,
            },
            &state.stop,
        )?;
        *slot = Some(view);
        Ok(snapshot)
    })
    .await
    .map_err(|_| "Check the original turn before continuing.")?
}

#[tauri::command]
pub async fn resolve_turn(webview: Webview, recovery: String) -> Result<Snapshot> {
    tauri::async_runtime::spawn_blocking(move || {
        let access = access(&webview)?;
        let state = webview.state::<Broker>();
        let mut slot = state.session.try_lock().map_err(|_| "Session is busy.")?;
        let mut view = slot
            .take()
            .ok_or("Reconnect to review the original operation.")?;
        let snapshot = view.resolve(&access.db, &recovery)?;
        *slot = Some(view);
        Ok(snapshot)
    })
    .await
    .map_err(|_| "Reconnect to check the original operation.")?
}

#[tauri::command]
pub async fn cancel_turn(webview: Webview, operation: String, recovered: bool) -> Result<()> {
    if webview.label() != "main" || crate::lab_mode() {
        return Err("Trusted workspace required.".into());
    }
    tauri::async_runtime::spawn_blocking(move || {
        let state = webview.state::<Broker>();
        // A live send owns the socket. Hand it the requested operation rather than racing its reader.
        if !recovered {
            *state.stop.lock().map_err(|_| "Cancellation unavailable.")? = Some(operation);
            return Ok(());
        }
        let access = access(&webview)?;
        let mut slot = state
            .session
            .try_lock()
            .map_err(|_| "Session is busy. Retry Stop shortly.")?;
        let view = slot
            .as_mut()
            .ok_or("Reconnect before stopping this turn.")?;
        view.stop_pending(&access.db, &operation)
    })
    .await
    .map_err(|_| "Cancellation interrupted.")?
}
