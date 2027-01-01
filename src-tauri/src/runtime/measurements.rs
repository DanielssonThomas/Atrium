//! The current local conversation route reports one interval per terminal admission.
//! Session snapshots and streaming updates never enter this ledger.
mod attribution;
use super::wire::{Provider, Usage};
use rusqlite::{params, Connection, Result};
use serde_json::Value;

pub fn init(db: &Connection) -> Result<()> {
    let tx = db.unchecked_transaction()?;
    db.execute_batch(
        "CREATE TABLE IF NOT EXISTS conversation_usage_v1(
        session TEXT NOT NULL, admission TEXT NOT NULL, measured INTEGER DEFAULT(unixepoch()),
        input INTEGER, output INTEGER, PRIMARY KEY(session,admission));",
    )?;
    let legacy: bool = db.query_row(
        "SELECT NOT EXISTS(SELECT 1 FROM pragma_table_info('conversation_usage_v1') WHERE name='model')", [], |row| row.get(0))?;
    if legacy {
        db.execute_batch(
            "ALTER TABLE conversation_usage_v1 ADD COLUMN model TEXT;
         ALTER TABLE conversation_usage_v1 ADD COLUMN outcome TEXT;",
        )?;
    }
    if db.query_row("SELECT NOT EXISTS(SELECT 1 FROM pragma_table_info('conversation_usage_v1') WHERE name='provider')",[], |row|row.get::<_,bool>(0))? {
        db.execute_batch("ALTER TABLE conversation_usage_v1 ADD COLUMN provider TEXT;")?;
    }
    attribution::init(db)?;
    tx.commit()
}

pub fn record(
    db: &Connection,
    session: &str,
    admission: &str,
    usage: &Value,
    route: Option<(&str, Provider)>,
    outcome: &str,
) -> Result<()> {
    let outcome = match outcome {
        "completed" | "failed" | "interrupted" | "cancelled" => outcome,
        _ => "unknown",
    };
    let (input, output) = counts(usage);
    let (model, provider) = route.unzip();
    let encoded = provider
        .map(|p| serde_json::to_string(&p))
        .transpose()
        .map_err(|_| rusqlite::Error::InvalidQuery)?;
    let inserted = db.execute(
        "INSERT INTO conversation_usage_v1(session,admission,input,output,model,outcome,provider)
                VALUES (?,?,?,?,?,?,?) ON CONFLICT(session,admission) DO NOTHING",
        params![session, admission, input, output, model, outcome, encoded],
    )?;
    if inserted == 1 {
        attribution::record(db, session, admission, &usage["attribution_v1"])?;
    }
    Ok(())
}

fn sum(row: &rusqlite::Row<'_>, index: usize) -> Result<Option<u32>> {
    Ok(row
        .get::<_, Option<i64>>(index)?
        .and_then(|n| u32::try_from(n).ok()))
}

pub fn report(db: &Connection) -> Result<Usage> {
    db.query_row(
        "SELECT count(*), count(input+output), sum(input+output),
                 sum(input) FILTER (WHERE output IS NOT NULL),
                 sum(output) FILTER (WHERE input IS NOT NULL)
                 FROM usage_totals",
        [],
        |row| {
            Ok(Usage {
                attribution: attribution::report(db)?,
                settled: row.get(0)?,
                covered: row.get(1)?,
                tokens: sum(row, 2)?,
                input: sum(row, 3)?,
                output: sum(row, 4)?,
            })
        },
    )
}

pub fn clear(db: &Connection) -> Result<()> {
    let tx = db.unchecked_transaction()?;
    tx.execute("DELETE FROM attributed_usage_v1", [])?;
    tx.execute("DELETE FROM conversation_usage_v1", [])?;
    tx.commit()
}

#[test]
fn repeated_receipts_and_inconsistent_totals() {
    let db = Connection::open_in_memory().unwrap();
    init(&db).unwrap();
    for _ in 0..2 {
        record(
            &db,
            "s",
            "a",
            &serde_json::json!({"input_tokens":100,"output_tokens":30}),
            None,
            "completed",
        )
        .unwrap();
    }
    record(
        &db,
        "s",
        "b",
        &serde_json::json!({"input_tokens":2,"output_tokens":3,"total_tokens":12}),
        None,
        "failed",
    )
    .unwrap();
    let usage = report(&db).unwrap();
    assert_eq!(
        (usage.settled, usage.covered, usage.tokens),
        (2, 1, Some(130))
    );
    assert_eq!((usage.input, usage.output), (Some(100), Some(30)));
    let rows = activity(&db).unwrap();
    assert_eq!(rows.len(), 1);
    assert_eq!((rows[0].turns, rows[0].tokens), (2, None));
}

pub fn activity(db: &Connection) -> Result<Vec<super::wire::Day>> {
    let mut statement = db.prepare(
        "SELECT date(measured,'unixepoch') AS day,count(*),
    CASE WHEN count(input+output)=count(*) THEN sum(input+output) END
    FROM usage_totals GROUP BY day ORDER BY day",
    )?;
    let rows = statement.query_map([], |r| {
        Ok(super::wire::Day {
            date: r.get(0)?,
            turns: r.get(1)?,
            tokens: r
                .get::<_, Option<i64>>(2)?
                .and_then(|n| u32::try_from(n).ok()),
        })
    })?;
    rows.collect()
}

#[test]
fn historical_receipts_keep_unknown_routes_after_upgrade() {
    let db = Connection::open_in_memory().unwrap();
    db.execute_batch(
        "CREATE TABLE conversation_usage_v1(
    session TEXT NOT NULL, admission TEXT NOT NULL, measured INTEGER DEFAULT(unixepoch()),
    input INTEGER, output INTEGER, PRIMARY KEY(session,admission));
    INSERT INTO conversation_usage_v1 VALUES ('s','a',86399,4,8);",
    )
    .unwrap();
    init(&db).unwrap();
    init(&db).unwrap();
    record(
        &db,
        "s",
        "a",
        &Value::Null,
        Some(("local", Provider::Ollama)),
        "completed",
    )
    .unwrap();
    let rows = routes(&db).unwrap();
    assert_eq!(rows.len(), 1);
    let row = &rows[0];
    assert_eq!(row.date, "1970-01-01");
    assert_eq!(row.model, None);
    assert!(row.provider.is_none());
    assert_eq!(row.outcome, "unknown");
    assert_eq!(
        (row.turns, row.covered, row.input, row.output),
        (1, 1, Some(4), Some(8))
    );
}

pub fn routes(db: &Connection) -> Result<Vec<super::wire::Route>> {
    let mut statement = db.prepare(
        "SELECT date(measured,'unixepoch') AS day, model,
         coalesce(outcome,'unknown') AS bucket,
         count(*), count(input+output),
         sum(input) FILTER (WHERE output IS NOT NULL),
         sum(output) FILTER (WHERE input IS NOT NULL), provider
         FROM conversation_usage_v1 GROUP BY day, provider, model, bucket ORDER BY day, provider, model, bucket",
    )?;
    let rows = statement.query_map([], |row| {
        Ok(super::wire::Route {
            date: row.get(0)?,
            model: row.get(1)?,
            provider: row
                .get::<_, Option<String>>(7)?
                .and_then(|v| serde_json::from_str(&v).ok()),
            outcome: row.get(2)?,
            turns: row.get(3)?,
            covered: row.get(4)?,
            input: sum(row, 5)?,
            output: sum(row, 6)?,
        })
    })?;
    rows.collect()
}

#[test]
fn identical_model_names_keep_distinct_routes() {
    let db = Connection::open_in_memory().unwrap();
    init(&db).unwrap();
    for (admission, provider) in [
        ("a", Provider::Hermes),
        ("b", Provider::Ollama),
        ("c", Provider::Chatgpt),
    ] {
        record(
            &db,
            "s",
            admission,
            &serde_json::json!({"input_tokens":2,"output_tokens":0}),
            Some(("model", provider)),
            "completed",
        )
        .unwrap();
    }
    let rows = routes(&db).unwrap();
    assert_eq!(rows.len(), 3);
    for provider in [Provider::Hermes, Provider::Ollama, Provider::Chatgpt] {
        assert!(rows.iter().any(|r| r.provider == Some(provider)
            && r.turns == 1
            && r.input == Some(2)
            && r.output == Some(0)));
    }
    assert_eq!(report(&db).unwrap().tokens, Some(6));
    clear(&db).unwrap();
    assert!(routes(&db).unwrap().is_empty());
}
fn counts(usage: &Value) -> (Option<u32>, Option<u32>) {
    let count = |key: &str| usage[key].as_u64().and_then(|n| u32::try_from(n).ok());
    // Inclusive prompt / completion readings subsume cache and reasoning subsets.
    let input = count("prompt_tokens").or_else(|| count("input_tokens"));
    let output = count("completion_tokens").or_else(|| count("output_tokens"));
    let consistent = match (input, output, count("total_tokens")) {
        (Some(i), Some(o), Some(total)) => i.checked_add(o) == Some(total),
        _ => true,
    };
    if consistent {
        (input, output)
    } else {
        (None, None)
    }
}
