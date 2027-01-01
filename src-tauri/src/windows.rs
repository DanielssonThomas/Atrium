//! Operations confined to the WebView2 STA. Never send HWNDs or COM objects to JS.
use crate::placement::Tile;
use tauri::{Emitter, Webview};
use webview2_com::{
    AcceleratorKeyPressedEventHandler,
    Microsoft::Web::WebView2::Win32::{
        ICoreWebView2Controller, COREWEBVIEW2_KEY_EVENT_KIND_KEY_DOWN,
    },
};
use windows::Win32::{
    Foundation::{HWND, RECT},
    UI::WindowsAndMessaging::{
        SetWindowPos, HWND_TOP, SWP_NOACTIVATE, SWP_NOMOVE, SWP_NOSIZE, SWP_NOZORDER,
    },
};

pub(crate) fn with_controller(
    view: &Webview,
    action: impl FnOnce(ICoreWebView2Controller) -> windows::core::Result<()> + Send + 'static,
) -> Result<(), String> {
    // Called only on the command worker, never block the UI thread on itself.
    let (tx, rx) = std::sync::mpsc::channel();
    view.with_webview(move |platform| {
        let _ = tx.send(action(platform.controller()).map_err(|e| e.to_string()));
    })
    .map_err(|e| e.to_string())?;
    rx.recv_timeout(std::time::Duration::from_secs(5))
        .map_err(|_| "WebView2 did not confirm the operation".to_owned())?
}

// A Wry child has its own clipping HWND. Change its visible area each step
// without forcing WebView2 to reallocate and lay out the document every time.
// The settled pose uses normal Wry bounds again, including its scrollbar.
pub fn clip(view: &Webview, tile: Tile, viewport: u32, dpi: f64) -> Result<(), String> {
    with_controller(view, move |controller| {
        let px = |n: u32| (n as f64 * dpi).round() as i32;
        let mut hwnd = HWND::default();
        let mut current = RECT::default();
        let target = RECT {
            right: px(viewport),
            bottom: px(tile.height),
            ..Default::default()
        };
        // Both handles belong to this controller and stay on its UI thread.
        unsafe {
            controller.ParentWindow(&mut hwnd)?;
            controller.Bounds(&mut current)?;
            if current != target {
                controller.SetBounds(target)?;
            }
            SetWindowPos(
                hwnd,
                None,
                px(tile.x),
                px(tile.y),
                px(tile.width),
                px(tile.height),
                SWP_NOACTIVATE | SWP_NOZORDER,
            )
        }
    })
}

pub fn front(view: &Webview) -> Result<(), String> {
    with_controller(view, |controller| {
        let mut hwnd = HWND::default();
        // Wry creates a WS_CHILD container for each controller. Reorder only
        // this existing child without resizing, activating or rebuilding it.
        unsafe {
            controller.ParentWindow(&mut hwnd)?;
            SetWindowPos(
                hwnd,
                Some(HWND_TOP),
                0,
                0,
                0,
                0,
                SWP_NOACTIVATE | SWP_NOMOVE | SWP_NOSIZE,
            )
        }
    })
}

pub fn keyboard(view: &Webview, main: Webview) -> Result<(), String> {
    with_controller(view, move |controller| {
        let handler = AcceleratorKeyPressedEventHandler::create(Box::new(move |_, args| {
            let Some(args) = args else { return Ok(()) };
            let mut key = 0;
            let mut kind = Default::default();
            // The event args belong to this controller callback. Only physical
            // accelerator events are forwarded, never a message from page code.
            unsafe {
                args.VirtualKey(&mut key)?;
                args.KeyEventKind(&mut kind)?;
                if kind == COREWEBVIEW2_KEY_EVENT_KIND_KEY_DOWN && matches!(key, 0x75 | 0x76) {
                    args.SetHandled(true)?;
                    let action = if key == 0x75 { "stop" } else { "approve" };
                    let _ = main.emit_to("main", "trusted-key", action);
                }
            }
            Ok(())
        }));
        let mut token = 0;
        // The controller owns the handler for the lifetime of this test view.
        unsafe { controller.add_AcceleratorKeyPressed(&handler, &mut token) }
    })
}
