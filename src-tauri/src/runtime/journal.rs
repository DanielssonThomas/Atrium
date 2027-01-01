use super::{measurements, wire::Usage, Result};
use rusqlite::{params, Connection, OptionalExtension};
use serde_json::Value;
use sha2::{Digest, Sha256};
use std::path::Path;

pub struct Journal(Connection);
mod foreground;
pub(super) mod handoff;
mod observations;
fn storage(_: rusqlite::Error) -> String {
    "Could not update the local operation journal. Check storage and reopen Atrium.".into()
}

impl Journal {
    pub fn open(path: &Path) -> Result<Self> {
        let db = Connection::open(path).map_err(storage)?;
        db.execute_batch("PRAGMA synchronous=FULL;
    CREATE TABLE IF NOT EXISTS binding(key TEXT PRIMARY KEY, value TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS turns(id TEXT PRIMARY KEY, session TEXT NOT NULL, digest BLOB NOT NULL,
      admission TEXT UNIQUE, outcome TEXT, started INTEGER DEFAULT(unixepoch()), settled INTEGER);
    CREATE UNIQUE INDEX IF NOT EXISTS one_pending ON turns(session) WHERE outcome IS NULL;").map_err(storage)?;
        measurements::init(&db).map_err(storage)?;
        foreground::init(&db).map_err(storage)?;
        handoff::init(&db).map_err(storage)?;
        Ok(Self(db))
    }
    pub fn last_tokens(&self, session: &str) -> Result<(Option<u32>, Option<u32>)> {
        self.0
            .query_row(
                "SELECT u.input,u.output FROM turns t LEFT JOIN conversation_usage_v1 u
             ON u.session=t.session AND u.admission=t.admission
             WHERE t.session=? AND t.outcome IS NOT NULL ORDER BY t.rowid DESC LIMIT 1",
                [session],
                |row| Ok((row.get(0)?, row.get(1)?)),
            )
            .optional()
            .map(|r| r.unwrap_or_default())
            .map_err(storage)
    }
    pub fn get(&self, key: &str) -> Result<Option<String>> {
        self.0
            .query_row("SELECT value FROM binding WHERE key=?", [key], |r| r.get(0))
            .optional()
            .map_err(storage)
    }
    pub(super) fn share_preferences(&self) -> Result<bool> {
        Ok(self.get("share_preferences")?.as_deref() == Some("1"))
    }
    pub(super) fn set_sharing(&self, enabled: bool) -> Result<()> {
        self.0.execute("INSERT INTO binding(key,value) VALUES ('share_preferences',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value",
            [if enabled { "1" } else { "0" }]).map_err(storage)?;
        Ok(())
    }
    pub fn bind(&self, key: &str, value: &str) -> Result<()> {
        self.0
            .execute("INSERT OR IGNORE INTO binding VALUES(?,?)", [key, value])
            .map_err(storage)?;
        if self.get(key)?.as_deref() != Some(value) {
            return Err(
                "Saved runtime or session differs. Restore the original binding before sending."
                    .into(),
            );
        }
        Ok(())
    }
    pub fn begin(&self, id: &str, session: &str, text: &str) -> Result<()> {
        let digest = Sha256::digest(text.as_bytes());
        self.0
            .execute(
                "INSERT INTO turns(id,session,digest) VALUES(?,?,?)",
                params![id, session, &digest[..]],
            )
            .map_err(|_| {
                "Could not reserve this turn. Check the original submission before retrying."
            })?;
        Ok(())
    }
    pub fn pending(&self, session: &str) -> Result<Option<(String, Option<String>)>> {
        self.0
            .query_row(
                "SELECT id,admission FROM turns WHERE session=? AND outcome IS NULL",
                [session],
                |r| Ok((r.get(0)?, r.get(1)?)),
            )
            .optional()
            .map_err(storage)
    }
    pub fn admit(&self, id: &str, admission: &str) -> Result<()> {
        if self
            .0
            .execute(
                "UPDATE turns SET admission=? WHERE id=? AND admission IS NULL AND outcome IS NULL",
                [admission, id],
            )
            .map_err(storage)?
            != 1
        {
            return Err("Unconfirmed submission. Automatic resending is blocked.".into());
        }
        Ok(())
    }
    pub fn settle(
        &self,
        session: &str,
        admission: &str,
        outcome: &str,
        usage: &Value,
    ) -> Result<()> {
        let tx = self.0.unchecked_transaction().map_err(storage)?;
        let n = tx
            .execute(
                "UPDATE turns SET outcome=?,settled=unixepoch()
            WHERE session=? AND admission=? AND outcome IS NULL",
                params![outcome, session, admission],
            )
            .map_err(storage)?;
        if n != 1 {
            return Err("Receipt does not match the pending admission.".into());
        }
        let binding = super::setup::binding(self)?;
        let route = binding
            .as_ref()
            .map(|saved| (saved.model.as_str(), saved.provider));
        tx.execute("DELETE FROM handoff_v1 WHERE destination=?", [session])
            .map_err(storage)?;
        measurements::record(&tx, session, admission, usage, route, outcome).map_err(storage)?;
        tx.commit().map_err(storage)
    }
    pub fn usage(&self) -> Result<Usage> {
        measurements::report(&self.0).map_err(storage)
    }
    pub fn activity(&self) -> Result<Vec<super::wire::Day>> {
        measurements::activity(&self.0).map_err(storage)
    }
    pub fn routes(&self) -> Result<Vec<super::wire::Route>> {
        measurements::routes(&self.0).map_err(storage)
    }
    pub fn last_outcome(&self, session: &str) -> Result<Option<String>> {
        self.0
            .query_row(
                "SELECT outcome FROM turns WHERE session=? ORDER BY rowid DESC LIMIT 1",
                [session],
                |row| row.get(0),
            )
            .optional()
            .map(Option::flatten)
            .map_err(storage)
    }
    pub fn clear_matching(&self, filter: &super::wire::RouteFilter) -> Result<Usage> {
        measurements::clear_filtered(&self.0, filter).map_err(storage)?;
        self.usage()
    }
    pub fn clear_usage(&self) -> Result<Usage> {
        measurements::clear(&self.0).map_err(storage)?;
        self.usage()
    }
}

#[cfg(test)]
mod route_tests {
    use super::*;
    use serde_json::json;

    fn settle(db: &Journal, id: &str, outcome: &str, usage: Value) {
        db.begin(id, "s", "private").unwrap();
        db.admit(id, id).unwrap();
        db.settle("s", id, outcome, &usage).unwrap();
        assert!(db.settle("s", id, outcome, &usage).is_err());
    }

    #[test]
    fn routes_capture_only_the_model_and_known_outcomes_at_settlement() {
        let db = Journal::open(Path::new(":memory:")).unwrap();
        settle(&db, "a", "private detail", Value::Null);
        db.bind(
            "binding",
            r#"{"exe":"private","digest":[],"automatic":false,"model":"local"}"#,
        )
        .unwrap();
        settle(
            &db,
            "b",
            "completed",
            json!({"input_tokens":4,"output_tokens":0}),
        );
        settle(&db, "c", "completed", json!({"input_tokens":7}));
        settle(&db, "d", "failed", Value::Null);
        db.0.execute("UPDATE conversation_usage_v1 SET measured=86400", [])
            .unwrap();
        let routes = db.routes().unwrap();
        assert_eq!(routes.len(), 3);
        assert!(routes.iter().all(|route| route.date == "1970-01-02"));
        let unknown = routes.iter().find(|r| r.model.is_none()).unwrap();
        assert_eq!(unknown.outcome, "unknown");
        assert_eq!((unknown.input, unknown.output), (None, None));
        let completed = routes.iter().find(|r| r.outcome == "completed").unwrap();
        assert_eq!(completed.model.as_deref(), Some("local"));
        assert_eq!(
            (
                completed.turns,
                completed.covered,
                completed.input,
                completed.output
            ),
            (2, 1, Some(4), Some(0))
        );
        assert!(routes.iter().any(|r| r.outcome == "failed" && r.turns == 1));
        db.clear_usage().unwrap();
        db.clear_usage().unwrap();
        assert!(db.routes().unwrap().is_empty());
        assert!(db.begin("a", "s", "private").is_err());
    }
}
