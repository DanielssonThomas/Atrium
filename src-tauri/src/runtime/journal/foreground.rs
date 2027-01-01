//! Store only conversation identity, route and size. Hermes owns the text.
//! The old transitions table records the original one-way restarts. Keep it
//! intact and consult it when rejecting reuse of a new-session ID.
use super::{storage, Journal, Result};
use crate::runtime::{setup, wire::Archived};
use rusqlite::{params, Connection, OptionalExtension};

const CHANGED: &str = "The conversation changed. Reconnect before continuing.";
pub(super) fn init(db: &Connection) -> rusqlite::Result<()> {
    db.execute_batch("CREATE TABLE IF NOT EXISTS transitions(
        previous TEXT PRIMARY KEY, destination TEXT UNIQUE, request TEXT UNIQUE, changed INTEGER DEFAULT(unixepoch()));
        CREATE TABLE IF NOT EXISTS created_v2(
        destination TEXT PRIMARY KEY, previous TEXT NOT NULL, request TEXT NOT NULL UNIQUE, changed INTEGER DEFAULT(unixepoch()));
        CREATE TABLE IF NOT EXISTS archived_v1(
        session TEXT PRIMARY KEY, model TEXT NOT NULL, provider TEXT NOT NULL, request TEXT,
        messages INTEGER NOT NULL, changed INTEGER NOT NULL DEFAULT(unixepoch()));")
}
impl Journal {
    pub fn conversations(&self) -> Result<Vec<Archived>> {
        let mut stmt = self
            .0
            .prepare(
                "SELECT session,model,provider,changed,messages FROM archived_v1
          WHERE session<>(SELECT value FROM binding WHERE key='session')
          ORDER BY changed DESC,rowid DESC",
            )
            .map_err(storage)?;
        let rows = stmt
            .query_map([], |r| {
                let provider: String = r.get(2)?;
                Ok(Archived {
                    session: r.get(0)?,
                    model: r.get(1)?,
                    provider: serde_json::from_str(&provider)
                        .map_err(|_| rusqlite::Error::InvalidQuery)?,
                    changed: r.get(3)?,
                    messages: r.get(4)?,
                })
            })
            .map_err(storage)?;
        rows.collect::<rusqlite::Result<_>>().map_err(storage)
    }

    // Only a new conversation has a new creation request. Resume consumes
    // an archived row, restoring the original request in the same commit.
    pub fn replace_foreground(
        &self,
        expected: &str,
        next: &str,
        create: Option<&str>,
        replacement: Option<(String, String)>,
        messages: usize,
    ) -> Result<()> {
        self.commit_foreground(expected, next, create, replacement, messages, None)
    }

    pub(in crate::runtime) fn commit_foreground(
        &self,
        expected: &str,
        next: &str,
        create: Option<&str>,
        replacement: Option<(String, String)>,
        messages: usize,
        handoff: Option<super::handoff::Checkpoint<'_>>,
    ) -> Result<()> {
        if expected == next {
            return Err(CHANGED.into());
        }
        let tx = self.0.unchecked_transaction().map_err(storage)?;
        let changed = tx
            .execute(
                "UPDATE binding SET value=? WHERE key='session' AND value=? AND NOT EXISTS
             (SELECT 1 FROM turns WHERE session IN (?,?) AND outcome IS NULL)",
                params![next, expected, expected, next],
            )
            .map_err(storage)?;
        if changed != 1 {
            return Err(CHANGED.into());
        }
        let request = if let Some(id) = create {
            let count=tx.execute("INSERT INTO created_v2(destination,previous,request)
                SELECT ?1,?2,?3 WHERE NOT EXISTS (SELECT 1 FROM transitions WHERE previous=?1 OR destination=?1 OR request=?3)
                AND NOT EXISTS (SELECT 1 FROM archived_v1 WHERE session=?1)",
                params![next,expected,id]).map_err(storage)?;
            if count != 1 {
                return Err(CHANGED.into());
            }
            Some(id.to_owned())
        } else {
            let request: Option<String> = tx
                .query_row(
                    "DELETE FROM archived_v1 WHERE session=? RETURNING request",
                    [next],
                    |r| r.get(0),
                )
                .optional()
                .map_err(storage)?
                .ok_or(CHANGED)?;
            request
        };
        if let Some(b) = setup::binding(self)? {
            let provider = serde_json::to_string(&b.provider).map_err(|_| CHANGED)?;
            tx.execute(
                "INSERT INTO archived_v1(session,model,provider,request,messages)
              VALUES (?,?,?,(SELECT value FROM binding WHERE key='request'),?)",
                params![expected, b.model, provider, messages],
            )
            .map_err(storage)?;
        }
        if let Some((previous, updated)) = replacement {
            if tx
                .execute(
                    "UPDATE binding SET value=? WHERE key='binding' AND value=?",
                    params![updated, previous],
                )
                .map_err(storage)?
                != 1
            {
                return Err(CHANGED.into());
            }
        }
        tx.execute(
            "DELETE FROM binding WHERE key IN ('request','restart') OR key GLOB 'restart:*'",
            [],
        )
        .map_err(storage)?;
        if let Some(id) = request {
            tx.execute("INSERT INTO binding(key,value) VALUES ('request',?)", [id])
                .map_err(storage)?;
        }
        if let Some(record) = handoff {
            record.store(&tx, expected, next, create.ok_or(CHANGED)?)?;
        }
        tx.commit().map_err(storage)
    }
}
