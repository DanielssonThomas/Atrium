use super::{measurements, wire::Usage, Result};
use rusqlite::{params, Connection, OptionalExtension};
use serde_json::Value;
use sha2::{Digest, Sha256};
use std::path::Path;

pub struct Journal(Connection);
mod foreground;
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
        Ok(Self(db))
    }
    pub fn get(&self, key: &str) -> Result<Option<String>> {
        self.0
            .query_row("SELECT value FROM binding WHERE key=?", [key], |r| r.get(0))
            .optional()
            .map_err(storage)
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
        measurements::record(&tx, session, admission, usage).map_err(storage)?;
        tx.commit().map_err(storage)
    }
    pub fn usage(&self) -> Result<Usage> {
        measurements::report(&self.0).map_err(storage)
    }
    pub fn activity(&self) -> Result<Vec<super::wire::Day>> {
        measurements::activity(&self.0).map_err(storage)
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
    pub fn clear_usage(&self) -> Result<Usage> {
        measurements::clear(&self.0).map_err(storage)?;
        self.usage()
    }
}
