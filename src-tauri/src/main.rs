#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod browser;
mod pages;
mod placement;
mod runtime;
mod windows;

use browser::BrowserPair;
use placement::Placement;
use std::sync::Mutex;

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
        .invoke_handler(tauri::generate_handler![
            lab_mode,
            place_views,
            runtime::inspect_runtime,
            runtime::clear_usage,
            runtime::configure_runtime,
            runtime::resume_session,
            runtime::send_turn,
            runtime::resolve_turn,
            runtime::cancel_turn
        ])
        .run(tauri::generate_context!())
        .expect("start Atrium");
}
