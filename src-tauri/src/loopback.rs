use crate::{runtime::Result, trusted};
use std::{
    sync::{
        atomic::{AtomicBool, Ordering},
        Arc, Mutex,
    },
    thread::{self, JoinHandle},
    time::{Duration, Instant},
};
use tauri::{ipc::Channel, Manager, Webview};

#[derive(Default)]
pub struct Monitor(Mutex<Option<Tap>>);
struct Tap {
    id: String,
    renewed: Arc<Mutex<Instant>>,
    stop: Arc<AtomicBool>,
    worker: Option<JoinHandle<()>>,
}

impl Drop for Tap {
    fn drop(&mut self) {
        self.stop.store(true, Ordering::Release);
        if let Some(worker) = self.worker.take() {
            let _ = worker.join();
        }
    }
}
const UNAVAILABLE: &str = "Playback analysis unavailable.";
fn current(renewed: &Mutex<Instant>) -> bool {
    renewed
        .lock()
        .is_ok_and(|at| at.elapsed() < Duration::from_secs(4))
}

#[test]
fn abandoned_renderer_loses_capture() {
    assert!(current(&Mutex::new(Instant::now())));
    assert!(!current(&Mutex::new(
        Instant::now() - Duration::from_secs(5)
    )));
}
fn launch(id: String, updates: Channel<Option<[f32; 4]>>) -> Result<Tap> {
    let stop = Arc::new(AtomicBool::new(false));
    let renewed = Arc::new(Mutex::new(Instant::now()));
    let flag = stop.clone();
    let clock = renewed.clone();
    let worker = thread::Builder::new()
        .name("playback-bands".into())
        .spawn(move || {
            let result = crate::output::run(&flag, |bands| {
                current(&clock)
                    && !flag.load(Ordering::Acquire)
                    && updates.send(Some(bands)).is_ok()
            });
            if !flag.load(Ordering::Acquire) || result.is_err() {
                let _ = updates.send(None);
            }
        })
        .map_err(|_| UNAVAILABLE)?;
    Ok(Tap {
        id,
        renewed,
        stop,
        worker: Some(worker),
    })
}

#[tauri::command]
pub async fn start_output(
    webview: Webview,
    id: String,
    updates: Channel<Option<[f32; 4]>>,
) -> Result<()> {
    trusted(&webview)?;
    uuid::Uuid::parse_str(&id).map_err(|_| UNAVAILABLE)?;
    let state = webview.state::<Monitor>();
    let mut slot = state.0.lock().map_err(|_| UNAVAILABLE)?;
    drop(slot.take());
    *slot = Some(launch(id, updates)?);
    Ok(())
}
#[tauri::command]
pub async fn stop_output(webview: Webview, id: String) -> Result<()> {
    trusted(&webview)?;
    let state = webview.state::<Monitor>();
    let mut slot = state.0.lock().map_err(|_| UNAVAILABLE)?;
    if slot.as_ref().is_some_and(|tap| tap.id == id) {
        drop(slot.take());
    }
    Ok(())
}
#[tauri::command]
pub async fn renew_output(webview: Webview, id: String) -> Result<()> {
    trusted(&webview)?;
    let state = webview.state::<Monitor>();
    let slot = state.0.lock().map_err(|_| UNAVAILABLE)?;
    let tap = slot
        .as_ref()
        .filter(|tap| tap.id == id)
        .ok_or(UNAVAILABLE)?;
    if tap
        .worker
        .as_ref()
        .is_none_or(|worker| worker.is_finished())
        || !current(&tap.renewed)
    {
        return Err(UNAVAILABLE.into());
    }
    *tap.renewed.lock().map_err(|_| UNAVAILABLE)? = Instant::now();
    Ok(())
}
