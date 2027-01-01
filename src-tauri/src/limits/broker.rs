//! The installed broker accepts only a fixed-price rehearsal. The renderer cannot supply
//! an account, price, task text, payment authority or transport.
use super::{read, Limits, UNAVAILABLE};
use rusqlite::{params, Connection, OptionalExtension, Result, TransactionBehavior};
use serde::{Deserialize, Serialize};
use std::sync::LazyLock;
use uuid::Uuid;
use windows::Win32::System::SystemInformation::GetTickCount64;

pub(super) struct Stamp {
    pub day: String,
    pub zone: String,
    pub epoch: i64,
    pub tick: i64,
    pub boot: String,
}
impl Stamp {
    fn now(db: &Connection) -> Result<Self> {
        use windows::Win32::System::Time::{
            GetDynamicTimeZoneInformation, DYNAMIC_TIME_ZONE_INFORMATION,
        };
        static PROCESS: LazyLock<String> = LazyLock::new(|| Uuid::new_v4().to_string());
        let mut info = DYNAMIC_TIME_ZONE_INFORMATION::default();
        if unsafe { GetDynamicTimeZoneInformation(&mut info) } == u32::MAX {
            return Err(rusqlite::Error::InvalidQuery);
        }
        let name = String::from_utf16_lossy(&info.TimeZoneKeyName);
        let zone = name.trim_end_matches('\0').to_string();
        let (day, epoch) = db.query_row("SELECT date('now','localtime'),unixepoch()", [], |r| {
            Ok((r.get(0)?, r.get(1)?))
        })?;
        Ok(Self {
            day,
            epoch,
            zone,
            tick: (unsafe { GetTickCount64() } / 1000) as i64,
            boot: PROCESS.clone(),
        })
    }
}
#[derive(Deserialize)]
#[serde(tag = "action", rename_all = "lowercase", deny_unknown_fields)]
pub enum Action {
    Status,
    Start,
    Poll { session: String },
    Dialogue { session: String },
    Delegate { session: String, event: String },
    Settle { operation: String },
    Stop { session: String },
}
#[derive(Serialize, Debug)]
pub struct Period {
    pub settled: i64,
    pub reserved: i64,
    pub remaining: i64,
    pub reset: String,
    pub warned: bool,
}
#[derive(Serialize, Debug)]
pub struct Report {
    pub day: Period,
    pub month: Period,
    pub session: Option<String>,
    pub operation: Option<String>,
    pub fresh: bool,
    pub elapsed: i64,
    pub warning: bool,
    pub reason: String,
    zone: String,
    last: String,
    proposed: i64,
}
fn schema(db: &Connection) -> Result<()> {
    db.execute_batch("CREATE TABLE IF NOT EXISTS rehearsal_clock(
        id INTEGER PRIMARY KEY CHECK(id=1),day TEXT,epoch INTEGER,zone TEXT);
        CREATE TABLE IF NOT EXISTS rehearsal_connections(
        id TEXT PRIMARY KEY,boot TEXT,day TEXT,started INTEGER,last INTEGER,reason TEXT,closed INTEGER);
        CREATE TABLE IF NOT EXISTS rehearsal_holds(
        id TEXT PRIMARY KEY,connection TEXT,event TEXT,day TEXT,category TEXT,
        reserved INTEGER,settled INTEGER,UNIQUE(connection,event,category));
        CREATE TABLE IF NOT EXISTS rehearsal_warnings(period TEXT PRIMARY KEY);")
}
fn period(db: &Connection, key: &str, cents: i32, percent: i32) -> Result<Period> {
    // Keep outstanding work funded across midnight until the original receipt is reconciled.
    let (settled, reserved): (i64, i64) = db.query_row(
        "SELECT coalesce(sum(settled) FILTER (WHERE substr(day,1,length(?1))=?1),0),
         coalesce(sum(reserved) FILTER (WHERE settled IS NULL),0) FROM rehearsal_holds",
        [key],
        |r| Ok((r.get(0)?, r.get(1)?)),
    )?;
    let limit = i64::from(cents) * 10000;
    let used = settled + reserved;
    let warned = limit > 0 && used * 100 >= limit * i64::from(percent);
    let reset = db.query_row(
        "SELECT CASE WHEN length(?1)=7 THEN date(?1||'-01','+1 month') ELSE date(?1,'+1 day') END",
        [key],
        |r| r.get(0),
    )?;
    Ok(Period {
        settled,
        reserved,
        remaining: (limit - used).max(0),
        reset,
        warned,
    })
}
fn exposure(db: &Connection, stamp: &Stamp, limits: Limits) -> Result<(Period, Period)> {
    Ok((
        period(db, &stamp.day, limits.daily_cents, limits.warning_percent)?,
        period(
            db,
            &stamp.day[..7],
            limits.monthly_cents,
            limits.warning_percent,
        )?,
    ))
}
fn refuse(day: &Period, month: &Period, upper: i64) -> Option<&'static str> {
    if upper <= 0 {
        Some("Unbounded charge")
    } else if day.remaining < upper {
        Some("Daily limit")
    } else if month.remaining < upper {
        Some("Monthly limit")
    } else {
        None
    }
}

// Each rehearsal event reserves integer microdollars including standby and shutdown or tools.
const BOUND: i64 = 20_000;
fn reserve(
    db: &Connection,
    session: &str,
    event: &str,
    day: &str,
    categories: [&str; 2],
) -> Result<String> {
    let id = Uuid::new_v4().to_string();
    for (category, amount) in categories.into_iter().zip([BOUND * 3 / 4, BOUND / 4]) {
        db.execute(
            "INSERT INTO rehearsal_holds VALUES(?,?,?,?,?,?,NULL)",
            params![
                format!("{id}:{category}"),
                session,
                event,
                day,
                category,
                amount
            ],
        )?;
    }
    Ok(id)
}
fn close(db: &Connection, session: &str, reason: &str, epoch: i64) -> Result<()> {
    if db.execute(
        "UPDATE rehearsal_connections SET reason=?,closed=? WHERE id=? AND reason IS NULL",
        params![reason, epoch, session],
    )? == 1
    {
        db.execute("UPDATE rehearsal_holds SET settled=reserved/4 WHERE connection=? AND category IN ('audio','standby') AND settled IS NULL",[session])?;
    }
    Ok(())
}
pub(super) fn changed(db: &Connection, limits: Limits) -> Result<()> {
    schema(db)?;
    expire(db, &Stamp::now(db)?, limits)
}
fn expire(db: &Connection, stamp: &Stamp, limits: Limits) -> Result<()> {
    let (day, month) = exposure(db, stamp, limits)?;
    let daily = day.reserved + day.settled >= i64::from(limits.daily_cents) * 10000;
    let monthly = month.reserved + month.settled >= i64::from(limits.monthly_cents) * 10000;
    let mut statement = db.prepare(
        "SELECT id,boot,started,last,day FROM rehearsal_connections WHERE reason IS NULL",
    )?;
    let rows = statement.query_map([], |r| {
        Ok((
            r.get::<_, String>(0)?,
            r.get::<_, String>(1)?,
            r.get::<_, i64>(2)?,
            r.get::<_, i64>(3)?,
            r.get::<_, String>(4)?,
        ))
    })?;
    for row in rows {
        let (id, _owner, start, last, date) = row?;
        let reason = if stamp.tick < last {
            "Restart"
        } else if stamp.tick - start >= i64::from(limits.session_seconds) {
            "Session duration"
        } else if stamp.tick - last >= i64::from(limits.idle_seconds) {
            "Inactivity"
        } else if daily {
            "Daily limit"
        } else if monthly {
            "Monthly limit"
        } else if date != stamp.day {
            "Period boundary"
        } else {
            continue;
        };
        close(db, &id, reason, stamp.epoch)?;
    }
    Ok(())
}

pub(super) fn exercise(db: &mut Connection, action: Action, stamp: Stamp) -> Result<Report> {
    use Action::*;
    let db = db.transaction_with_behavior(TransactionBehavior::Immediate)?;
    schema(&db)?;
    let limits = read(&db).map_err(|_| rusqlite::Error::InvalidQuery)?;
    let current = &stamp.day;
    if stamp.zone.is_empty()
        || db.execute(
            "INSERT INTO rehearsal_clock VALUES(1,?,?,?)
      ON CONFLICT(id) DO UPDATE SET day=excluded.day,epoch=excluded.epoch
      WHERE day<=excluded.day AND epoch<=excluded.epoch AND zone=excluded.zone",
            params![current, stamp.epoch, stamp.zone],
        )? != 1
    {
        return Err(rusqlite::Error::InvalidQuery);
    }
    expire(&db, &stamp, limits)?;
    let (day, month) = exposure(&db, &stamp, limits)?;
    let mut active = None;
    let mut operation = None;
    let mut fresh = false;
    let mut elapsed = 0;
    let mut reason = String::new();
    match &action {
        Status => (),
        Start => {
            if let Some(why) = refuse(&day, &month, BOUND) {
                reason = why.into()
            } else {
                let id = Uuid::new_v4().to_string();
                db.execute(
                    "INSERT INTO rehearsal_connections VALUES(?,?,?,?,?,NULL,NULL)",
                    params![id, stamp.boot, current, stamp.tick, stamp.tick],
                )?;
                reserve(&db, &id, "", current, ["audio", "standby"])?;
                active = Some(id);
            }
        }
        Settle { operation: id } => {
            // A rehearsal receipt can only release its own outstanding hold once.
            let count=db.execute("UPDATE rehearsal_holds SET settled=reserved/2 WHERE id IN (?1,?2) AND settled IS NULL",
                params![format!("{id}:reasoning"),format!("{id}:tools")])?;
            if count == 2 {
                operation = Some(id.clone())
            }
        }
        Poll { session } | Stop { session } | Dialogue { session } | Delegate { session, .. } => {
            let (start, closed): (i64, Option<String>) = db.query_row(
                "SELECT started,reason FROM rehearsal_connections WHERE id=? AND boot=?",
                params![session, stamp.boot],
                |r| Ok((r.get(0)?, r.get(1)?)),
            )?;
            elapsed = (stamp.tick - start).max(0);
            if let Some(why) = closed {
                reason = why
            } else {
                match &action {
                    Stop { .. } => reason = "Local return".into(),
                    Dialogue { .. } => {
                        db.execute(
                            "UPDATE rehearsal_connections SET last=? WHERE id=?",
                            params![stamp.tick, session],
                        )?;
                    }
                    Delegate { event, .. } => {
                        if event.is_empty()
                            || event.len() > 100
                            || !event
                                .bytes()
                                .all(|b| b.is_ascii_alphanumeric() || b"-_".contains(&b))
                        {
                            return Err(rusqlite::Error::InvalidQuery);
                        }
                        operation=db.query_row("SELECT substr(id,1,36) FROM rehearsal_holds WHERE connection=? AND event=? AND category='reasoning'",
                            params![session,event],|r|r.get(0)).optional()?;
                        if operation.is_none() {
                            if let Some(why) = refuse(&day, &month, BOUND) {
                                reason = why.into()
                            } else {
                                fresh = true;
                                operation = Some(reserve(
                                    &db,
                                    session,
                                    event,
                                    current,
                                    ["reasoning", "tools"],
                                )?);
                            }
                        }
                    }
                    _ => (),
                }
                if reason.is_empty() {
                    active = Some(session.clone())
                } else {
                    close(&db, session, &reason, stamp.epoch)?;
                }
            }
        }
    }
    let (day, month) = exposure(&db, &stamp, limits)?;
    let mut warning = false;
    for (period, key) in [(&day, current.as_str()), (&month, &current[..7])] {
        if period.warned
            && db.execute("INSERT OR IGNORE INTO rehearsal_warnings VALUES(?)", [key])? == 1
        {
            warning = true;
        }
    }
    let last=db.query_row("SELECT reason FROM rehearsal_connections WHERE reason IS NOT NULL ORDER BY closed DESC,rowid DESC LIMIT 1",[],|r|r.get(0)).optional()?.unwrap_or_default();
    db.commit()?;
    Ok(Report {
        day,
        month,
        session: active,
        operation,
        fresh,
        elapsed,
        warning,
        reason,
        zone: stamp.zone,
        last,
        proposed: BOUND,
    })
}

#[tauri::command]
pub async fn live_rehearsal(
    webview: tauri::Webview,
    request: Action,
) -> crate::runtime::Result<Report> {
    super::access(webview, move |db| {
        let stamp = Stamp::now(db).map_err(|_| UNAVAILABLE)?;
        exercise(db, request, stamp).map_err(|_| {
            "Rehearsal unavailable. Check your clock, time zone and local storage.".into()
        })
    })
    .await
}
