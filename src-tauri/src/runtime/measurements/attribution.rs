//! Optional broker receipts nested in the authenticated terminal admission.
//! Only cumulative [0,end) samples are accepted. Never add progress deltas.
use super::{counts, sum};
use crate::runtime::wire::Attribution;
use rusqlite::{params, Connection, Result};
use serde::Deserialize;
use serde_json::Value;
use sha2::{Digest, Sha256};
use std::collections::BTreeMap;

#[derive(Deserialize)]
#[serde(rename_all = "lowercase")]
enum Parent {
    Inclusive,
    Exclusive,
}

#[derive(Deserialize)]
struct Batch {
    parent: Parent,
    #[serde(default)]
    workers: Vec<Value>,
    #[serde(default)]
    voice: Vec<Value>,
}

#[derive(Clone, Copy)]
enum Source {
    Worker,
    Voice,
}

pub(super) fn init(db: &Connection) -> Result<()> {
    db.execute_batch(
        "CREATE TABLE IF NOT EXISTS attributed_usage_v1(
            session TEXT NOT NULL, admission TEXT NOT NULL, source TEXT NOT NULL,
            request BLOB NOT NULL, attempt INTEGER NOT NULL, endpoint INTEGER NOT NULL,
            input INTEGER, output INTEGER, additive INTEGER NOT NULL, quality TEXT NOT NULL,
            PRIMARY KEY(session,admission,source,request,attempt,endpoint));
        CREATE TEMP VIEW IF NOT EXISTS usage_totals AS
        WITH parts AS (
            SELECT session,admission,
            CASE WHEN count(*)=count(input+output) THEN sum(input) END AS i,
            CASE WHEN count(*)=count(input+output) THEN sum(output) END AS o
            FROM attributed_usage_v1 WHERE additive AND quality!='superseded'
            GROUP BY session,admission)
        SELECT c.measured,
          CASE WHEN p.session IS NULL THEN c.input ELSE c.input+p.i END AS input,
          CASE WHEN p.session IS NULL THEN c.output ELSE c.output+p.o END AS output
        FROM conversation_usage_v1 c LEFT JOIN parts p USING(session,admission);",
    )
}

type Tokens = (Option<u32>, Option<u32>);
type Samples = BTreeMap<([u8; 32], u32), BTreeMap<u32, Tokens>>;

fn readings(rows: &[Value]) -> Option<Samples> {
    let mut samples = Samples::new();
    for row in rows {
        let request = row["request"]
            .as_str()
            .filter(|s| !s.is_empty() && s.len() <= 256)?;
        let attempt = u32::try_from(row["attempt"].as_u64()?).ok()?;
        let end = u32::try_from(row["end"].as_u64()?)
            .ok()
            .filter(|n| *n > 0)?;
        if row
            .get("start")
            .is_some_and(|start| start.as_u64() != Some(0))
        {
            return None;
        }
        let key = (Sha256::digest(request.as_bytes()).into(), attempt);
        let value = counts(row);
        samples
            .entry(key)
            .or_default()
            .entry(end)
            .and_modify(|previous| {
                if *previous != value {
                    *previous = (None, None)
                }
            })
            .or_insert(value);
    }
    Some(samples)
}

pub(super) fn record(db: &Connection, session: &str, admission: &str, value: &Value) -> Result<()> {
    if value.is_null() {
        return Ok(());
    }
    // Malformed telemetry must never prevent settlement of a real operation.
    let parsed = || {
        let batch = Batch::deserialize(value).ok()?;
        if batch.workers.len() + batch.voice.len() > 1024 {
            return None;
        }
        Some((
            matches!(batch.parent, Parent::Exclusive),
            [
                (Source::Worker, readings(&batch.workers)?),
                (Source::Voice, readings(&batch.voice)?),
            ],
        ))
    };
    let Some((additive, groups)) = parsed() else {
        db.execute(
            "INSERT INTO attributed_usage_v1 VALUES(?,?,'unknown',X'',0,0,NULL,NULL,1,'invalid')",
            [session, admission],
        )?;
        return Ok(());
    };
    let mut insert = db.prepare("INSERT INTO attributed_usage_v1 VALUES(?,?,?,?,?,?,?,?,?,?)")?;
    for (source, group) in groups {
        let name = match source {
            Source::Worker => "worker",
            Source::Voice => "voice",
        };
        for ((key, attempt), samples) in group {
            let last = samples.keys().next_back().copied();
            let mut floor = (0, 0);
            let mut reset = false;
            for (end, (mut input, mut output)) in samples {
                reset |= input.is_some_and(|i| i < floor.0) || output.is_some_and(|o| o < floor.1);
                floor = (input.unwrap_or(floor.0), output.unwrap_or(floor.1));
                let quality = if Some(end) != last {
                    "superseded"
                } else if reset {
                    input = None;
                    output = None;
                    "reset"
                } else if input.is_none() || output.is_none() {
                    "incomplete"
                } else {
                    "observed"
                };
                insert.execute(params![
                    session, admission, name, key, attempt, end, input, output, additive, quality
                ])?;
            }
        }
    }
    Ok(())
}

pub(super) fn report(db: &Connection) -> Result<Option<Attribution>> {
    db.query_row(
        "SELECT count(*), count(input+output),
        sum(input+output) FILTER (WHERE source='worker'),
        sum(input+output) FILTER (WHERE source='voice')
        FROM attributed_usage_v1 WHERE quality!='superseded'",
        [],
        |r| {
            let receipts = r.get::<_, u32>(0)?;
            if receipts == 0 {
                return Ok(None);
            }
            Ok(Some(Attribution {
                receipts,
                covered: r.get(1)?,
                worker: sum(r, 2)?,
                voice: sum(r, 3)?,
            }))
        },
    )
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn usage(parent: &str, workers: Value) -> crate::runtime::wire::Usage {
        let db = Connection::open_in_memory().unwrap();
        super::super::init(&db).unwrap();
        let data = json!({"input_tokens":100,"output_tokens":30,
          "attribution_v1":{"parent":parent,"workers":workers}});
        for _ in 0..2 {
            super::super::record(&db, "s", "a", &data, None, "completed").unwrap();
        }
        super::super::report(&db).unwrap()
    }

    #[test]
    fn included_costs_are_never_added_and_retries_are_distinct() {
        let rows = json!([
          {"request":"w","attempt":1,"end":2,"input_tokens":8,"output_tokens":2},
          {"request":"w","attempt":2,"end":1,"input_tokens":4,"output_tokens":0}
        ]);
        let combined = usage("inclusive", rows.clone());
        assert_eq!(combined.tokens, Some(130));
        assert_eq!(combined.attribution.unwrap().worker, Some(14));
        assert_eq!(usage("exclusive", rows).tokens, Some(144));
    }

    #[test]
    fn missing_reset_conflicting_and_non_cumulative_samples_are_unknown() {
        let first = json!({"request":"w","attempt":1,"end":1,"input_tokens":4,"output_tokens":1});
        for next in [
            json!({"request":"w","attempt":1,"end":2,"output_tokens":2}),
            json!({"request":"w","attempt":1,"end":2,"input_tokens":2,"output_tokens":2}),
            json!({"request":"w","attempt":1,"end":1,"input_tokens":6,"output_tokens":2}),
            json!({"request":"w","attempt":1,"start":1,"end":2,"input_tokens":6,"output_tokens":2}),
        ] {
            let report = usage("exclusive", json!([first, next]));
            assert_eq!((report.tokens, report.covered), (None, 0));
            assert_eq!(report.attribution.unwrap().worker, None);
        }
    }
}
