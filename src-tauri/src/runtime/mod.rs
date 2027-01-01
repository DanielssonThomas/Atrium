mod catalog;
pub mod connectors;
#[cfg(test)]
mod gateway_fixture;
#[cfg(test)]
mod gateway_tests;
pub mod governance;
mod journal;
pub mod kanban;
mod launch;
pub mod local;
mod measurements;
mod memory;
pub mod migration;
mod ollama;
mod protocol;
mod recovery;
pub mod residency;
mod scope;
pub mod server;
mod session;
mod setup;
mod socket;
pub mod subscription;
#[cfg(test)]
mod tests;
mod turn;
pub mod wire;

use scope::access;
pub use scope::Broker;
use session::Session;
use tauri::{ipc::Channel, Manager, Webview};
use wire::{Progress, Setup, Snapshot};

pub type Result<T> = std::result::Result<T, String>;
#[tauri::command]
pub async fn forget_counts(webview: Webview, profile: String) -> Result<()> {
    tauri::async_runtime::spawn_blocking(move || access(&webview, &profile)?.db.forget_counts())
        .await
        .map_err(|_| "Could not clear observed counts.")?
}
#[tauri::command]
pub async fn read_activity(webview: Webview, profile: String) -> Result<wire::Activity> {
    tauri::async_runtime::spawn_blocking(move || {
        let scope = access(&webview, &profile)?;
        Ok(wire::Activity {
            days: scope.db.activity()?,
            routes: scope.db.routes()?,
        })
    })
    .await
    .map_err(|_| "Activity unavailable.")?
}
#[tauri::command]
pub async fn set_preference_sharing(
    webview: Webview,
    profile: String,
    expected: String,
    enabled: bool,
) -> Result<()> {
    tauri::async_runtime::spawn_blocking(move || {
        memory::set_sharing(&access(&webview, &profile)?, &expected, enabled)
    })
    .await
    .map_err(|_| "Preference update interrupted. Reopen Memory to check.")?
}

#[tauri::command]
pub async fn memory_report(webview: Webview, profile: String) -> Result<wire::MemoryReport> {
    tauri::async_runtime::spawn_blocking(move || memory::read(&access(&webview, &profile)?))
        .await
        .map_err(|_| "Memory inspection interrupted.")?
}

#[tauri::command]
pub async fn install_hermes(webview: Webview) -> Result<()> {
    crate::trusted(&webview)?;
    tauri::async_runtime::spawn_blocking(move || {
        let _idle = scope::idle_for_shutdown(&webview)?;
        setup::installer::run()
    })
    .await
    .map_err(|_| "Hermes installation interrupted. Refresh to check progress.")?
}

#[tauri::command]
pub async fn inspect_runtime(webview: Webview, profile: String) -> Result<Setup> {
    tauri::async_runtime::spawn_blocking(move || {
        let a = access(&webview, &profile)?;
        setup::inspect(&a.db, &a.root)
    })
    .await
    .map_err(|_| "Discovery interrupted.")?
}

#[tauri::command]
pub async fn clear_usage(
    webview: Webview,
    profile: String,
    filter: Option<wire::RouteFilter>,
) -> Result<wire::Usage> {
    tauri::async_runtime::spawn_blocking(move || {
        let scope = access(&webview, &profile)?;
        match filter {
            Some(f) => scope.db.clear_matching(&f),
            None => scope.db.clear_usage(),
        }
    })
    .await
    .map_err(|_| "Could not clear usage.")?
}

#[tauri::command]
pub async fn configure_runtime(
    webview: Webview,
    profile: String,
    launcher: String,
    provider: wire::Provider,
    model: String,
    automatic: bool,
) -> Result<()> {
    tauri::async_runtime::spawn_blocking(move || {
        let a = access(&webview, &profile)?;
        setup::configure(&a.db, &a.root, provider, launcher, model, automatic)
    })
    .await
    .map_err(|_| "Setup interrupted.")?
}

#[tauri::command]
pub async fn read_skills(
    webview: Webview,
    profile: String,
    expected: String,
) -> Result<Vec<String>> {
    tauri::async_runtime::spawn_blocking(move || {
        let a = access(&webview, &profile)?;
        let state = webview.state::<Broker>().viewer(&profile)?;
        let mut slot = state.session.try_lock().map_err(|_| "Session is busy.")?;
        slot.as_mut()
            .ok_or("Reconnect to discover skills.")?
            .skill_names(&a.db, &expected)
    })
    .await
    .map_err(|_| "Skills unavailable.")?
}
#[tauri::command]
pub async fn conversations(webview: Webview, profile: String) -> Result<Vec<wire::Archived>> {
    tauri::async_runtime::spawn_blocking(move || access(&webview, &profile)?.db.conversations())
        .await
        .map_err(|_| "Conversation history unavailable.")?
}
#[tauri::command]
pub async fn reopen_session(
    webview: Webview,
    profile: String,
    expected: String,
    target: String,
) -> Result<Snapshot> {
    tauri::async_runtime::spawn_blocking(move || {
        let a = access(&webview, &profile)?;
        let state = webview.state::<Broker>().viewer(&profile)?;
        let mut slot = state.session.try_lock().map_err(|_| "Session is busy.")?;
        let view = slot
            .as_mut()
            .ok_or("Reconnect before reopening a conversation.")?;
        view.reopen(&a.root, &a.db, &expected, &target)
    })
    .await
    .map_err(|_| "Reconnect to check the active conversation.")?
}
#[tauri::command]
pub async fn compression_policy(
    webview: Webview,
    profile: String,
    expected: String,
    percent: Option<u8>,
    previous: Option<f64>,
) -> Result<wire::Compression> {
    tauri::async_runtime::spawn_blocking(move || {
        let a = access(&webview, &profile)?;
        let state = webview.state::<Broker>().viewer(&profile)?;
        let mut slot = state.session.try_lock().map_err(|_| "Session is busy.")?;
        let view = slot
            .as_mut()
            .ok_or("Reconnect before editing compression.")?;
        view.compression(&a.root, &a.db, &expected, percent, previous)
    })
    .await
    .map_err(|_| "Reconnect to check compression settings.")?
}

#[tauri::command]
pub async fn restart_session(
    webview: Webview,
    profile: String,
    expected: String,
    model: Option<String>,
    provider: Option<wire::Provider>,
    handoff: Option<String>,
) -> Result<Snapshot> {
    tauri::async_runtime::spawn_blocking(move || {
        let access = access(&webview, &profile)?;
        let state = webview.state::<Broker>().viewer(&profile)?;
        let mut slot = state.session.try_lock().map_err(|_| "Session is busy.")?;
        let mut view = slot
            .take()
            .ok_or("Reconnect before starting a new conversation.")?;
        let snapshot = if let Some(note) = handoff {
            if model.is_some() || provider.is_some() {
                return Err(protocol::MISMATCH.into());
            }
            view.renew(&access.db, &expected, &note)?
        } else if let Some(model) = model {
            let provider = provider.unwrap_or(wire::Provider::Ollama);
            provider.validate(&access.root, &model)?;
            view.switch_model(&access.root, &access.db, &expected, &model, provider)?
        } else {
            view.restart(&access.db, &expected)?
        };
        *slot = Some(view);
        Ok(snapshot)
    })
    .await
    .map_err(|_| "Reconnect to check the current conversation.")?
}

#[tauri::command]
pub async fn reasoning(
    webview: Webview,
    profile: String,
    expected: String,
    effort: Option<String>,
) -> Result<wire::Reasoning> {
    tauri::async_runtime::spawn_blocking(move || {
        let a = access(&webview, &profile)?;
        let b = setup::binding(&a.db)?.ok_or(protocol::MISMATCH)?;
        let levels = session::effort::levels(&a.root, &b)?;
        let state = webview.state::<Broker>().viewer(&profile)?;
        let mut slot = state.session.try_lock().map_err(|_| "Session is busy.")?;
        let view = slot
            .as_mut()
            .ok_or("Reconnect before reviewing reasoning.")?;
        if view.id != expected || a.db.get("session")?.as_deref() != Some(&expected) {
            return Err("The conversation changed. Reopen model settings.".into());
        }
        view.reasoning(&a.db, &b, levels, effort.as_deref())
    })
    .await
    .map_err(|_| "Reconnect to check reasoning.")?
}
#[tauri::command]
pub async fn resume_session(webview: Webview, profile: String) -> Result<Snapshot> {
    tauri::async_runtime::spawn_blocking(move || {
        let access = access(&webview, &profile)?;
        let state = webview.state::<Broker>().viewer(&profile)?;
        let mut slot = state.session.try_lock().map_err(|_| "Session is busy.")?;
        let b = setup::binding(&access.db)?.ok_or("Review local setup before connecting.")?;
        let (view, snapshot) = match slot.take() {
            Some(mut v) if access.db.get("session")?.as_deref() == Some(&v.id) => {
                let snapshot = v.refresh(&access.db)?;
                (v, snapshot)
            }
            _ => Session::connect(&access.root, &b, &access.db)?,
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
    profile: String,
    operation: String,
    session: String,
    draft: turn::Draft,
    guidance: String,
    updates: Channel<Progress>,
) -> Result<Snapshot> {
    tauri::async_runtime::spawn_blocking(move || {
        let access = access(&webview, &profile)?;
        let state = webview.state::<Broker>().viewer(&profile)?;
        let mut slot = state.session.try_lock().map_err(|_| "Session is busy.")?;
        let mut view = slot.take().ok_or("Reconnect before sending.")?;
        let snapshot = view.dispatch(
            &access.root,
            &access.db,
            turn::Turn {
                operation,
                session,
                text: draft.text,
                png: draft.png,
                guidance,
                preferences: None,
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
pub async fn resolve_turn(webview: Webview, profile: String, recovery: String) -> Result<Snapshot> {
    tauri::async_runtime::spawn_blocking(move || {
        let access = access(&webview, &profile)?;
        let state = webview.state::<Broker>().viewer(&profile)?;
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
pub async fn cancel_turn(
    webview: Webview,
    profile: String,
    operation: String,
    recovered: bool,
) -> Result<()> {
    crate::trusted(&webview)?;
    tauri::async_runtime::spawn_blocking(move || {
        let state = webview.state::<Broker>().viewer(&profile)?;
        // A live send owns the socket. Hand it the requested operation rather than racing its reader.
        if !recovered {
            *state.stop.lock().map_err(|_| "Cancellation unavailable.")? = Some(operation);
            return Ok(());
        }
        let access = access(&webview, &profile)?;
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
