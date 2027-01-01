use super::*;
use serde_json::json;

#[test]
fn one_intent_survives_reopen_and_never_redispatches() {
    let path = std::env::temp_dir().join(format!("atrium-{}.sqlite", uuid::Uuid::new_v4()));
    {
        let db = journal::Journal::open(&path).unwrap();
        db.begin("one", "s", "same").unwrap();
    }
    {
        let db = journal::Journal::open(&path).unwrap();
        assert!(db.begin("one", "s", "same").is_err());
        assert!(db.begin("one", "s", "different").is_err());
        assert!(db.begin("two", "s", "other").is_err());
        assert_eq!(db.pending("s").unwrap().unwrap().1, None);
        db.admit("one", "a").unwrap();
        assert!(db.settle("s", "b", "done", &json!({})).is_err());
        db.settle(
            "s",
            "a",
            "completed",
            &json!({"input_tokens":100,"output_tokens":30}),
        )
        .unwrap();
        assert!(db.begin("one", "s", "same").is_err());
        assert_eq!(db.usage().unwrap().tokens, Some(130));
        assert!(db
            .settle(
                "s",
                "a",
                "completed",
                &json!({"input_tokens":100,"output_tokens":30})
            )
            .is_err());
        db.begin("two", "s", "other").unwrap();
        db.admit("two", "b").unwrap();
        db.settle("s", "b", "completed", &json!({"input_tokens":200}))
            .unwrap();
        let report = db.usage().unwrap();
        assert_eq!(
            (report.settled, report.covered, report.tokens),
            (2, 1, Some(130))
        );
    }
    std::fs::remove_file(path).unwrap();
}

#[test]
fn admission_and_owner_must_match() {
    let desc = json!({"instance_id":"one","profile_id":"scope","authority_epoch":2,
        "capabilities":["durable-admission-v1","event-replay-v1","local-cli-create-v1"],
        "session_create":{"sources":["gui"]}});
    let mut endpoint = desc.clone();
    assert!(protocol::owner(&endpoint, &desc, "scope").is_ok());
    endpoint["instance_id"] = json!("another");
    assert!(protocol::owner(&endpoint, &desc, "scope").is_err());
    assert!(protocol::owner(&desc, &desc, "other").is_err());
    let receipt = json!({"ref":{"profile_id":"scope","session_id":"abc"},"admission_id":"a"});
    assert!(protocol::check_receipt(&receipt, "scope", "abc", Some("a")).is_ok());
    assert!(protocol::check_receipt(&receipt, "scope", "def", Some("a")).is_err());
    assert!(protocol::check_receipt(&receipt, "scope", "abc", Some("b")).is_err());
}

#[test]
fn inclusive_prompt_total_does_not_double_count_cache_or_reasoning() {
    let db = journal::Journal::open(std::path::Path::new(":memory:")).unwrap();
    db.begin("one", "s", "question").unwrap();
    db.admit("one", "a").unwrap();
    db.settle(
        "s",
        "a",
        "completed",
        &json!({
            "input_tokens":60,"cache_read_tokens":40,"prompt_tokens":100,
            "output_tokens":30,"reasoning_tokens":5,"total_tokens":130
        }),
    )
    .unwrap();
    assert_eq!(db.usage().unwrap().tokens, Some(130));
}

#[test]
fn clearing_statistics_preserves_recovery_and_deduplication() {
    let db = journal::Journal::open(std::path::Path::new(":memory:")).unwrap();
    db.begin("one", "s", "question").unwrap();
    db.admit("one", "a").unwrap();
    db.settle(
        "s",
        "a",
        "completed",
        &json!({"input_tokens":8,"output_tokens":4}),
    )
    .unwrap();
    db.begin("two", "s", "current").unwrap();
    assert_eq!(db.clear_usage().unwrap().settled, 0);
    assert_eq!(db.pending("s").unwrap().unwrap().0, "two");
    assert!(db.begin("one", "another", "question").is_err());
    assert!(db.begin("three", "s", "again").is_err());
}

#[test]
fn ticket_never_goes_to_another_origin() {
    for s in [
        "ws://example.org/api/ws",
        "ws://localhost@evil.com/api/ws",
        "ws://127.0.0.1:123/api/ws?q=1",
        "ws://127.0.0.1:123/other",
    ] {
        assert!(protocol::local_socket(s, "http://127.0.0.1:123").is_err());
    }
    assert!(protocol::local_socket("ws://127.0.0.1:123/api/ws", "http://127.0.0.1:123").is_ok());
}
