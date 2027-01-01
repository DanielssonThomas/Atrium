#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod browser;
mod loopback;
mod output;
mod pages;
mod placement;
mod runtime;
mod speech;
mod windows;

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
        .manage(speech::Speech::default())
        .manage(loopback::Monitor::default())
        .invoke_handler(tauri::generate_handler![
            lab_mode,
            place_views,
            runtime::inspect_runtime,
            runtime::memory_report,
            runtime::read_activity,
            runtime::forget_counts,
            loopback::start_output,
            loopback::stop_output,
            loopback::renew_output,
            speech::prepare_voice,
            speech::release_voice,
            speech::transcribe,
            runtime::clear_usage,
            runtime::configure_runtime,
            runtime::resume_session,
            runtime::restart_session,
            runtime::send_turn,
            runtime::resolve_turn,
            runtime::cancel_turn
        ])
        .run(tauri::generate_context!())
        .expect("start Atrium");
}
