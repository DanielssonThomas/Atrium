use super::*;

#[test]
fn incomplete_snapshot_cannot_unlock_a_turn_or_hide_an_open_decision() {
    for (field, invalid) in [
        ("prompts", Value::Null),
        ("open_requests", json!({"request_id":"pending"})),
        ("messages_omitted", json!(true)),
    ] {
        let db = Journal::open(Path::new(":memory:")).unwrap();
        db.bind("session", "s").unwrap();
        let mut incomplete = snapshot();
        incomplete[field] = invalid;
        let (socket, worker) = peer(vec![("session.resume", incomplete)]);
        let result = Session::attach(socket, "local", &db);
        worker.join().unwrap();
        assert!(result.is_err(), "accepted invalid {field}");
    }
}

#[test]
fn reattach_recovers_an_admitted_turn_once_after_a_lost_receipt() {
    let db = Journal::open(Path::new(":memory:")).unwrap();
    let mut receipt = json!({"ref":{"session_id":"s","profile_id":"scope"},
        "admission_id":"a","status":"started"});
    let (socket, worker) = peer(vec![
        ("session.create", snapshot()),
        ("prompt.submit", receipt.clone()),
        ("prompt.receipt", Value::Null),
    ]);
    let (mut original, _) = Session::attach(socket, "local", &db).unwrap();
    let request = turn(Default::default());
    let id = request.operation.clone();
    assert!(original.submit(&db, request, &Mutex::default()).is_err());
    worker.join().unwrap();
    drop(original);
    assert_eq!(
        db.pending("s").unwrap(),
        Some((id.clone(), Some("a".into())))
    );

    let mut waiting = snapshot();
    waiting["prompts"] = json!([{"id":"p"}]);
    let (socket, worker) = peer(vec![
        ("session.resume", waiting),
        ("prompt.receipt", receipt.clone()),
    ]);
    let (viewer, state) = Session::attach(socket, "local", &db).unwrap();
    assert_eq!(state.pending.as_deref(), Some(id.as_str()));
    assert_eq!(state.decisions, 1);
    assert_eq!(state.usage.settled, 0);
    worker.join().unwrap();
    drop(viewer);

    receipt["status"] = json!("terminal");
    receipt["outcome"] = json!("completed");
    receipt["usage"] = json!({"input_tokens":10,"output_tokens":5});
    let mut completed = snapshot();
    completed["info"]["usage"] = json!({"context_used":15});
    completed["messages"] =
        json!([{"role":"user","text":"question"},{"role":"assistant","text":"answer"}]);
    for first in [true, false] {
        let mut script = vec![("session.resume", completed.clone())];
        if first {
            script.push(("prompt.receipt", receipt.clone()));
        }
        let (socket, worker) = peer(script);
        let (mut viewer, state) = Session::attach(socket, "local", &db).unwrap();
        worker.join().unwrap();
        assert_eq!(state.history.len(), 2);
        assert_eq!(state.history[1].text, "answer");
        assert_eq!(state.outcome.as_deref(), Some("completed"));
        assert_eq!(state.usage.settled, 1);
        assert_eq!(state.usage.tokens, Some(15));
        assert_eq!(state.decisions, 0);
        assert!(state.pending.is_none());
        let mut changed = turn(Default::default());
        changed.operation = id.clone();
        changed.text = "replacement".into();
        assert!(viewer
            .submit(&db, changed, &Mutex::default())
            .err()
            .unwrap()
            .contains("reserve"));
        assert!(db.pending("s").unwrap().is_none());
    }
}

#[test]
fn active_runs_count_only_distinct_started_admissions_for_this_session() {
    let db = Journal::open(Path::new(":memory:")).unwrap();
    db.bind("session", "s").unwrap();
    let started = json!({"ref":{"session_id":"s","profile_id":"scope"},
        "admission_id":"a","status":"started"});
    let mut second = started.clone();
    second["admission_id"] = json!("b");
    let mut queued = started.clone();
    queued["admission_id"] = json!("c");
    queued["status"] = json!("queued");
    let mut steering = started.clone();
    steering["admission_id"] = json!("d");
    steering["steering"] = json!(true);
    let mut unrelated = started.clone();
    unrelated["ref"]["session_id"] = json!("elsewhere");
    for (running, pending, expected) in [
        (
            true,
            json!([started, started, second, queued, steering]),
            json!(2),
        ),
        (false, json!([queued]), json!(0)),
        (false, json!([]), json!(0)),
        (true, json!([]), Value::Null),
        (true, json!([started, unrelated]), Value::Null),
        (true, json!([started,{"status":"started"}]), Value::Null),
    ] {
        let mut view = snapshot();
        view["running"] = json!(running);
        view["pending"] = pending;
        let (socket, worker) = peer(vec![("session.resume", view)]);
        let (_, state) = Session::attach(socket, "local", &db).unwrap();
        worker.join().unwrap();
        assert_eq!(json!(state).get("active_runs"), Some(&expected));
    }
}

#[test]
fn effort_reads_route_metadata_without_requiring_a_resume_snapshot() {
    let db = Journal::open(Path::new(":memory:")).unwrap();
    db.bind("session", "s").unwrap();
    let binding: super::super::setup::Binding = serde_json::from_value(json!({
        "exe":"launcher", "digest":[1,2], "model":"local", "automatic":true
    }))
    .unwrap();
    let mut info = snapshot()["info"].clone();
    info["reasoning_effort"] = json!("low");
    let mut wrong = info.clone();
    wrong["profile_id"] = json!("different");
    let (socket, worker) = peer(vec![
        ("session.resume", snapshot()),
        ("session.info", info),
        ("session.info", wrong),
    ]);
    let (mut viewer, _) = Session::attach(socket, "local", &db).unwrap();
    let result = viewer.reasoning(&db, &binding, vec!["low".into()], None);
    assert!(viewer.reasoning(&db, &binding, vec![], None).is_err());
    worker.join().unwrap();
    assert_eq!(result.unwrap().current.as_deref(), Some("low"));
}

#[test]
fn shared_preferences_reach_the_admitted_message_and_the_model_override() {
    let db = Journal::open(Path::new(":memory:")).unwrap();
    db.bind("session", "s").unwrap();
    let (socket, worker) = peer(vec![
        ("session.resume", snapshot()),
        ("fixture.shared_preferences", Value::Null),
    ]);
    let (mut viewer, _) = Session::attach(socket, "local", &db).unwrap();
    let mut request = turn(Default::default());
    request.preferences = Some(r#"["linden-147"]"#.into());
    request.guidance = "Be concise".into();
    assert!(viewer.submit(&db, request, &Mutex::default()).is_err());
    worker.join().unwrap();
}

#[test]
fn restored_admission_accounts_for_nested_receipts_only_once() {
    let dir = std::env::temp_dir().join(uuid::Uuid::new_v4().to_string());
    std::fs::create_dir(&dir).unwrap();
    let path = dir.join("operations.sqlite3");
    {
        let db = Journal::open(&path).unwrap();
        db.bind("session", "s").unwrap();
        db.begin("one", "s", "digest").unwrap();
        db.admit("one", "a").unwrap();
    }
    let child = json!({"request":"fixture","attempt":1,"end":1,"input_tokens":7,"output_tokens":3});
    let receipt = json!({"ref":{"session_id":"s","profile_id":"scope"},
        "admission_id":"a","status":"terminal","outcome":"completed",
        "usage":{"input_tokens":100,"output_tokens":30,"attribution_v1":{
            "parent":"exclusive","workers":[child,child],"voice":[child]}}});
    for first in [true, false] {
        let db = Journal::open(&path).unwrap();
        let mut script = vec![("session.resume", snapshot())];
        if first {
            script.push(("prompt.receipt", receipt.clone()));
        }
        let (socket, worker) = peer(script);
        let (_, state) = Session::attach(socket, "local", &db).unwrap();
        worker.join().unwrap();
        assert_eq!(state.usage.tokens, Some(150));
        let parts = state.usage.attribution.unwrap();
        assert_eq!((parts.worker, parts.voice), (Some(10), Some(10)));
    }
    std::fs::remove_file(path).unwrap();
    std::fs::remove_dir(dir).unwrap();
}
