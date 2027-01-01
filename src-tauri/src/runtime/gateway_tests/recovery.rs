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
