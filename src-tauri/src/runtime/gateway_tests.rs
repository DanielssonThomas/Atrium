//! In-process protocol peer. No installed launcher, model, credentials or desktop are used.
mod recovery;
mod skills;
mod transition;
use super::{journal::Journal, protocol::PROTOCOL, session::Session, socket::Socket, turn::Turn};
use serde_json::{json, Value};
use std::{
    net::TcpListener,
    path::Path,
    sync::{Arc, Mutex},
    thread,
    time::Duration,
};
use tauri::ipc::{Channel, InvokeResponseBody};
use tungstenite::{
    handshake::server::{Request, Response},
    Message,
};

fn hello() -> Value {
    json!({"instance_id":"one","profile_id":"scope","authority_epoch":2,
        "capabilities":["durable-admission-v1","event-replay-v1","local-cli-create-v1"],
        "session_create":{"sources":["gui"]}})
}

fn peer(script: Vec<(&'static str, Value)>) -> (Socket, thread::JoinHandle<()>) {
    let listener = TcpListener::bind("127.0.0.1:0").unwrap();
    let addr = listener.local_addr().unwrap();
    let worker = thread::spawn(move || {
        let (stream, _) = listener.accept().unwrap();
        stream
            .set_read_timeout(Some(Duration::from_secs(3)))
            .unwrap();
        stream.set_nodelay(true).unwrap();
        let mut ws = tungstenite::accept_hdr(stream, |req: &Request, mut res: Response| {
            assert_eq!(
                req.headers()["sec-websocket-protocol"],
                format!("{PROTOCOL}, hermes-gateway-ticket.test")
            );
            res.headers_mut()
                .insert("sec-websocket-protocol", PROTOCOL.parse().unwrap());
            Ok(res)
        })
        .unwrap();
        let mut interrupted = None;
        for (method, result) in [
            ("runtime.describe", hello()),
            ("client.capabilities", json!({})),
        ]
        .into_iter()
        .chain(script)
        {
            if method == "event" {
                ws.send(Message::Text(
                    json!({"jsonrpc":"2.0","method":"event","params":result})
                        .to_string()
                        .into(),
                ))
                .unwrap();
                continue;
            }
            let frame = ws.read().unwrap();
            let req: Value = serde_json::from_str(frame.to_text().unwrap()).unwrap();
            if method == "fixture.shared_preferences" {
                assert_eq!(req["method"], "prompt.submit");
                let params = &req["params"];
                let visible = params["text"].as_str().unwrap();
                assert!(visible.contains("linden-147"));
                assert!(visible.contains("question"));
                assert!(params["api_text"].as_str().unwrap().contains("linden-147"));
                return;
            }
            if method == "image.attach_bytes" {
                assert_eq!(
                    req["params"],
                    json!({"session_id":"s","content_base64":skills::PNG,"filename":"skill.png"})
                );
            }
            if method == "fixture.lost_image_ack" {
                assert_eq!(req["method"], "prompt.submit");
                assert_eq!(req["params"], result);
                return;
            }
            if method == "fixture.lost_skill_ack" {
                assert_eq!(req["method"], "prompt.submit");
                assert_eq!(req["params"]["text"], skills::ADMITTED);
                assert_eq!(req["params"]["api_text"], "Expanded skill instructions");
                assert_eq!(req["params"]["session_id"], "s");
                return;
            }
            assert_eq!(req["method"], method);
            if method == "command.dispatch" {
                assert_eq!(
                    req["params"],
                    json!({"session_id":"s","name":"example","arg":"\"quoted text\"\nsecond line "})
                );
            }
            if result == json!({"fixture":"internal"}) {
                assert_eq!(method, "session.create");
                interrupted = Some(req["params"].clone());
                ws.send(Message::Text(json!({"jsonrpc":"2.0","id":req["id"],"error":{"code":-32603,"message":"internal error"}}).to_string().into())).unwrap();
                continue;
            }
            if let Some(first) = interrupted.take() {
                assert_eq!(method, "session.create");
                assert_eq!(req["params"], first);
            }
            if method == "session.create" && !result.is_null() {
                if result["info"]["launch_request"]["provider"] == "llamacpp" {
                    assert_eq!(req["params"]["provider"], "llamacpp");
                    assert!(req["params"].get("base_url").is_none());
                    assert!(req["params"].get("api_key").is_none());
                }
                assert_eq!(
                    req["params"]["model"],
                    result["info"]["launch_request"]["model"]
                );
            }
            if method == "session.detach" {
                assert!(req["params"]["end_reason"].is_null());
            }
            if method == "prompt.submit" {
                assert_eq!(req["params"]["text"], "question");
            }
            if method == "prompt.resolve_unknown" {
                assert_eq!(
                    req["params"],
                    json!({"session_id":"s","admission_id":"a","execution_generation":7})
                );
            }
            if result.is_null() {
                return;
            }
            ws.send(Message::Text(
                json!({"jsonrpc":"2.0","id":req["id"],"result":result})
                    .to_string()
                    .into(),
            ))
            .unwrap();
        }
    });
    let mut endpoint = hello();
    endpoint["runtime_protocol"] = json!(1);
    endpoint["api_origin"] = json!(format!("http://{addr}"));
    let socket = Socket::open(
        json!({"endpoint":endpoint,"protocol":PROTOCOL,"ticket":"test",
        "url":format!("ws://{addr}/api/ws")}),
        "scope".into(),
    )
    .unwrap();
    (socket, worker)
}

fn snapshot() -> Value {
    json!({"session_id":"s","messages":[],"running":false,"prompts":[],"pending":[],
       "last_sequence":0,"subscription_id":"sub","replay_epoch":"e","authority_epoch":2,
       "info":{"profile_id":"scope","desktop_protocol":PROTOCOL,"model":"local",
            "launch_request":{"provider":"custom","base_url":"http://127.0.0.1:11434/v1",
                "model":"local","toolsets":[],"safe_mode":true}}})
}

#[test]
fn refuse_a_chat_route_that_can_inherit_worker_tools() {
    for (field, value) in [
        ("safe_mode", json!(false)),
        ("toolsets", json!(["delegation"])),
        ("follow_profile_config", json!(true)),
    ] {
        let mut reply = snapshot();
        reply["info"]["launch_request"][field] = value;
        let db = Journal::open(Path::new(":memory:")).unwrap();
        db.bind("session", "s").unwrap();
        let (socket, worker) = peer(vec![("session.resume", reply)]);
        assert!(Session::attach(socket, "local", &db).is_err(), "{field}");
        worker.join().unwrap();
    }
}

fn turn(chunks: Arc<Mutex<Vec<String>>>) -> Turn {
    Turn {
        operation: uuid::Uuid::new_v4().to_string(),
        session: "s".into(),
        text: "question".into(),
        png: None,
        guidance: String::new(),
        preferences: None,
        updates: Channel::new(move |body| {
            let InvokeResponseBody::Json(data) = body else {
                panic!()
            };
            let msg: Value = serde_json::from_str(&data).unwrap();
            chunks
                .lock()
                .unwrap()
                .push(msg["text"].as_str().unwrap().into());
            Ok(())
        }),
    }
}

#[test]
fn settled_outcome_survives_reopen_without_a_new_submission() {
    let db = Journal::open(Path::new(":memory:")).unwrap();
    db.bind("session", "s").unwrap();
    db.begin("one", "s", "question").unwrap();
    db.admit("one", "a").unwrap();
    db.settle("s", "a", "interrupted", &json!({})).unwrap();
    let (socket, worker) = peer(vec![("session.resume", snapshot())]);
    let (_, state) = Session::attach(socket, "local", &db).unwrap();
    assert_eq!(state.outcome.as_deref(), Some("interrupted"));
    worker.join().unwrap();
}

#[test]
fn lost_ack_never_causes_second_submit_on_reconnect() {
    let db = Journal::open(Path::new(":memory:")).unwrap();
    let (socket, worker) = peer(vec![
        ("session.create", snapshot()),
        ("prompt.submit", Value::Null),
    ]);
    let (mut viewer, _) = Session::attach(socket, "local", &db).unwrap();
    assert!(viewer
        .submit(&db, turn(Default::default()), &Mutex::default())
        .is_err());
    worker.join().unwrap();
    drop(viewer);
    let (socket, worker) = peer(vec![("session.resume", snapshot())]);
    let (_, state) = Session::attach(socket, "local", &db).unwrap();
    assert!(state.uncertain);
    assert!(state.recovery.is_none());
    assert_eq!(state.usage.settled, 0);
    worker.join().unwrap();
}

#[test]
fn replay_stream_and_settle_from_authoritative_history() {
    let db = Journal::open(Path::new(":memory:")).unwrap();
    let receipt = json!({"ref":{"session_id":"s","profile_id":"scope"},"admission_id":"a",
        "status":"terminal","outcome":"completed","usage":{"input_tokens":100,"output_tokens":30}});
    let mut started = receipt.clone();
    started["status"] = json!("started");
    let mut final_state = snapshot();
    final_state["messages"] = json!([{"role":"user","text":"question"},{"role":"tool","text":"private"},
        {"role":"assistant","text":"hidden","display_kind":"hidden"},{"role":"assistant","text":"answer","reasoning":"private"}]);
    let event = |seq: u32, admission: &str, text: &str| {
        (
            "event",
            json!({"type":"message.delta","session_id":"s",
        "admission_id":admission,"seq":seq,"replay_epoch":"e","payload":{"text":text}}),
        )
    };
    let (socket, worker) = peer(vec![
        ("session.create", snapshot()),
        ("prompt.submit", started),
        event(1, "a", "an"),
        event(1, "a", "duplicate"),
        event(2, "other", "unrelated"),
        event(3, "a", "swer"),
        event(5, "a", "missing preceding event"),
        ("prompt.receipt", receipt.clone()),
        ("session.detach", json!({})),
        ("session.resume", final_state),
        ("prompt.receipt", receipt),
        (
            "session.stats",
            json!({"context_tokens":135,"context_length":4096,"context_source":"provider_usage"}),
        ),
    ]);
    let (mut viewer, _) = Session::attach(socket, "local", &db).unwrap();
    let chunks = Arc::new(Mutex::new(Vec::new()));
    let final_view = viewer
        .submit(&db, turn(chunks.clone()), &Mutex::default())
        .unwrap();
    worker.join().unwrap();
    assert_eq!(*chunks.lock().unwrap(), vec!["", "an", "answer"]);
    assert_eq!(final_view.context.tokens, Some(135));
    assert_eq!(final_view.context.limit, Some(4096));
    assert!(final_view.context.observed.is_some());
    assert_eq!(final_view.context.last_input, Some(100));
    assert_eq!(final_view.context.last_output, Some(30));
    assert_eq!(final_view.history.len(), 2);
    assert_eq!(final_view.history[1].text, "answer");
    assert_eq!(final_view.usage.tokens, Some(130));
}

#[test]
fn confirmed_unknown_checks_fresh_generation_and_does_not_resend() {
    let db = Journal::open(Path::new(":memory:")).unwrap();
    db.bind("session", "s").unwrap();
    db.begin("one", "s", "question").unwrap();
    db.admit("one", "a").unwrap();
    let lost = json!({"ref":{"session_id":"s","profile_id":"scope"},"admission_id":"a",
        "status":"unknown","authority_epoch":2,"execution_generation":7});
    let mut stale = lost.clone();
    stale["execution_generation"] = json!(8);
    let mut done = lost.clone();
    done["status"] = json!("terminal");
    done["outcome"] = json!("interrupted");
    for changed in [true, false] {
        let mut script = vec![
            ("session.resume", snapshot()),
            ("prompt.receipt", lost.clone()),
            (
                "prompt.receipt",
                if changed { stale.clone() } else { lost.clone() },
            ),
        ];
        if !changed {
            script.extend([
                ("prompt.resolve_unknown", done.clone()),
                ("session.detach", json!({})),
                ("session.resume", snapshot()),
                ("prompt.receipt", done.clone()),
            ]);
        }
        let (socket, worker) = peer(script);
        let (mut viewer, state) = Session::attach(socket, "local", &db).unwrap();
        let token = state.recovery.unwrap();
        let result = viewer.resolve(&db, &token);
        if changed {
            assert!(result.is_err());
            assert_eq!(db.usage().unwrap().settled, 0);
        } else {
            let after = result.unwrap();
            assert!(!after.uncertain);
            assert_eq!(after.outcome.as_deref(), Some("interrupted"));
            assert!(viewer.resolve(&db, &token).is_err());
        }
        worker.join().unwrap();
    }
}

#[test]
fn restored_admission_can_only_stop_its_original_turn_and_waits_for_receipt() {
    let db = Journal::open(Path::new(":memory:")).unwrap();
    db.bind("session", "s").unwrap();
    db.begin("original", "s", "question").unwrap();
    db.admit("original", "a").unwrap();
    let receipt = json!({"ref":{"session_id":"s","profile_id":"scope"},"admission_id":"a",
        "status":"started"});
    let mut done = receipt.clone();
    done["status"] = json!("terminal");
    done["outcome"] = json!("cancelled");
    let (socket, worker) = peer(vec![
        ("session.resume", snapshot()),
        ("prompt.receipt", receipt.clone()),
        ("prompt.cancel", receipt),
        ("session.detach", json!({})),
        ("session.resume", snapshot()),
        ("prompt.receipt", done),
    ]);
    let (mut viewer, state) = Session::attach(socket, "local", &db).unwrap();
    assert_eq!(state.pending.as_deref(), Some("original"));
    assert!(viewer.stop_pending(&db, "different").is_err());
    viewer.stop_pending(&db, "original").unwrap();
    assert_eq!(db.usage().unwrap().settled, 0);
    let state = viewer.refresh(&db).unwrap();
    assert_eq!(state.outcome.as_deref(), Some("cancelled"));
    assert!(state.pending.is_none());
    assert_eq!(state.usage.tokens, None);
    worker.join().unwrap();
}

#[test]
fn cloud_creation_retries_transient_internal_failure_with_the_original_request_only() {
    let db = Journal::open(Path::new(":memory:")).unwrap();
    db.bind("binding",&json!({"provider":"chatgpt","model":"test-cloud","exe":"hermes","digest":[0],"automatic":true}).to_string()).unwrap();
    let mut next = snapshot();
    next["info"]["launch_request"] =
        json!({"model":"test-cloud","provider":"openai-codex","safe_mode":true,"toolsets":[]});
    next["info"]["model"] = json!("test-cloud");
    let (socket, worker) = peer(vec![
        ("session.create", json!({"fixture":"internal"})),
        ("session.create", next),
    ]);
    let (_, state) = Session::attach(socket, "test-cloud", &db).unwrap();
    assert_eq!(state.session, "s");
    worker.join().unwrap();
}
