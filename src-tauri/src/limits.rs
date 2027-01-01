use crate::{runtime::Result, trusted};
use rusqlite::Connection;
use serde::{Deserialize, Serialize};
use tauri::{Manager, Webview};

pub mod broker;
#[cfg(test)]
mod tests;

const UNAVAILABLE: &str = "Cloud limits unavailable. Voice remains local.";

#[cfg(test)]
mod preference_tests {
    use super::*;
    #[test]
    fn exact_cents_and_reset_leave_receipts_untouched() {
        let db = Connection::open_in_memory().unwrap();
        db.execute_batch("CREATE TABLE receipts(amount INTEGER);INSERT INTO receipts VALUES(29);")
            .unwrap();
        let defaults = read(&db).unwrap();
        assert_eq!(
            (
                defaults.idle_seconds,
                defaults.session_seconds,
                defaults.daily_cents,
                defaults.monthly_cents,
                defaults.warning_percent
            ),
            (15, 300, 100, 2000, 80)
        );
        let changed = Limits {
            daily_cents: 0,
            monthly_cents: 29,
            ..defaults
        };
        save(&db, changed).unwrap();
        assert_eq!(read(&db).unwrap(), changed);
        for bad in [
            Limits {
                session_seconds: 0,
                ..defaults
            },
            Limits {
                idle_seconds: -1,
                ..defaults
            },
            Limits {
                monthly_cents: -1,
                ..defaults
            },
            Limits {
                warning_percent: 100,
                ..defaults
            },
            Limits {
                warning_percent: 0,
                ..defaults
            },
        ] {
            assert!(save(&db, bad).is_err());
            assert_eq!(read(&db).unwrap(), changed);
        }
        save(&db, Limits::default()).unwrap();
        assert_eq!(read(&db).unwrap(), defaults);
        assert_eq!(
            db.query_row("SELECT amount FROM receipts", [], |row| row
                .get::<_, i64>(0))
                .unwrap(),
            29
        );
        db.execute("UPDATE preferences SET body='bad'", []).unwrap();
        assert!(read(&db).is_err());
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
#[cfg_attr(test, derive(ts_rs::TS))]
pub struct Limits {
    idle_seconds: i32,
    session_seconds: i32,
    daily_cents: i32,
    monthly_cents: i32,
    warning_percent: i32,
}
impl Default for Limits {
    fn default() -> Self {
        Self {
            idle_seconds: 15,
            session_seconds: 300,
            daily_cents: 100,
            monthly_cents: 2000,
            warning_percent: 80,
        }
    }
}
impl Limits {
    fn validate(self) -> Result<Self> {
        if self.idle_seconds < 1
            || self.session_seconds < 1
            || self.daily_cents < 0
            || self.monthly_cents < 0
            || !(1..100).contains(&self.warning_percent)
        {
            return Err("Invalid limits. Voice remains local.".into());
        }
        Ok(self)
    }
}

fn init(db: &Connection) -> Result<()> {
    db.execute_batch("CREATE TABLE IF NOT EXISTS preferences(singleton INTEGER PRIMARY KEY CHECK(singleton=1), body TEXT NOT NULL)").map_err(|_|UNAVAILABLE.into())
}
fn read(db: &Connection) -> Result<Limits> {
    use rusqlite::OptionalExtension;
    init(db)?;
    let saved: Option<String> = db
        .query_row(
            "SELECT body FROM preferences WHERE singleton=1",
            [],
            |row| row.get(0),
        )
        .optional()
        .map_err(|_| UNAVAILABLE)?;
    match saved {
        None => Ok(Limits::default()),
        Some(raw) => serde_json::from_str::<Limits>(&raw)
            .map_err(|_| UNAVAILABLE)?
            .validate(),
    }
}
fn save(db: &Connection, limits: Limits) -> Result<Limits> {
    let value = limits.validate()?;
    init(db)?;
    let body = serde_json::to_string(&value).map_err(|_| UNAVAILABLE)?;
    db.execute("INSERT INTO preferences VALUES(1,?1) ON CONFLICT(singleton) DO UPDATE SET body=excluded.body",[body]).map_err(|_|UNAVAILABLE)?;
    Ok(value)
}
async fn access<T: Send + 'static>(
    view: Webview,
    action: impl FnOnce(&mut Connection) -> Result<T> + Send + 'static,
) -> Result<T> {
    trusted(&view)?;
    let dir = view.path().app_local_data_dir().map_err(|_| UNAVAILABLE)?;
    tauri::async_runtime::spawn_blocking(move || {
        std::fs::create_dir_all(&dir).map_err(|_| UNAVAILABLE)?;
        let mut db = Connection::open(dir.join("live.sqlite3")).map_err(|_| UNAVAILABLE)?;
        action(&mut db)
    })
    .await
    .map_err(|_| UNAVAILABLE)?
}
#[tauri::command]
pub async fn read_limits(webview: Webview) -> Result<Limits> {
    access(webview, |db| read(db)).await
}
#[tauri::command]
pub async fn save_limits(webview: Webview, settings: Option<Limits>) -> Result<Limits> {
    access(webview, move |db| {
        let tx = db
            .transaction_with_behavior(rusqlite::TransactionBehavior::Immediate)
            .map_err(|_| UNAVAILABLE)?;
        let result = save(&tx, settings.unwrap_or_default())?;
        broker::changed(&tx, result).map_err(|_| UNAVAILABLE)?;
        tx.commit().map_err(|_| UNAVAILABLE)?;
        Ok(result)
    })
    .await
}
