//! Remote content starts on a blank document. Install mandatory restrictions
//! on its WebView2 STA before allowing the first approved navigation.
use std::sync::{
    atomic::{AtomicBool, AtomicU64, AtomicU8, Ordering::SeqCst},
    Arc,
};
use tauri::{Emitter, Manager, Url, Webview};
use webview2_com::{
    FocusChangedEventHandler, Microsoft::Web::WebView2::Win32::*, NavigationCompletedEventHandler,
    NavigationStartingEventHandler, PermissionRequestedEventHandler, ProcessFailedEventHandler,
};
use windows::core::Interface;

#[derive(Default)]
pub(super) struct Observation {
    pub focused: AtomicBool,
    pub denied: AtomicBool,
    state: AtomicU8,
    navigation: AtomicU64,
}

impl Observation {
    pub fn status(&self) -> &'static str {
        match self.state.load(SeqCst) {
            1 => "ready",
            2 => "failed",
            _ => "loading",
        }
    }
}

pub(super) fn allowed(url: &Url) -> bool {
    url.scheme() == "https"
        && url.username().is_empty()
        && url.password().is_none()
        && matches!(url.host(),Some(url::Host::Domain(host)) if host.contains('.') && !host.ends_with('.') &&
        ![".localhost",".local",".internal",".invalid",".test"].iter().any(|suffix|host.ends_with(suffix)))
}

pub(super) fn secure(view: &Webview, observation: Arc<Observation>) -> Result<(), String> {
    let app = view.app_handle().clone();
    let notify = move || {
        let _ = app.emit_to("main", "browser-status", ());
    };
    crate::windows::with_controller(view, move |controller| {
        let mut token = 0;
        // The controller owns callbacks, which retain only this instance's observations.
        unsafe {
            let web = controller.CoreWebView2()?;
            let mut private = Default::default();
            web.cast::<ICoreWebView2_13>()?
                .Profile()?
                .IsInPrivateModeEnabled(&mut private)?;
            if !private.as_bool() {
                return Err(windows::core::Error::from(
                    windows::Win32::Foundation::E_ACCESSDENIED,
                ));
            }
            controller
                .cast::<ICoreWebView2Controller4>()?
                .SetAllowExternalDrop(false)?;
            let settings = web.Settings()?;
            settings.SetIsWebMessageEnabled(false)?;
            settings.SetAreHostObjectsAllowed(false)?;
            settings.SetAreDevToolsEnabled(false)?;
            settings.SetAreDefaultContextMenusEnabled(false)?;
            settings.SetAreDefaultScriptDialogsEnabled(false)?;
            settings.SetIsStatusBarEnabled(false)?;
            settings.SetIsBuiltInErrorPageEnabled(false)?;
            settings.SetIsZoomControlEnabled(false)?;
            settings
                .cast::<ICoreWebView2Settings3>()?
                .SetAreBrowserAcceleratorKeysEnabled(false)?;
            let privacy = settings.cast::<ICoreWebView2Settings4>()?;
            privacy.SetIsPasswordAutosaveEnabled(false)?;
            privacy.SetIsGeneralAutofillEnabled(false)?;
            let permission = notify.clone();
            let granted = observation.clone();
            web.add_PermissionRequested(
                &PermissionRequestedEventHandler::create(Box::new(move |_, args| {
                    if let Some(args) = args {
                        args.SetState(COREWEBVIEW2_PERMISSION_STATE_DENY)?;
                        granted.denied.store(true, SeqCst);
                        permission();
                        args.cast::<ICoreWebView2PermissionRequestedEventArgs3>()?
                            .SetSavesInProfile(false)?;
                    }
                    Ok(())
                })),
                &mut token,
            )?;
            web.add_FrameNavigationStarting(
                &NavigationStartingEventHandler::create(Box::new(|_, args| {
                    if let Some(args) = args {
                        args.SetCancel(true)?;
                    }
                    Ok(())
                })),
                &mut token,
            )?;
            for gained in [true, false] {
                let state = observation.clone();
                let handler = FocusChangedEventHandler::create(Box::new(move |_, _| {
                    state.focused.store(gained, SeqCst);
                    Ok(())
                }));
                if gained {
                    controller.add_GotFocus(&handler, &mut token)?;
                } else {
                    controller.add_LostFocus(&handler, &mut token)?;
                }
            }
            let state = observation.clone();
            let starting = notify.clone();
            web.add_NavigationStarting(
                &NavigationStartingEventHandler::create(Box::new(move |_, args| {
                    if let Some(args) = args {
                        let mut cancelled = Default::default();
                        args.Cancel(&mut cancelled)?;
                        if !cancelled.as_bool() {
                            let mut id = 0;
                            args.NavigationId(&mut id)?;
                            state.navigation.store(id, SeqCst);
                            state.state.store(0, SeqCst);
                        }
                        starting();
                    }
                    Ok(())
                })),
                &mut token,
            )?;
            let state = observation.clone();
            let navigated = notify.clone();
            web.add_NavigationCompleted(
                &NavigationCompletedEventHandler::create(Box::new(move |_, args| {
                    let mut success = Default::default();
                    let mut status = 0;
                    if let Some(args) = args {
                        let mut id = 0;
                        args.NavigationId(&mut id)?;
                        if id != state.navigation.load(SeqCst) {
                            return Ok(());
                        }
                        args.IsSuccess(&mut success)?;
                        args.cast::<ICoreWebView2NavigationCompletedEventArgs2>()?
                            .HttpStatusCode(&mut status)?;
                    }
                    state.state.store(
                        if success.as_bool() && (200..400).contains(&status) {
                            1
                        } else {
                            2
                        },
                        SeqCst,
                    );
                    navigated();
                    Ok(())
                })),
                &mut token,
            )?;
            web.add_ProcessFailed(
                &ProcessFailedEventHandler::create(Box::new(move |_, _| {
                    observation.state.store(2, SeqCst);
                    notify();
                    Ok(())
                })),
                &mut token,
            )?;
        }
        Ok(())
    })
}

#[test]
fn no_local_embedded_or_credentialed_urls() {
    for source in [
        "http://example.org",
        "https://tauri.localhost",
        "https://ipc.localhost",
        "https://127.0.0.1",
        "https://[::1]",
        "file:///c:/",
        "javascript:alert(1)",
        "https://user@example.com",
        "https://ipc.localhost.",
    ] {
        assert!(!allowed(&Url::parse(source).unwrap()));
    }
    assert!(allowed(&Url::parse("https://example.org/public").unwrap()));
}
