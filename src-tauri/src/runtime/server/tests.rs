use super::*;

#[test]
fn only_a_reviewed_absolute_path_can_be_started() {
    let found = PathBuf::from(r"C:\Programs\Ollama\ollama.exe");
    assert!(approved(None, "ollama").is_err());
    assert!(approved(Some(found.clone()), "another.exe").is_err());
    assert!(approved(Some(found.clone()), found.to_str().unwrap()).is_ok());
}
#[test]
fn server_has_a_fixed_command_and_local_settings() {
    let cmd = command(Path::new(r"C:\Programs\Ollama\ollama.exe"), ADDRESS);
    assert_eq!(cmd.get_args().collect::<Vec<_>>(), ["serve"]);
    let vars = cmd
        .get_envs()
        .filter_map(|(k, v)| Some((k.to_str()?, v?.to_str()?)))
        .collect::<std::collections::HashMap<_, _>>();
    assert_eq!(vars["OLLAMA_HOST"], ADDRESS);
    assert_eq!(vars["OLLAMA_NO_CLOUD"], "1");
    assert_eq!(vars["OLLAMA_CONTEXT_LENGTH"], "65536");
    assert!(!vars.contains_key("OLLAMA_ORIGINS"));
}

#[test]
fn only_an_explicit_empty_loaded_list_allows_stop() {
    use serde_json::json;
    assert!(require_idle(&json!({"models": []})).is_ok());
    for reply in [json!({"models":[{}]}), json!({}), json!({"models": null})] {
        assert!(require_idle(&reply).is_err());
    }
}

#[test]
fn stop_refuses_during_registration() {
    let _import = lifecycle().unwrap();
    assert!(lifecycle().is_err());
}

// Isolate live smoke tests from existing users, ports and model runners.
#[test]
fn installed_server_inventory_if_requested() {
    if env::var_os("ATRIUM_SERVER_SMOKE").is_none() {
        return;
    }
    let socket = TcpListener::bind("127.0.0.1:0").unwrap();
    let addr = socket.local_addr().unwrap().to_string();
    drop(socket);
    let path = candidate().unwrap();
    let mut child = command(&path, &addr).spawn().unwrap();
    let check = || -> Result<()> {
        let started = Instant::now();
        while ollama::models_at(&addr).is_none() {
            if started.elapsed() > Duration::from_secs(15) {
                return Err("Missing inventory".into());
            }
            std::thread::sleep(Duration::from_millis(250));
        }
        // Even the correct executable responding to the API is external until marked.
        if ownership::owned(&addr).is_some() || stop(&addr).is_ok() {
            return Err("Adopted an unmarked service".into());
        }
        if ollama::models_at(&addr).is_none() {
            return Err("External service was interrupted".into());
        }
        ownership::mark(&child)?;
        // All launch-side job handles are now closed, as on a subsequent app run.
        if ownership::owned(&addr).is_none() {
            return Err("Lost ownership after closing launch handles".into());
        }
        stop(&addr)?;
        if ownership::owned(&addr).is_some() || TcpListener::bind(&addr).is_err() {
            return Err("Shutdown did not release the listener".into());
        }
        Ok(())
    };
    let result = check();
    let _ = child.kill();
    let _ = child.wait();
    result.unwrap();
}
