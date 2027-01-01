mod detector;
mod gate;
#[cfg(test)]
mod tests;

use crate::{runtime::Result, trusted};
use detector::Detector;
use std::sync::Mutex;
use tauri::{Manager, Webview};

const LOST: &str = "Wake session closed. Enable wake again.";
#[derive(Default)]
pub struct Wake(Mutex<Option<(String, Detector)>>);

async fn access<T: Send + 'static>(
    webview: Webview,
    run: impl FnOnce(&mut Option<(String, Detector)>) -> Result<T> + Send + 'static,
) -> Result<T> {
    trusted(&webview)?;
    tauri::async_runtime::spawn_blocking(move || {
        let state = webview.state::<Wake>();
        let mut active = state.0.lock().map_err(|_| LOST)?;
        run(&mut active)
    })
    .await
    .map_err(|_| LOST)?
}

#[tauri::command]
pub async fn start_wake(webview: Webview, id: String, phrase: String) -> Result<()> {
    uuid::Uuid::parse_str(&id).map_err(|_| LOST)?;
    access(webview, move |active| {
        *active = None;
        let exe = std::env::current_exe().map_err(|_| LOST)?;
        let root = exe.parent().ok_or(LOST)?.join("models/wake");
        *active = Some((id, Detector::open(&root, &phrase)?));
        Ok(())
    })
    .await
}

#[tauri::command]
pub async fn stop_wake(webview: Webview, id: String) -> Result<()> {
    access(webview, move |active| {
        if active.as_ref().is_some_and(|(key, _)| key == &id) {
            *active = None;
        }
        Ok(())
    })
    .await
}

#[tauri::command]
pub async fn wake_frame(
    webview: Webview,
    id: String,
    mut samples: Vec<i16>,
) -> Result<Option<u16>> {
    if samples.len() != 1024 {
        return Err(LOST.into());
    }
    access(webview, move |active| {
        let (_, detector) = active.as_mut().filter(|(key, _)| key == &id).ok_or(LOST)?;
        let hit = detector.feed(&samples);
        samples.fill(0);
        Ok(hit)
    })
    .await
}

#[tauri::command]
pub async fn reveal_workspace(webview: Webview) -> Result<()> {
    trusted(&webview)?;
    let window = webview.window();
    window.show().map_err(|_| LOST)?;
    window.unminimize().map_err(|_| LOST)?;
    window.set_focus().map_err(|_| LOST)?;
    Ok(())
}
