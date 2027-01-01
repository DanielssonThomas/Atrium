use super::*;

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
