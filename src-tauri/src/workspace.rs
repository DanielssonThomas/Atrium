//! Dedicated, inherited stdio only. The client cannot connect to a running
//! desktop by guessing a port or a profile. Only the trusted main view may
//! issue replies, and only for its current renderer and one-use request ID.
mod stdio;

use serde_json::{json, Value};
use std::sync::{mpsc, Arc, Mutex};
use std::time::{Duration, SystemTime, UNIX_EPOCH};
use tauri::{ipc::Channel, State, Webview};

type Result<T> = std::result::Result<T, String>;
const UNAVAILABLE: &str = "Workspace tools unavailable.";
const WAIT: Duration = Duration::from_secs(3);

struct Renderer {
    binding: String,
    channel: Channel<Value>,
    waiting: Option<(String, mpsc::Sender<Value>)>,
}
#[derive(Default)]
struct Link {
    started: bool,
    closed: bool,
    renderer: Option<Renderer>,
}
#[derive(Default, Clone)]
pub struct Bridge(Arc<Mutex<Link>>);

impl Bridge {
    fn request(&self, name: &str, args: &Value) -> Option<Value> {
        let (send, recv) = mpsc::channel();
        let id = uuid::Uuid::new_v4().to_string();
        let channel = {
            let mut link = self.0.lock().ok()?;
            let renderer = link.renderer.as_mut()?;
            renderer.waiting = Some((id.clone(), send));
            renderer.channel.clone()
        };
        let deadline =
            (SystemTime::now().duration_since(UNIX_EPOCH).ok()? + WAIT).as_millis() as u64;
        channel
            .send(json!({"id":id,"name":name,"args":args,"deadline":deadline}))
            .ok()?;
        recv.recv_timeout(WAIT).ok()
    }
    fn detach(&self, binding: &str) -> Result<()> {
        let mut link = self.0.lock().map_err(|_| UNAVAILABLE)?;
        if link.renderer.as_ref().is_some_and(|r| r.binding == binding) {
            link.renderer = None;
        }
        Ok(())
    }
    fn complete(&self, binding: &str, id: &str, result: Value) -> Result<()> {
        let mut link = self.0.lock().map_err(|_| UNAVAILABLE)?;
        let r = link
            .renderer
            .as_mut()
            .filter(|r| r.binding == binding)
            .ok_or(UNAVAILABLE)?;
        if r.waiting.as_ref().is_none_or(|(ticket, _)| ticket != id) {
            return Err(UNAVAILABLE.into());
        }
        let (_, reply) = r.waiting.take().ok_or(UNAVAILABLE)?;
        reply.send(result).map_err(|_| UNAVAILABLE.into())
    }
}

#[tauri::command]
pub async fn workspace_connect(
    dock: State<'_, crate::browser::dock::Dock>,
    webview: Webview,
    bridge: State<'_, Bridge>,
    profile: String,
    binding: String,
    tools: Vec<Value>,
    channel: Channel<Value>,
) -> Result<bool> {
    crate::trusted(&webview)?;
    let mut args = std::env::args_os().skip(1);
    if args.next().as_deref() != Some(std::ffi::OsStr::new("--workspace-mcp")) {
        return Ok(false);
    }
    let Some(owner) = args.next().and_then(|s| s.into_string().ok()) else {
        return Ok(false);
    };
    if args.next().is_some() {
        return Ok(false);
    }
    dock.reset(&binding, &profile)?;
    let mut link = bridge.0.lock().map_err(|_| UNAVAILABLE)?;
    if link.closed {
        return Ok(false);
    }
    if !link.started {
        let service = bridge.inner().clone();
        let owner = owner.clone();
        std::thread::Builder::new()
            .name("workspace-mcp".into())
            .spawn(move || {
                stdio::run(&service, &owner, &tools);
                let renderer = service.0.lock().ok().and_then(|mut link| {
                    link.closed = true;
                    link.renderer.take()
                });
                if let Some(renderer) = renderer {
                    let _ = renderer.channel.send(json!({"closed":true}));
                }
            })
            .map_err(|_| UNAVAILABLE)?;
        link.started = true;
    }
    link.renderer = (owner == profile).then_some(Renderer {
        binding,
        channel,
        waiting: None,
    });
    Ok(link.renderer.is_some())
}

#[tauri::command]
pub async fn workspace_disconnect(
    dock: State<'_, crate::browser::dock::Dock>,
    webview: Webview,
    bridge: State<'_, Bridge>,
    binding: String,
) -> Result<()> {
    crate::trusted(&webview)?;
    dock.detach(&binding)?;
    bridge.detach(&binding)
}

#[tauri::command]
pub fn workspace_reply(
    webview: Webview,
    bridge: State<'_, Bridge>,
    binding: String,
    id: String,
    result: Value,
) -> Result<()> {
    crate::trusted(&webview)?;
    bridge.complete(&binding, &id, result)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn replies_belong_to_one_request_and_one_renderer() {
        let bridge = Bridge::default();
        let (tx, rx) = mpsc::channel();
        bridge.0.lock().unwrap().renderer = Some(Renderer {
            binding: "current".into(),
            channel: Channel::new(|_| Ok(())),
            waiting: Some(("once".into(), tx)),
        });
        bridge.detach("previous").unwrap();
        assert!(bridge.complete("previous", "once", json!("stale")).is_err());
        assert!(bridge.complete("current", "wrong", json!("stale")).is_err());
        assert!(rx.try_recv().is_err());
        bridge.complete("current", "once", json!("ok")).unwrap();
        assert_eq!(rx.recv().unwrap(), "ok");
        assert!(bridge.complete("current", "once", json!("replay")).is_err());
    }
}
