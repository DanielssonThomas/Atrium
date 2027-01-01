//! Report only whether some of Atrium's client area can be seen.
//! No external window identities, titles or pixels leave this module.
use windows::Win32::{
    Foundation::{HWND, POINT, RECT},
    Graphics::{
        Dwm::{DwmGetWindowAttribute, DWMWA_CLOAKED, DWMWA_EXTENDED_FRAME_BOUNDS},
        Gdi::{ClientToScreen, MonitorFromRect, MONITOR_DEFAULTTONULL},
    },
    UI::WindowsAndMessaging::{
        GetClientRect, GetWindow, GetWindowLongW, IsIconic, IsWindowVisible, GWL_EXSTYLE,
        GW_HWNDPREV, WS_EX_LAYERED, WS_EX_TRANSPARENT,
    },
};

fn on_screen(rect: &RECT) -> bool {
    rect.left < rect.right
        && rect.top < rect.bottom
        && !unsafe { MonitorFromRect(rect, MONITOR_DEFAULTTONULL) }.is_invalid()
}

// Keep the uncovered strips. Several tiled windows may cover the client together.
fn subtract(r: RECT, cover: RECT, out: &mut Vec<RECT>) {
    let left = r.left.max(cover.left);
    let top = r.top.max(cover.top);
    let right = r.right.min(cover.right);
    let bottom = r.bottom.min(cover.bottom);
    if left >= right || top >= bottom {
        out.push(r);
        return;
    }
    out.extend(
        [
            RECT { bottom: top, ..r },
            RECT { top: bottom, ..r },
            RECT {
                right: left,
                top,
                bottom,
                ..r
            },
            RECT {
                left: right,
                top,
                bottom,
                ..r
            },
        ]
        .into_iter()
        .filter(on_screen),
    );
}

fn cloaked(hwnd: HWND) -> Option<bool> {
    let mut flags = 0u32;
    unsafe {
        DwmGetWindowAttribute(
            hwnd,
            DWMWA_CLOAKED,
            (&raw mut flags).cast(),
            size_of::<u32>() as u32,
        )
    }
    .ok()
    .map(|_| flags != 0)
}

fn exposed(hwnd: HWND) -> windows::core::Result<bool> {
    // All coordinates are screen pixels. DWM's frame excludes invisible resize borders.
    unsafe {
        if !IsWindowVisible(hwnd).as_bool()
            || IsIconic(hwnd).as_bool()
            || cloaked(hwnd) == Some(true)
        {
            return Ok(false);
        }
        let mut client = RECT::default();
        GetClientRect(hwnd, &mut client)?;
        let mut origin = POINT::default();
        ClientToScreen(hwnd, &mut origin).ok()?;
        client.left += origin.x;
        client.right += origin.x;
        client.top += origin.y;
        client.bottom += origin.y;
        if !on_screen(&client) {
            return Ok(false);
        }
        let mut remaining = vec![client];
        let mut next = hwnd;
        // Bound the walk if windows change order during the probe. On uncertainty keep drawing.
        for _ in 0..256 {
            let Ok(above) = GetWindow(next, GW_HWNDPREV) else {
                break;
            };
            if above == hwnd || above == next || remaining.len() > 128 {
                break;
            }
            next = above;
            if !IsWindowVisible(above).as_bool()
                || IsIconic(above).as_bool()
                || GetWindowLongW(above, GWL_EXSTYLE) as u32 & (WS_EX_LAYERED | WS_EX_TRANSPARENT).0
                    != 0
                || cloaked(above) != Some(false)
            {
                continue;
            }
            let mut bounds = RECT::default();
            if DwmGetWindowAttribute(
                above,
                DWMWA_EXTENDED_FRAME_BOUNDS,
                (&raw mut bounds).cast(),
                size_of::<RECT>() as u32,
            )
            .is_err()
            {
                continue;
            }
            let mut uncovered = Vec::new();
            for area in remaining {
                subtract(area, bounds, &mut uncovered);
            }
            if uncovered.is_empty() {
                return Ok(false);
            }
            remaining = uncovered;
        }
    }
    Ok(true)
}

#[tauri::command]
pub fn window_exposed(webview: tauri::Webview) -> Result<bool, String> {
    crate::trusted(&webview)?;
    let handle = webview.window().hwnd().map_err(|e| e.to_string())?;
    exposed(handle).map_err(|e| e.to_string())
}
