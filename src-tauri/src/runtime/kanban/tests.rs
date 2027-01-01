use super::*;
use rusqlite::Connection;
use serde_json::json;

#[test]
fn no_coding_or_free_form_dispatch() {
    for invalid in [
        json!({"action":"code"}),
        json!({"action":"start","previous":null,"prompt":"run a program"}),
        json!({"action":"start","path":"C:/private"}),
        json!({"action":"cancel","operation":"unknown"}),
    ] {
        assert!(serde_json::from_value::<Request>(invalid).is_err());
    }
}

#[test]
fn installed_kanban_check_if_requested() {
    if std::env::var_os("ATRIUM_KANBAN_SMOKE").is_none() {
        return;
    }
    let exe = setup::candidate().unwrap();
    let dir = std::env::temp_dir().join(format!("Atrium-board-{}", uuid::Uuid::new_v4()));
    let home = dir.join("check-board");
    let inspect = || run(&exe, &home, Request::Status).unwrap().unwrap();
    let start = |previous| {
        run(
            &exe,
            &home,
            Request::Start {
                previous,
                revision: Some("a".repeat(40)),
            },
        )
        .unwrap()
        .unwrap()
    };
    let first = start(None);
    assert_eq!(first.phase, Phase::Working);
    assert!(first.worker.is_some());
    assert!(run(
        &exe,
        &home,
        Request::Start {
            previous: None,
            revision: None
        }
    )
    .is_err());
    assert!(run(
        &exe,
        &home,
        Request::Cancel {
            operation: first.operation.clone(),
            attempt: 999
        }
    )
    .is_err());
    let cancelled = run(
        &exe,
        &home,
        Request::Cancel {
            operation: first.operation.clone(),
            attempt: first.attempt.unwrap(),
        },
    )
    .unwrap()
    .unwrap();
    assert_eq!(cancelled.phase, Phase::Cancelled);
    let next = start(Some(first.operation.clone()));
    assert_ne!(next.task, first.task);
    assert_eq!(next.phase, Phase::Working);
    assert!(run(
        &exe,
        &home,
        Request::Cancel {
            operation: first.operation,
            attempt: first.attempt.unwrap()
        }
    )
    .is_err());
    std::thread::sleep(std::time::Duration::from_secs(17));
    for _ in 0..2 {
        let settled = inspect();
        let data = serde_json::to_value(&settled).unwrap();
        assert!(data["approved_at"].is_number());
        assert_eq!(settled.revision, next.revision);
        assert_eq!(settled.approved_at, next.approved_at);
        assert_eq!(settled.revision, Some("a".repeat(40)));
        assert_eq!(settled.operation, next.operation);
        assert_eq!(settled.task, next.task);
        assert_eq!(settled.attempt, next.attempt);
        assert_eq!(settled.worker, next.worker);
        assert_eq!(settled.phase, Phase::Completed);
        assert_eq!(settled.samples, 6);
    }
    {
        let db = Connection::open(home.join("kanban.db")).unwrap();
        for (table, total) in [
            ("tasks", 2),
            ("task_runs", 2),
            ("task_events WHERE kind='completed'", 1),
        ] {
            let count = db
                .query_row(&format!("SELECT count(*) FROM {table}"), [], |row| {
                    row.get::<_, u32>(0)
                })
                .unwrap();
            assert_eq!(count, total);
        }
    }
    // A changed post-claim instruction must block without creating another result.
    let denied = start(Some(next.operation));
    {
        let db = Connection::open(home.join("kanban.db")).unwrap();
        db.execute(
            "UPDATE tasks SET body='Unapproved request' WHERE id=?",
            [&denied.task],
        )
        .unwrap();
    }
    std::thread::sleep(std::time::Duration::from_secs(5));
    assert_eq!(inspect().phase, Phase::Blocked);
    {
        let db = Connection::open(home.join("kanban.db")).unwrap();
        let outcome = db
            .query_row(
                "SELECT outcome FROM task_runs WHERE id=?",
                [denied.attempt],
                |r| r.get::<_, String>(0),
            )
            .unwrap();
        assert_eq!(outcome, "blocked");
        let done = db
            .query_row(
                "SELECT count(*) FROM task_events WHERE kind='completed'",
                [],
                |r| r.get::<_, u32>(0),
            )
            .unwrap();
        assert_eq!(done, 1);
        let ledger = Connection::open(dir.join("governance/workers.db")).unwrap();
        let receipt = ledger
            .query_row(
                "SELECT decision FROM decisions WHERE route='kanban' AND run=? AND attempt=?",
                (&denied.operation, denied.attempt),
                |r| r.get::<_, String>(0),
            )
            .unwrap();
        assert_eq!(receipt, "unavailable");
    }
    std::fs::remove_dir_all(dir).unwrap();
}

#[test]
fn approval_reference_is_bounded_and_an_operation_cannot_be_retagged() {
    let base = std::env::temp_dir().join(uuid::Uuid::new_v4().to_string());
    let home = base.join("check-board");
    let lease = guard(&home).unwrap();
    assert!(approve(&home, "first", Some("run this".into())).is_err());
    approve(&home, "first", Some("a".repeat(40))).unwrap();
    assert!(approve(&home, "first", Some("b".repeat(40))).is_err());
    drop(lease);
    fs::remove_dir_all(base).unwrap();
}
