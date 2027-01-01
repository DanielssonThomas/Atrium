use super::*;

#[test]
fn unlocked_metadata_never_confers_ownership() {
    let dir = std::env::temp_dir().join(uuid::Uuid::new_v4().to_string());
    let home = dir.join(HOME);
    fs::create_dir_all(&home).unwrap();
    fs::write(
        home.join("ready.json"),
        format!(
            r#"{{"id":"{}","port":18434,"models":[],"unloaded":true}}"#,
            uuid::Uuid::new_v4()
        ),
    )
    .unwrap();
    fs::write(home.join("owner.lock"), []).unwrap();
    assert!(ready(&home).is_none());
    assert!(stop(&dir).is_err());
    fs::remove_dir_all(dir).unwrap();
}

#[test]
fn installed_local_router_if_requested() {
    if std::env::var_os("ATRIUM_LOCAL_SMOKE").is_none() {
        return;
    }
    let base = std::env::temp_dir().join(format!("Atrium lab {}", uuid::Uuid::new_v4()));
    let home = base.join(HOME);
    let root = base.join("atrium");
    let exe = setup::candidate().unwrap();
    let result = start(&base, &exe).and_then(|()| {
        let state = ready(&home).ok_or(FAILED)?;
        eprintln!(
            "Hermes Local {} unloaded={} eligible={:?}",
            state.port, state.unloaded, state.models
        );
        if !state.unloaded {
            return Err("Unexpected model residency".into());
        }
        start(&base, &exe)?;
        if ready(&home).ok_or(FAILED)?.id != state.id {
            return Err("Duplicate owner".into());
        }
        let model=state.models.first().ok_or("No eligible models")?;
        let db=crate::runtime::journal::Journal::open(Path::new(":memory:"))?;
        setup::configure(&db,&root,crate::runtime::wire::Provider::Hermes,exe.to_string_lossy().into_owned(),model.clone(),false)?;
        let b=setup::binding(&db)?.ok_or(FAILED)?;
        let attach=launch::discover(&b,&root);
        if !matches!(&attach,Err(message) if message.contains("gateway is offline")){
             return Err(attach.err().unwrap_or_else(||"Unexpected gateway in a fresh profile".into()));
        }
        if std::env::var_os("ATRIUM_GATEWAY_SMOKE").is_some(){empty_conversation(&root,&b,&db)?;}
        let status=paths::interpreter(&exe,&root.join("hermes"))?
           .arg("import sys;sys.path.insert(0,sys.argv[1]);import hermes_bootstrap;from hermes_cli.local_runtime.endpoint import managed_root,managed_get_json;base,key=managed_root();assert base=='http://127.0.0.1:'+sys.argv[2];models=managed_get_json(base,key,'/models',5)['data'];assert any(m['id']==sys.argv[3] for m in models) and all(m['status']['value']=='unloaded' for m in models)")
           .arg(paths::installed(&exe).unwrap().join("hermes-agent")).arg(state.port.to_string()).arg(model)
           .stderr(std::process::Stdio::inherit()).status().map_err(|_|FAILED)?;
        if !status.success(){return Err("Profile did not reach managed router".into())}
        Ok(())
    });
    let stopped = stop(&base);
    if ready(&home).is_none() {
        for junction in [home.join("models"), root.join("hermes/runtimes/llamacpp")] {
            if junction.symlink_metadata().is_ok() {
                junction::delete(junction).unwrap();
            }
        }
        if base.exists() {
            for _ in 0..15 {
                if fs::remove_dir_all(&base).is_ok() {
                    break;
                }
                sleep(Duration::from_millis(200));
            }
        }
    }
    result.unwrap();
    stopped.unwrap();
    assert!(!base.exists());
}

// Use a disposable foreground test gateway with no saved accounts. Never
// call the system service manager or send a prompt. Reconnect by session id.
fn empty_conversation(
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
    let job = unsafe { Owned::new(CreateJobObjectW(None, None).map_err(|_| FAILED)?) };
    let mut child = launch::gateway(b, &root.join("hermes"))?
        .args(["run", "--quiet", "--idle-exit"])
        .stdout(std::process::Stdio::null())
        .spawn()
        .map_err(|_| FAILED)?;
    // SAFETY: this test exclusively owns the job and lends its child's live handle.
    if unsafe { AssignProcessToJobObject(*job, HANDLE(child.as_raw_handle())) }.is_err() {
        let _ = child.kill();
        return Err(FAILED.into());
    }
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
        let (_, resumed) = Session::connect(root, b, db)?;
        if state.session != resumed.session || state.model != b.model || !resumed.history.is_empty()
        {
            return Err("Failed to resume the same empty conversation".into());
        }
        eprintln!("Verified empty Hermes session creation and resume");
        Ok(())
    };
    let result = check();
    // SAFETY: only the disposable gateway and its descendants are in this unnamed job.
    unsafe { TerminateJobObject(*job, 0).map_err(|_| FAILED)? }
    let _ = child.wait();
    result
}
