//! Opt-in smoke tests for installed Hermes, never submitting a prompt.
use super::{launch, setup, Result};
use std::{
    path::Path,
    thread::sleep,
    time::{Duration, Instant},
};
const FAILED: &str = "Test gateway unavailable.";
// Use a disposable foreground test gateway without importing accounts. Never
// call the system service manager or send a prompt. Reconnect by session id.
pub(super) fn empty_conversation(
    root: &Path,
    b: &setup::Binding,
    db: &crate::runtime::journal::Journal,
) -> Result<()> {
    use crate::runtime::session::Session;
    use std::os::windows::io::AsRawHandle;
    use windows::{
        core::Owned,
        Win32::{
            Foundation::HANDLE,
            System::JobObjects::{AssignProcessToJobObject, CreateJobObjectW, TerminateJobObject},
        },
    };
    let check = || -> Result<()> {
        let begin = Instant::now();
        let (first, state) = loop {
            match Session::connect(root, b, db) {
                Ok(pair) => break pair,
                Err(e)
                    if begin.elapsed() < Duration::from_secs(30)
                        && (e.contains("offline") || e.contains("changing state")) =>
                {
                    sleep(Duration::from_millis(500))
                }
                Err(e) => return Err(e),
            }
        };
        drop(first);
        let (mut viewer, resumed) = Session::connect(root, b, db)?;
        if b.automatic && b.provider == super::wire::Provider::Hermes {
            let list = viewer.skill_names(db, &resumed.session)?;
            if !list.iter().any(|name| name == "atrium-fixture") {
                return Err("Missing synthetic skill from the isolated profile".into());
            }
            let expanded =
                viewer.expand_skill(db, "/atrium-fixture \"quoted input\"\nsecond line")?;
            if !expanded.contains("Synthetic fixture marker")
                || !expanded.contains("\"quoted input\"\nsecond line")
            {
                return Err("Skill arguments or content did not round-trip.".into());
            }
            eprintln!("Verified isolated skill catalog, completion and text expansion without prompt submission");
        }
        if state.session != resumed.session || state.model != b.model || !resumed.history.is_empty()
        {
            return Err("Failed to resume the same empty conversation".into());
        }
        if !b.automatic && std::env::var_os("ATRIUM_RENEWAL_SMOKE").is_some() {
            let marker = launch::home(b, root)?.join("memories/USER.md");
            std::fs::create_dir_all(marker.parent().ok_or(FAILED)?).map_err(|_| FAILED)?;
            let note = "Synthetic continuity marker";
            std::fs::write(&marker, note).map_err(|_| FAILED)?;
            let next = viewer.renew(db, &resumed.session, note)?;
            drop(viewer);
            let (mut viewer, restored) = Session::connect(root, b, db)?;
            if next.session != restored.session
                || next.session == state.session
                || restored.context.handoff.as_deref() != Some(note)
                || !restored.history.is_empty()
            {
                return Err("Renewed session failed to resume".into());
            }
            let clear = viewer.restart(db, &restored.session)?;
            if clear.session == restored.session
                || clear.context.handoff.is_some()
                || std::fs::read_to_string(marker).as_deref().ok() != Some(note)
            {
                return Err("Clean restart failed".into());
            }
            eprintln!("Verified renewal, reconnect and clean restart with synthetic memory");
        }
        eprintln!("Verified empty Hermes session creation and resume");
        Ok(())
    };

    if b.automatic {
        // This fixture created the profile and no instance was running before
        // it. Ask only its own Hermes PID marker watcher to drain.
        let result = check().and_then(|()| {
            if b.provider == super::wire::Provider::Hermes {
                round_trip(root, b, db)
            } else {
                Ok(())
            }
        });
        let home = launch::home(b, root)?;
        drain(&b.exe, &home)?;
        return result;
    }
    let job = unsafe { Owned::new(CreateJobObjectW(None, None).map_err(|_| FAILED)?) };
    let mut child = launch::gateway(b, &launch::home(b, root)?)?
        .args(["run", "--quiet", "--idle-exit"])
        .stdout(std::process::Stdio::null())
        .spawn()
        .map_err(|_| FAILED)?;
    // SAFETY: this test exclusively owns the job and lends its child's live handle.
    if unsafe { AssignProcessToJobObject(*job, HANDLE(child.as_raw_handle())) }.is_err() {
        let _ = child.kill();
        return Err(FAILED.into());
    }
    let result = check();
    // SAFETY: only the disposable gateway and its descendants are in this unnamed job.
    unsafe { TerminateJobObject(*job, 0).map_err(|_| FAILED)? }
    let _ = child.wait();
    result
}

fn drain(exe: &Path, home: &Path) -> Result<()> {
    let project = super::local::paths::installation(exe)
        .ok_or(FAILED)?
        .join("hermes-agent");
    let done=super::local::paths::interpreter(exe,home)?
         .arg("import sys;sys.path.insert(0,sys.argv[1]);import hermes_bootstrap;from gateway.status import get_running_pid;from hermes_cli.gateway_windows import _drain_gateway_pid;pid=get_running_pid();sys.exit(0 if not pid or _drain_gateway_pid(pid,20) else 1)")
         .arg(project).stdout(std::process::Stdio::null()).status().map_err(|_|FAILED)?;
    if !done.success() {
        return Err("Temporary gateway did not drain.".into());
    }
    Ok(())
}

fn round_trip(
    root: &Path,
    b: &setup::Binding,
    db: &crate::runtime::journal::Journal,
) -> Result<()> {
    use super::{session::Session, subscription, wire::Provider};
    let model = subscription::first_model(&b.exe)?;
    Provider::Chatgpt.validate(root, &model)?;
    let named = subscription::home(root, &b.exe, false)?;
    let check = (|| -> Result<()> {
        let (mut viewer, first) = Session::connect(root, b, db)?;
        let cloud = viewer.switch_model(root, db, &first.session, &model, Provider::Chatgpt)?;
        drop(viewer);
        let saved = setup::binding(db)?.ok_or(FAILED)?;
        let (mut viewer, again) = Session::connect(root, &saved, db)?;
        if cloud.session != again.session
            || again.model != model
            || saved.provider != Provider::Chatgpt
        {
            return Err(FAILED.into());
        }
        let levels = super::session::effort::levels(root, &saved)?;
        let before = viewer.reasoning(db, &saved, levels.clone(), None)?;
        let pick = levels
            .iter()
            .find(|name| name.as_str() != "none" && Some(*name) != before.current.as_ref())
            .ok_or(FAILED)?;
        let changed = viewer.reasoning(db, &saved, levels.clone(), Some(pick))?;
        drop(viewer);
        let (mut viewer, resumed) = Session::connect(root, &saved, db)?;
        if resumed.session != again.session
            || !resumed.history.is_empty()
            || viewer.reasoning(db, &saved, levels, None)?.current != changed.current
        {
            return Err(FAILED.into());
        }
        eprintln!("Verified reasoning mutation and readback after reconnection");
        b.provider.validate(root, &b.model)?;
        let back = viewer.switch_model(root, db, &again.session, &b.model, b.provider)?;
        if back.session == first.session
            || back.model != b.model
            || !back.history.is_empty()
            || setup::binding(db)?.ok_or(FAILED)?.provider != b.provider
        {
            return Err(FAILED.into());
        }
        eprintln!("Verified Hermes Local to ChatGPT, resume, then back to Hermes Local");
        if db.conversations()?.len() != 2
            || viewer
                .reopen(root, db, &back.session, "unregistered")
                .is_ok()
        {
            return Err(FAILED.into());
        }
        let restored = viewer.reopen(root, db, &back.session, &cloud.session)?;
        if restored.session != cloud.session
            || restored.model != model
            || !restored.history.is_empty()
        {
            return Err(FAILED.into());
        }
        drop(viewer);
        let reopened = setup::binding(db)?.ok_or(FAILED)?;
        let (mut viewer, restored) = Session::connect(root, &reopened, db)?;
        if restored.session != cloud.session || reopened.provider != Provider::Chatgpt {
            return Err(FAILED.into());
        }
        let initial = viewer.reopen(root, db, &restored.session, &first.session)?;
        let fresh = viewer.restart(db, &initial.session)?;
        if initial.session != first.session
            || fresh.session == initial.session
            || db.conversations()?.len() != 3
        {
            return Err(FAILED.into());
        }
        eprintln!("Verified archive list, exact cross-provider reopen, reconnect and restart");
        Ok(())
    })();
    drain(&b.exe, &named)?;
    subscription::remove_fixture(root, &b.exe);
    check
}
