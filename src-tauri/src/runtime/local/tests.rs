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
        if crate::runtime::residency::hermes(&home) != Some(vec![]) {
            return Err("Expected empty resident inventory".into());
        }
        start(&base, &exe)?;
        if ready(&home).ok_or(FAILED)?.id != state.id {
            return Err("Duplicate owner".into());
        }
        let model = state.models.first().ok_or("No eligible models")?;
        let db = crate::runtime::journal::Journal::open(Path::new(":memory:"))?;
        setup::configure(
            &db, &root, crate::runtime::wire::Provider::Hermes,
            exe.to_string_lossy().into_owned(), model.clone(),
            std::env::var_os("ATRIUM_CROSS_SMOKE").is_some(),
        )?;
        let b = setup::binding(&db)?.ok_or(FAILED)?;
        if b.automatic {
            let dir=launch::home(&b,&root)?.join("skills/atrium-fixture");
            fs::create_dir_all(&dir).map_err(|_|FAILED)?;
            fs::write(dir.join("SKILL.md"),"---\nname: atrium-fixture\ndescription: Check synthetic arguments.\n---\nSynthetic fixture marker\n").map_err(|_|FAILED)?;
        }
        if !b.automatic {
            let attach = launch::discover(&b, &root);
            if !matches!(&attach, Err(message) if message.contains("gateway is offline")) {
                return Err(attach.err().unwrap_or_else(|| "Unexpected gateway in a fresh profile".into()));
            }
        }
        if b.automatic || std::env::var_os("ATRIUM_GATEWAY_SMOKE").is_some() {
            crate::runtime::gateway_fixture::empty_conversation(&root, &b, &db)?;
        }
        let status = paths::interpreter(&exe,&root.join("hermes"))?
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
