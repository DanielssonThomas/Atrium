use super::*;
pub(super) const DRAFT: &str = "/example \"quoted text\"\nsecond line ";
fn catalog() -> Value {
    json!({"skills":{"/example":{},"/unsafe":{},"/alias":{},"/other":{},"/bad name":{}},
    "commands":{"/other":{}},"canon":{"/alias":"/control"},"plugin_commands":{"unsafe":"plugin"}})
}

#[test]
fn text_skill_dispatch_preserves_draft_and_never_resubmits_after_lost_ack() {
    let db = Journal::open(Path::new(":memory:")).unwrap();
    let (socket, worker) = peer(vec![
        ("session.create", snapshot()),
        ("commands.catalog", catalog()),
        ("commands.catalog", catalog()),
        (
            "complete.slash",
            json!({"items":[{"kind":"skill","text":"/example "}]}),
        ),
        (
            "command.dispatch",
            json!({"type":"skill","message":"Expanded skill instructions"}),
        ),
        ("fixture.lost_skill_ack", Value::Null),
    ]);
    let (mut view, _) = Session::attach(socket, "local", &db).unwrap();
    assert!(view.skill_names(&db, "stale").is_err());
    assert_eq!(view.skill_names(&db, "s").unwrap(), ["example"]);
    let mut request = turn(Default::default());
    request.text = DRAFT.into();
    assert!(view.submit(&db, request, &Mutex::default()).is_err());
    worker.join().unwrap();
    drop(view);
    let (socket, worker) = peer(vec![("session.resume", snapshot())]);
    let (_, state) = Session::attach(socket, "local", &db).unwrap();
    assert!(state.uncertain);
    worker.join().unwrap();
}

#[test]
fn unknown_or_ambiguous_commands_do_not_begin_a_turn() {
    let db = Journal::open(Path::new(":memory:")).unwrap();
    let (socket, worker) = peer(vec![
        ("session.create", snapshot()),
        ("commands.catalog", catalog()),
    ]);
    let (mut view, _) = Session::attach(socket, "local", &db).unwrap();
    let mut request = turn(Default::default());
    request.text = "/unsafe".into();
    assert!(view.submit(&db, request, &Mutex::default()).is_err());
    assert!(db.pending("s").unwrap().is_none());
    worker.join().unwrap();
}
