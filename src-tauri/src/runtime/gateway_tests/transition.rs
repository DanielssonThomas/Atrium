use super::*;
use crate::runtime::wire::Provider;

fn configured() -> Journal {
    let db = Journal::open(Path::new(":memory:")).unwrap();
    db.bind("session", "s").unwrap();
    db.bind(
        "binding",
        &json!({"exe":"launcher","digest":[1,2],"model":"local","automatic":true}).to_string(),
    )
    .unwrap();
    db
}

fn candidate() -> Value {
    let mut next = snapshot();
    next["session_id"] = json!("new");
    next["info"]["model"] = json!("other");
    next["info"]["launch_request"]["model"] = json!("other");
    next
}

#[test]
fn switch_commits_verified_route_and_retains_original_records() {
    let db = configured();
    db.begin("one", "s", "question").unwrap();
    db.admit("one", "a").unwrap();
    db.settle("s", "a", "completed", &json!({})).unwrap();
    db.bind("restart", "previous-request").unwrap();
    let (socket, worker) = peer(vec![
        ("session.resume", snapshot()),
        ("session.detach", json!({})),
        ("session.resume", snapshot()),
        ("session.create", candidate()),
    ]);
    let (mut viewer, _) = Session::attach(socket, "local", &db).unwrap();
    assert!(viewer
        .switch_model(Path::new("."), &db, "stale", "other", Provider::Ollama)
        .is_err());
    let next = viewer
        .switch_model(Path::new("."), &db, "s", "other", Provider::Ollama)
        .unwrap();
    worker.join().unwrap();
    assert_eq!(next.model, "other");
    assert_eq!(db.get("session").unwrap().as_deref(), Some("new"));
    assert_eq!(db.last_outcome("s").unwrap().as_deref(), Some("completed"));
    assert_ne!(db.get("request").unwrap().unwrap(), "previous-request");
    assert!(db.get("restart").unwrap().is_none());
    let binding: Value = serde_json::from_str(&db.get("binding").unwrap().unwrap()).unwrap();
    assert_eq!(
        binding,
        json!({"exe":"launcher","digest":[1,2],"model":"other","automatic":true})
    );
    let (socket, worker) = peer(vec![("session.resume", candidate())]);
    let (_, resumed) = Session::attach(socket, "other", &db).unwrap();
    assert_eq!(resumed.session, "new");
    worker.join().unwrap();
}

#[test]
fn failed_switch_retains_original_route_and_isolates_retries_by_model() {
    let db = configured();
    let original = db.get("binding").unwrap();
    db.bind("restart", "legacy").unwrap();
    let mut retry = None;
    let mut wrong = candidate();
    wrong["info"]["model"] = json!("local");
    for result in [Value::Null, wrong] {
        let (socket, worker) = peer(vec![
            ("session.resume", snapshot()),
            ("session.detach", json!({})),
            ("session.resume", snapshot()),
            ("session.create", result),
        ]);
        let (mut viewer, _) = Session::attach(socket, "local", &db).unwrap();
        assert!(viewer
            .switch_model(Path::new("."), &db, "s", "other", Provider::Ollama)
            .is_err());
        worker.join().unwrap();
        assert_eq!(db.get("binding").unwrap(), original);
        assert_eq!(db.get("session").unwrap().as_deref(), Some("s"));
        assert_eq!(db.get("restart").unwrap().as_deref(), Some("legacy"));
        assert!(db.get("request").unwrap().is_none());
        let request = db.get("restart:other").unwrap().unwrap();
        assert_ne!(request, "legacy");
        if let Some(first) = &retry {
            assert_eq!(first, &request);
        }
        retry = Some(request);
    }
    let mut next = snapshot();
    next["session_id"] = json!("fresh");
    let (socket, worker) = peer(vec![
        ("session.resume", snapshot()),
        ("session.detach", json!({})),
        ("session.resume", snapshot()),
        ("session.create", next),
    ]);
    let (mut viewer, _) = Session::attach(socket, "local", &db).unwrap();
    viewer.restart(&db, "s").unwrap();
    assert_eq!(db.get("request").unwrap().as_deref(), Some("legacy"));
    assert!(db.get("restart:other").unwrap().is_none());
    worker.join().unwrap();
}

#[test]
fn failed_binding_comparison_rolls_back_the_foreground_swap() {
    let db = configured();
    let original = db.get("binding").unwrap();
    db.bind("request", "initial").unwrap();
    db.bind("restart:other", "retry").unwrap();
    let stale = Some(("stale".to_owned(), "updated".to_owned()));
    assert!(db
        .replace_foreground("s", "new", Some("retry"), stale, 0)
        .is_err());
    assert_eq!(db.get("session").unwrap().as_deref(), Some("s"));
    assert_eq!(db.get("binding").unwrap(), original);
    assert_eq!(db.get("request").unwrap().as_deref(), Some("initial"));
    assert_eq!(db.get("restart:other").unwrap().as_deref(), Some("retry"));
}

#[test]
fn unconfirmed_turn_blocks_switch_before_creation() {
    let db = configured();
    db.begin("one", "s", "question").unwrap();
    let (socket, worker) = peer(vec![
        ("session.resume", snapshot()),
        ("session.detach", json!({})),
        ("session.resume", snapshot()),
    ]);
    let (mut viewer, _) = Session::attach(socket, "local", &db).unwrap();
    assert!(viewer
        .switch_model(Path::new("."), &db, "s", "other", Provider::Ollama)
        .is_err());
    assert_eq!(db.get("session").unwrap().as_deref(), Some("s"));
    worker.join().unwrap();
}

#[test]
fn fresh_session_keeps_journal_and_rejects_stale_requests() {
    let db = Journal::open(Path::new(":memory:")).unwrap();
    let mut before = snapshot();
    before["info"]["usage"] =
        json!({"context_used":41,"context_max":256,"context_source":"provider_usage"});
    let mut next = snapshot();
    next["session_id"] = json!("new");
    let (socket, worker) = peer(vec![
        ("session.create", before.clone()),
        ("session.detach", json!({})),
        ("session.resume", before),
        ("session.create", next),
    ]);
    let (mut viewer, state) = Session::attach(socket, "local", &db).unwrap();
    assert_eq!(state.context.tokens, Some(41));
    assert_eq!(state.context.limit, Some(256));
    db.begin("one", "s", "question").unwrap();
    db.admit("one", "a").unwrap();
    db.settle("s", "a", "completed", &json!({})).unwrap();
    let new = viewer.restart(&db, "s").unwrap();
    assert_eq!(new.session, "new");
    assert!(new.history.is_empty());
    assert!(new.context.tokens.is_none());
    assert_eq!(db.get("session").unwrap().unwrap(), "new");
    assert_eq!(db.last_outcome("s").unwrap().unwrap(), "completed");
    assert_eq!(new.usage.settled, 1);
    assert!(viewer.restart(&db, "s").is_err());
    worker.join().unwrap();
}

#[test]
fn unsafe_transition_does_not_replace_the_session() {
    for pending in [false, true] {
        let db = Journal::open(Path::new(":memory:")).unwrap();
        let mut before = snapshot();
        if pending {
            before["prompts"] = json!([{"id":"pending"}]);
        }
        let mut script = vec![
            ("session.create", snapshot()),
            ("session.detach", json!({})),
            ("session.resume", before),
        ];
        if !pending {
            let mut bad = snapshot();
            bad["session_id"] = json!("new");
            bad["messages"] = json!([{"role":"user","text":"unexpected"}]);
            script.push(("session.create", bad));
        }
        let (socket, worker) = peer(script);
        let (mut viewer, _) = Session::attach(socket, "local", &db).unwrap();
        assert!(viewer.restart(&db, "s").is_err());
        assert_eq!(db.get("session").unwrap().unwrap(), "s");
        worker.join().unwrap();
    }
}

#[test]
fn native_switch_and_resume_verify_provider_without_custom_url() {
    let db = configured();
    let mut native = candidate();
    let route = &mut native["info"]["launch_request"];
    route["provider"] = json!("llamacpp");
    route.as_object_mut().unwrap().remove("base_url");
    let (socket, worker) = peer(vec![
        ("session.resume", snapshot()),
        ("session.detach", json!({})),
        ("session.resume", snapshot()),
        ("session.create", native.clone()),
    ]);
    let (mut viewer, _) = Session::attach(socket, "local", &db).unwrap();
    viewer
        .switch_model(Path::new("."), &db, "s", "other", Provider::Hermes)
        .unwrap();
    worker.join().unwrap();
    let (socket, worker) = peer(vec![("session.resume", native.clone())]);
    assert!(Session::attach(socket, "other", &db).is_ok());
    worker.join().unwrap();
    native["info"]["launch_request"]["base_url"] = json!("http://127.0.0.1:11434/v1");
    for wrong in [native, candidate()] {
        let (socket, worker) = peer(vec![("session.resume", wrong)]);
        assert!(Session::attach(socket, "other", &db).is_err());
        worker.join().unwrap();
    }
}

#[test]
fn archived_routes_and_request_ids_survive_stale_reopens() {
    let db = configured();
    db.bind("request", "first").unwrap();
    let local = db.get("binding").unwrap().unwrap();
    let mut b = crate::runtime::setup::binding(&db).unwrap().unwrap();
    b.model = "second-model".into();
    b.provider = Provider::Chatgpt;
    let cloud = serde_json::to_string(&b).unwrap();
    db.replace_foreground(
        "s",
        "t",
        Some("second"),
        Some((local.clone(), cloud.clone())),
        4,
    )
    .unwrap();
    for (target, route) in [("s", &local), ("missing", &cloud)] {
        assert!(db
            .replace_foreground("t", target, None, Some((route.clone(), local.clone())), 2)
            .is_err());
        assert_eq!(db.get("session").unwrap().as_deref(), Some("t"));
        assert_eq!(db.get("request").unwrap().as_deref(), Some("second"));
        let rows = db.conversations().unwrap();
        assert_eq!(rows.len(), 1);
        assert_eq!(rows[0].messages, 4);
        assert_eq!(rows[0].session, "s");
    }
    db.replace_foreground("t", "s", None, Some((cloud, local)), 2)
        .unwrap();
    assert_eq!(db.get("request").unwrap().as_deref(), Some("first"));
    let rows = db.conversations().unwrap();
    assert_eq!(rows.len(), 1);
    assert_eq!(rows[0].session, "t");
    assert!(rows[0].provider == Provider::Chatgpt);
    db.begin("one", "s", "question").unwrap();
    assert!(db.replace_foreground("s", "t", None, None, 0).is_err());
    assert_eq!(db.get("session").unwrap().as_deref(), Some("s"));
}
