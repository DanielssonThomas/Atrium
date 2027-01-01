use super::*;
pub(super) const DRAFT: &str = "/example \"quoted text\"\nsecond line ";
pub(super) const ADMITTED: &str =
    "[Atrium skill] \"/example \\\"quoted text\\\"\\nsecond line \"\n\nExpanded skill instructions";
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
    let mut resumed = snapshot();
    resumed["messages"] = json!([{"role":"user","content":ADMITTED}]);
    let (socket, worker) = peer(vec![("session.resume", resumed)]);
    let (_, state) = Session::attach(socket, "local", &db).unwrap();
    assert!(state.uncertain);
    assert_eq!(state.history[0].text, DRAFT);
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

pub(super) const PNG: &str =
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";

#[test]
fn one_verified_png_survives_lost_skill_ack_without_replay() {
    use base64::{engine::general_purpose::STANDARD, Engine};
    use std::fs;
    let home = std::env::temp_dir().join(uuid::Uuid::new_v4().to_string());
    let cache = home.join("cache/images");
    fs::create_dir_all(&cache).unwrap();
    let path = cache.join("upload_example.png");
    let bytes = STANDARD.decode(PNG).unwrap();
    for intact in [true, false] {
        let db = Journal::open(Path::new(":memory:")).unwrap();
        db.bind("binding",&json!({"provider":"hermes","model":"local","exe":"hermes","digest":[0],"automatic":true}).to_string()).unwrap();
        let mut initial = snapshot();
        initial["info"]["launch_request"] =
            json!({"model":"local","provider":"llamacpp","safe_mode":true,"toolsets":[]});
        let mut request = turn(Default::default());
        request.text = DRAFT.into();
        request.png = Some(PNG.into());
        let op = request.operation.clone();
        let displayed = format!("[Atrium skill] {}\n\nExpanded skill instructions \\u0040file:private\n\"quoted text\"\nsecond line ", json!(DRAFT));
        let mut staged = bytes.clone();
        if !intact {
            staged[12] ^= 1;
        }
        fs::write(&path, staged).unwrap();
        let mut script = vec![
            ("session.create", initial.clone()),
            ("commands.catalog", catalog()),
            (
                "complete.slash",
                json!({"items":[{"kind":"skill","text":"/example "}]}),
            ),
            (
                "command.dispatch",
                json!({"type":"skill","message":"Expanded skill instructions @file:private\n\"quoted text\"\nsecond line "}),
            ),
            (
                "image.attach_bytes",
                json!({"attached":true,"name":"upload_example.png","mime":"image/png","path":path,"bytes":bytes.len(),"count":1,"remainder":""}),
            ),
        ];
        if intact {
            script.push(("fixture.lost_image_ack",json!({"text":displayed,"session_id":"s","submission_id":op,"attachments":[{"path":path,"mime":"image/png"}]})));
        }
        let (socket, worker) = peer(script);
        let (mut view, _) = Session::attach(socket, "local", &db).unwrap();
        // Substitute a disposable staging directory for the peer's synthetic profile label.
        view.socket.profile = home.to_string_lossy().into_owned();
        assert!(view.submit(&db, request, &Mutex::default()).is_err());
        worker.join().unwrap();
        drop(view);
        if intact {
            initial["messages"] = json!([{"role":"user","text":displayed}]);
        }
        let (socket, worker) = peer(vec![("session.resume", initial)]);
        let (_, state) = Session::attach(socket, "local", &db).unwrap();
        if intact {
            assert_eq!(state.history[0].text, DRAFT);
        }
        assert_eq!(state.uncertain, intact);
        assert_eq!(db.pending("s").unwrap(), intact.then_some((op, None)));
        worker.join().unwrap();
    }
    fs::remove_dir_all(home).unwrap();
}

#[test]
fn unverified_image_routes_cannot_stage_a_skill() {
    let db = Journal::open(Path::new(":memory:")).unwrap();
    let (socket, worker) = peer(vec![("session.create", snapshot())]);
    let (mut view, _) = Session::attach(socket, "local", &db).unwrap();
    worker.join().unwrap();
    for provider in [
        crate::runtime::wire::Provider::Ollama,
        crate::runtime::wire::Provider::Chatgpt,
        crate::runtime::wire::Provider::Hermes,
    ] {
        view.provider = provider;
        if provider == crate::runtime::wire::Provider::Chatgpt {
            assert!(view
                .expand_skill(&db, DRAFT)
                .unwrap_err()
                .contains("local model"));
        }
        assert!(view.require_vision(Path::new(""), &db, DRAFT).is_err());
    }
    assert!(db.pending("s").unwrap().is_none());
}
