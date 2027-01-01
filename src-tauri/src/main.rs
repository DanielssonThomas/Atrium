#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod browser;
mod pages;
mod placement;
mod windows;

use browser::BrowserPair;
use placement::Placement;
use std::sync::Mutex;

#[tauri::command]
async fn place_views(
    webview: tauri::Webview,
    request: Placement,
    pair: tauri::State<'_, Mutex<BrowserPair>>,
) -> Result<(), String> {
    pair.lock()
        .map_err(|_| "View state unavailable")?
        .place(webview, request)
}

fn main() {
    tauri::Builder::default()
        .manage(Mutex::new(BrowserPair::default()))
        .invoke_handler(tauri::generate_handler![place_views])
        .run(tauri::generate_context!())
        .expect("start Atrium WebView2 lab");
}
