use super::broker::{exercise, Action::*, Stamp};
use super::{save, Connection, Limits};

fn at(day: &str, tick: i64) -> Stamp {
    Stamp {
        day: day.into(),
        tick,
        zone: "test".into(),
        boot: "boot".into(),
        epoch: tick,
    }
}
fn now(t: i64) -> Stamp {
    at("2027-01-01", t)
}

#[test]
fn shared_holds_survive_restart_and_late_receipts_settle_once() {
    let path = std::env::temp_dir().join(uuid::Uuid::new_v4().to_string());
    let mut db = Connection::open(&path).unwrap();
    save(
        &db,
        Limits {
            daily_cents: 5,
            ..Limits::default()
        },
    )
    .unwrap();
    let a = exercise(&mut db, Start, now(1)).unwrap();
    let id = a.session.unwrap();
    let delegated = exercise(
        &mut db,
        Delegate {
            session: id.clone(),
            event: "item1".into(),
        },
        now(2),
    )
    .unwrap();
    assert!(delegated.fresh);
    let operation = delegated.operation.unwrap();
    let duplicate = exercise(
        &mut db,
        Delegate {
            session: id.clone(),
            event: "item1".into(),
        },
        now(2),
    )
    .unwrap();
    assert!(!duplicate.fresh);
    assert_eq!(operation, duplicate.operation.unwrap());
    assert_eq!(delegated.day.reserved, 40000);
    let b = exercise(&mut db, Start, now(3)).unwrap();
    assert!(b.session.is_none());
    assert_eq!(b.reason, "Daily limit");
    exercise(&mut db, Stop { session: id }, now(4)).unwrap();
    drop(db);
    let mut db = Connection::open(&path).unwrap();
    let status = exercise(&mut db, Status, now(5)).unwrap();
    assert_eq!(status.day.reserved, 20000);
    let late = exercise(
        &mut db,
        Settle {
            operation: operation.clone(),
        },
        now(6),
    )
    .unwrap();
    let duplicate = exercise(&mut db, Settle { operation }, now(7)).unwrap();
    assert_eq!(late.day.settled, duplicate.day.settled);
    assert_eq!(late.day.reserved, 0);
    assert!(late.day.settled > 0);
    drop(db);
    std::fs::remove_file(path).unwrap();
}

#[test]
fn periods_are_pinned_and_outstanding_work_stays_funded() {
    let mut db = Connection::open_in_memory().unwrap();
    save(
        &db,
        Limits {
            monthly_cents: 4,
            ..Limits::default()
        },
    )
    .unwrap();
    let id = exercise(&mut db, Start, now(1)).unwrap().session.unwrap();
    let claim = exercise(
        &mut db,
        Delegate {
            session: id,
            event: "job".into(),
        },
        now(2),
    )
    .unwrap();
    let next = exercise(&mut db, Start, at("2027-01-02", 86401)).unwrap();
    assert_eq!(next.reason, "Monthly limit");
    assert!(exercise(&mut db, Start, now(2)).is_err());
    let next = exercise(&mut db, Status, at("2027-02-01", 3000000)).unwrap();
    assert_eq!(next.day.reserved, 20000);
    assert_eq!(next.month.reserved, 20000);
    let late = exercise(
        &mut db,
        Settle {
            operation: claim.operation.unwrap(),
        },
        at("2027-02-01", 3000001),
    )
    .unwrap();
    assert_eq!(late.month.reserved, 0);
    assert_eq!(late.month.settled, 0);
}

#[test]
fn warnings_are_once_and_simultaneous_cutoffs_close_once() {
    let mut db = Connection::open_in_memory().unwrap();
    save(
        &db,
        Limits {
            daily_cents: 5,
            warning_percent: 40,
            session_seconds: 15,
            ..Limits::default()
        },
    )
    .unwrap();
    let first = exercise(&mut db, Start, now(1)).unwrap();
    assert!(first.warning);
    let id = first.session.unwrap();
    let pulse = |t| {
        (
            Poll {
                session: id.clone(),
            },
            now(t),
        )
    };
    let (a, t) = pulse(2);
    let second = exercise(&mut db, a, t).unwrap();
    assert!(!second.warning && second.session.is_some());
    let (a, t) = pulse(16);
    let closed = exercise(&mut db, a, t).unwrap();
    assert_eq!(closed.reason, "Session duration");
    assert!(closed.session.is_none());
    let (a, t) = pulse(17);
    assert_eq!(
        exercise(&mut db, a, t).unwrap().day.settled,
        closed.day.settled
    );
}

#[test]
fn reduced_limits_and_activity_never_restart_capture() {
    let mut db = Connection::open_in_memory().unwrap();
    let id = exercise(&mut db, Start, now(1)).unwrap().session.unwrap();
    exercise(
        &mut db,
        Dialogue {
            session: id.clone(),
        },
        now(14),
    )
    .unwrap();
    assert!(exercise(
        &mut db,
        Poll {
            session: id.clone()
        },
        now(20)
    )
    .unwrap()
    .session
    .is_some());
    assert_eq!(
        exercise(&mut db, Poll { session: id }, now(29))
            .unwrap()
            .reason,
        "Inactivity"
    );
    let id = exercise(&mut db, Start, now(30)).unwrap().session.unwrap();
    save(
        &db,
        Limits {
            daily_cents: 0,
            ..Limits::default()
        },
    )
    .unwrap();
    assert_eq!(
        exercise(
            &mut db,
            Poll {
                session: id.clone()
            },
            now(31)
        )
        .unwrap()
        .reason,
        "Daily limit"
    );
    save(&db, Limits::default()).unwrap();
    assert!(exercise(&mut db, Poll { session: id }, now(32))
        .unwrap()
        .session
        .is_none());
}

#[test]
fn separate_hosts_cannot_release_another_live_reservation() {
    let mut db = Connection::open_in_memory().unwrap();
    let start = exercise(&mut db, Start, now(5)).unwrap();
    let mut other = now(6);
    other.boot = "other".into();
    let foreign = exercise(&mut db, Status, other).unwrap();
    assert_eq!(foreign.day.reserved, start.day.reserved);
    let granted = exercise(
        &mut db,
        Poll {
            session: start.session.unwrap(),
        },
        now(7),
    )
    .unwrap();
    assert!(granted.session.is_some());
}

#[test]
fn competing_connections_admit_only_one_funded_session() {
    let path = std::env::temp_dir().join(uuid::Uuid::new_v4().to_string());
    save(
        &Connection::open(&path).unwrap(),
        Limits {
            daily_cents: 3,
            ..Limits::default()
        },
    )
    .unwrap();
    let barrier = std::sync::Barrier::new(2);
    std::thread::scope(|s| {
        let start = |owner: &str| {
            let mut connection = Connection::open(&path).unwrap();
            let mut stamp = now(1);
            stamp.boot = owner.into();
            barrier.wait();
            exercise(&mut connection, Start, stamp).unwrap()
        };
        let left = s.spawn(move || start("one"));
        let right = start("two");
        assert_ne!(
            left.join().unwrap().session.is_some(),
            right.session.is_some()
        );
    });
    std::fs::remove_file(path).unwrap();
}
