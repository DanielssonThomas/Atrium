pub mod dock;
mod policy;
use crate::{
    pages::Pages,
    placement::{Pane, Placement, Tile},
    windows,
};
use tauri::{
    webview::{NewWindowResponse, WebviewBuilder},
    LogicalPosition, LogicalSize, Manager, Webview, WebviewUrl,
};

#[derive(Default)]
pub struct BrowserPair {
    pages: Option<Pages>,
    previous: Option<(Placement, f64)>,
}

fn message(err: tauri::Error) -> String {
    err.to_string()
}

impl BrowserPair {
    pub fn place(&mut self, main: Webview, request: Placement) -> Result<(), String> {
        if main.label() != "main" {
            return Err("Trusted control view required".into());
        }
        let window = main.window();
        let dpi = window.scale_factor().map_err(message)?;
        let size = window.inner_size().map_err(message)?.to_logical::<f64>(dpi);
        request.validate(size.width.ceil() as u32, size.height.ceil() as u32)?;
        // A partially applied command invalidates the cache. The next valid
        // request must restore both children even if its geometry is identical.
        let previous = self.previous.take();
        let before = previous.as_ref().map(|(p, _)| p);
        let dpi_changed = previous.as_ref().is_some_and(|(_, d)| *d != dpi);
        let mut reorder = before.map(|p| p.front) != Some(request.front);
        for op in request.changes(before, dpi_changed) {
            if !op.visibility && !op.resize && !op.zoom {
                continue;
            }
            let existing = main.get_webview(op.name);
            let Some(tile) = op.tile else {
                if let Some(view) = existing {
                    view.hide().map_err(message)?;
                }
                continue;
            };
            let view = match existing {
                Some(view) => view,
                None => self.create(&main, op.name, tile)?,
            };
            if op.zoom {
                view.set_zoom(request.zoom).map_err(message)?;
            }
            if let Some(width) = tile.viewport {
                windows::clip(&view, tile, width, dpi)?;
            } else if op.resize {
                view.set_bounds(tauri::Rect {
                    position: LogicalPosition::new(tile.x as f64, tile.y as f64).into(),
                    size: LogicalSize::new(tile.width as f64, tile.height as f64).into(),
                })
                .map_err(message)?;
            }
            if op.visibility {
                view.show().map_err(message)?;
                reorder = true;
            }
        }
        if reorder && request.a.is_some() && request.b.is_some() {
            let name = if request.front == Pane::A { "a" } else { "b" };
            let view = main
                .get_webview(name)
                .ok_or("Foreground browser unavailable")?;
            windows::front(&view)?;
        }
        self.previous = Some((request, dpi));
        Ok(())
    }

    fn create(
        &mut self,
        main: &Webview,
        name: &'static str,
        tile: Tile,
    ) -> Result<Webview, String> {
        if self.pages.is_none() {
            self.pages = Some(Pages::start().map_err(|e| e.to_string())?);
        }
        let url = self.pages.as_ref().unwrap().url(name);
        let builder = WebviewBuilder::new(name, WebviewUrl::External(url.clone()))
            .on_navigation(move |next| *next == url)
            .on_new_window(|_, _| NewWindowResponse::Deny)
            .on_download(|_, _| false)
            .focused(false);
        let view = main
            .window()
            .add_child(
                builder,
                LogicalPosition::new(tile.x as f64, tile.y as f64),
                LogicalSize::new(tile.width as f64, tile.height as f64),
            )
            .map_err(message)?;
        if let Err(error) = windows::keyboard(&view, main.clone()) {
            let _ = view.close();
            return Err(error);
        }
        Ok(view)
    }
}
