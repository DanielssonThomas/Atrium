#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod browser;
mod limits;
mod loopback;
mod output;
mod pages;
mod placement;
mod runtime;
mod speech;
mod visibility;
mod wake;
mod windows;
mod workspace;

use browser::BrowserPair;
use placement::Placement;
use std::sync::Mutex;

fn trusted(webview: &tauri::Webview) -> runtime::Result<()> {
    if webview.label() != "main" || lab_mode() {
        return Err("Use the trusted Atrium workspace.".into());
    }
    Ok(())
}

#[tauri::command]
fn lab_mode() -> bool {
    std::env::args_os().any(|arg| arg == "--lab")
}

#[tauri::command]
async fn place_views(
    webview: tauri::Webview,
    request: Placement,
    pair: tauri::State<'_, Mutex<BrowserPair>>,
) -> Result<(), String> {
    if !lab_mode() {
        return Err("Webview testing requires --lab".into());
    }
    pair.lock()
        .map_err(|_| "View state unavailable")?
        .place(webview, request)
}

fn main() {
    tauri::Builder::default()
        .manage(Mutex::new(BrowserPair::default()))
        .manage(runtime::Broker::default())
        .manage(workspace::Bridge::default())
        .manage(browser::dock::Dock::default())
        .manage(speech::Speech::default())
        .manage(wake::Wake::default())
        .manage(loopback::Monitor::default())
        .invoke_handler(tauri::generate_handler![
            lab_mode,
            browser::dock::workspace_browsers,
            workspace::workspace_connect,
            workspace::workspace_disconnect,
            workspace::workspace_reply,
            place_views,
            visibility::window_exposed,
            runtime::install_hermes,
            runtime::inspect_runtime,
            runtime::server::locate_server,
            runtime::server::start_server,
            runtime::server::stop_server,
            runtime::local::start_local,
            runtime::local::stop_local,
            runtime::residency::loaded_models,
            runtime::subscription::subscription_models,
            runtime::subscription::sign_in_chatgpt,
            runtime::server::owns_server,
            runtime::server::import::register_model,
            runtime::set_preference_sharing,
            runtime::memory_report,
            runtime::kanban::board_check,
            runtime::connectors::inspect_connector,
            runtime::governance::worker_governance,
            runtime::read_activity,
            runtime::forget_counts,
            loopback::start_output,
            loopback::stop_output,
            loopback::renew_output,
            speech::prepare_voice,
            speech::release_voice,
            speech::transcribe,
            wake::start_wake,
            wake::stop_wake,
            wake::wake_frame,
            wake::reveal_workspace,
            limits::broker::live_rehearsal,
            limits::read_limits,
            limits::save_limits,
            runtime::clear_usage,
            runtime::configure_runtime,
            runtime::resume_session,
            runtime::reasoning,
            runtime::conversations,
            runtime::reopen_session,
            runtime::read_skills,
            runtime::restart_session,
            runtime::compression_policy,
            runtime::migration::stage_profile,
            runtime::send_turn,
            runtime::resolve_turn,
            runtime::cancel_turn
        ])
        .run(tauri::generate_context!())
        .expect("start Atrium");
}
