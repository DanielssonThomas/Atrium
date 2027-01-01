use super::{storage, Journal, Result};
use rusqlite::params;

impl Journal {
    pub fn replace_foreground(
        &self,
        expected: &str,
        next: &str,
        request: &str,
        replacement: Option<(String, String)>,
    ) -> Result<()> {
        let tx = self.0.unchecked_transaction().map_err(storage)?;
        tx.execute_batch("CREATE TABLE IF NOT EXISTS transitions(
            previous TEXT PRIMARY KEY, destination TEXT UNIQUE, request TEXT UNIQUE, changed INTEGER DEFAULT(unixepoch())
        )").map_err(storage)?;
        let changed = tx
            .execute(
                "UPDATE binding SET value=? WHERE key='session' AND value=? AND NOT EXISTS
        (SELECT 1 FROM turns WHERE session=? AND outcome IS NULL)
        AND NOT EXISTS (SELECT 1 FROM transitions WHERE previous=?)",
                params![next, expected, expected, next],
            )
            .map_err(storage)?;
        if changed != 1 {
            return Err("Conversation changed. Reconnect before continuing.".into());
        }
        if let Some((previous, updated)) = replacement {
            let changed = tx
                .execute(
                    "UPDATE binding SET value=? WHERE key='binding' AND value=?",
                    params![updated, previous],
                )
                .map_err(storage)?;
            if changed != 1 {
                return Err("Local setup changed. Reconnect before continuing.".into());
            }
        }
        tx.execute(
            "INSERT INTO transitions(previous,destination,request) VALUES(?,?,?)",
            params![expected, next, request],
        )
        .map_err(storage)?;
        tx.execute(
            "INSERT OR REPLACE INTO binding(key,value) VALUES ('request',?)",
            [request],
        )
        .map_err(storage)?;
        tx.execute(
            "DELETE FROM binding WHERE key='restart' OR key GLOB 'restart:*'",
            [],
        )
        .map_err(storage)?;
        tx.commit().map_err(storage)
    }
}
