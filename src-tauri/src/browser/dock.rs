//! Trusted workspace slots own the children. Repositioning only changes HWND bounds.
use super::{
    message,
    policy::{self, Observation},
    Pages,
};
use crate::runtime::Result;
use serde::{Deserialize, Serialize};
use std::sync::{atomic::Ordering::SeqCst, Arc, Mutex};
use tauri::{
    webview::{NewWindowResponse, WebviewBuilder},
    LogicalPosition, LogicalSize, Manager, Url, Webview, WebviewUrl,
};
const FAILED: &str = "Browser unavailable. Close the page and retry.";
#[derive(Clone, Copy, Serialize, Deserialize)]
pub struct BoxPx {
    x: f64,
    y: f64,
    width: f64,
    height: f64,
}
impl BoxPx {
    fn valid(self, w: f64, h: f64) -> bool {
        self.x >= 20.
            && self.y >= 120.
            && self.width >= 100.
            && self.height >= 24.
            && self.x + self.width <= w - 18.
            && self.y + self.height <= h - 180.
    }
    fn rect(self) -> tauri::Rect {
        tauri::Rect {
            position: LogicalPosition::new(self.x, self.y).into(),
            size: LogicalSize::new(self.width, self.height).into(),
        }
    }
}
#[derive(Deserialize)]
pub struct Slot {
    instance: String,
    source: String,
    bounds: Option<BoxPx>,
    focus: bool,
}
#[derive(Serialize)]
pub struct Receipt {
    instance: String,
    bounds: Option<BoxPx>,
    status: &'static str,
    focused: bool,
    denied: bool,
}
struct Child {
    id: String,
    source: String,
    view: Webview,
    state: Arc<Observation>,
    slot: usize,
}

#[derive(Default)]
struct Registry {
    owner: String,
    profile: String,
    views: Vec<Child>,
    sample: Option<Pages>,
}

impl Registry {
    fn create(&mut self, main: &Webview, s: &Slot, rect: BoxPx) -> Result<()> {
        let url = if s.source == "atrium:sample" {
            if self.sample.is_none() {
                self.sample = Some(Pages::start().map_err(|_| FAILED)?);
            }
            self.sample.as_ref().unwrap().url("a")
        } else {
            // An environment-wide WebView2 override defeats the per-profile data directories.
            if std::env::var_os("WEBVIEW2_USER_DATA_FOLDER").is_some() {
                return Err(FAILED.into());
            }
            Url::parse(&s.source)
                .ok()
                .filter(policy::allowed)
                .ok_or(FAILED)?
        };
        let slot = usize::from(self.views.iter().any(|c| c.slot == 0));
        let dir = main
            .path()
            .app_local_data_dir()
            .map_err(message)?
            .join("browsers")
            .join(&self.profile)
            .join(slot.to_string());
        let state = Arc::new(Observation::default());
        let target = url.clone();
        let blocked = state.clone();
        let builder = WebviewBuilder::new(
            format!("page-{}", s.instance),
            WebviewUrl::External(Url::parse("about:blank").unwrap()),
        )
        .incognito(true)
        .data_directory(dir)
        .on_navigation(move |next| {
            let ok = next.origin() == target.origin()
                && next.scheme() == target.scheme()
                && next.username().is_empty()
                && next.password().is_none();
            if !ok && next.as_str() != "about:blank" {
                blocked.denied.store(true, SeqCst);
            }
            ok
        })
        .on_download(|_, _| false)
        .on_new_window(|_, _| NewWindowResponse::Deny)
        .focused(false)
        .disable_drag_drop_handler()
        .devtools(false);
        let view = main
            .window()
            .add_child(
                builder,
                LogicalPosition::new(rect.x, rect.y),
                LogicalSize::new(rect.width, rect.height),
            )
            .map_err(|_| FAILED)?;
        if policy::secure(&view, state.clone()).is_err() || view.navigate(url).is_err() {
            let _ = view.close();
            return Err(FAILED.into());
        }
        self.views.push(Child {
            id: s.instance.clone(),
            source: s.source.clone(),
            view,
            state,
            slot,
        });
        Ok(())
    }
    fn prune(&mut self, slots: &[Slot]) -> Result<()> {
        for index in (0..self.views.len()).rev() {
            let c = &self.views[index];
            if !slots
                .iter()
                .any(|s| s.instance == c.id && s.source == c.source)
            {
                c.view.hide().map_err(message)?;
                c.view.close().map_err(message)?;
                self.views.remove(index);
            }
        }
        Ok(())
    }
    fn apply(&mut self, main: &Webview, slot: Slot, dpi: f64) -> Result<Receipt> {
        if let Some(rect) = slot.bounds {
            if !self.views.iter().any(|c| c.id == slot.instance) {
                self.create(main, &slot, rect)?;
            }
        }
        let child = self
            .views
            .iter()
            .find(|c| c.id == slot.instance)
            .ok_or(FAILED)?;
        let view = &child.view;
        let status = child.state.status();
        let bounds = if let Some(tile) = slot.bounds.filter(|_| status != "failed") {
            view.set_bounds(tile.rect()).map_err(message)?;
            view.show().map_err(message)?;
            if slot.focus {
                view.set_focus().map_err(message)?;
            }
            let actual = view.bounds().map_err(message)?;
            let p = actual.position.to_logical::<f64>(dpi);
            let s = actual.size.to_logical::<f64>(dpi);
            Some(BoxPx {
                x: p.x,
                y: p.y,
                width: s.width,
                height: s.height,
            })
        } else {
            view.hide().map_err(message)?;
            None
        };
        Ok(Receipt {
            instance: child.id.clone(),
            bounds,
            status,
            focused: bounds.is_some() && child.state.focused.load(SeqCst),
            denied: child.state.denied.load(SeqCst),
        })
    }
}

#[derive(Default)]
pub struct Dock(Mutex<Registry>);
impl Dock {
    pub fn reset(&self, binding: &str, profile: &str) -> Result<()> {
        let mut dock = self.0.lock().map_err(|_| FAILED)?;
        dock.prune(&[])?;
        if profile != "atrium"
            && !uuid::Uuid::parse_str(profile).is_ok_and(|id| id.to_string() == profile)
        {
            return Err(FAILED.into());
        }
        dock.owner = binding.to_owned();
        dock.profile = profile.to_owned();
        Ok(())
    }
    pub fn detach(&self, binding: &str) -> Result<()> {
        let mut dock = self.0.lock().map_err(|_| FAILED)?;
        if dock.owner == binding {
            dock.owner.clear();
            dock.prune(&[])?;
        }
        Ok(())
    }
}

#[tauri::command]
pub async fn workspace_browsers(
    webview: Webview,
    binding: String,
    slots: Vec<Slot>,
    dock: tauri::State<'_, Dock>,
) -> Result<Vec<Receipt>> {
    crate::trusted(&webview)?;
    let mut dock = dock.0.lock().map_err(|_| FAILED)?;
    if binding.is_empty() || binding != dock.owner || slots.len() > 2 {
        return Err(FAILED.into());
    }
    let dpi = webview.window().scale_factor().map_err(message)?;
    let size = webview
        .window()
        .inner_size()
        .map_err(message)?
        .to_logical::<f64>(dpi);
    for s in &slots {
        if !uuid::Uuid::parse_str(&s.instance).is_ok_and(|id| id.to_string() == s.instance)
            || s.bounds.is_some_and(|b| !b.valid(size.width, size.height))
        {
            dock.prune(&[])?;
            return Err(FAILED.into());
        }
    }
    dock.prune(&slots)?;
    Ok(slots
        .into_iter()
        .map(|slot| {
            let instance = slot.instance.clone();
            dock.apply(&webview, slot, dpi).unwrap_or_else(|_| {
                if let Some(child) = dock.views.iter().find(|c| c.id == instance) {
                    let _ = child.view.hide();
                }
                Receipt {
                    instance,
                    bounds: None,
                    status: "failed",
                    focused: false,
                    denied: false,
                }
            })
        })
        .collect())
}
