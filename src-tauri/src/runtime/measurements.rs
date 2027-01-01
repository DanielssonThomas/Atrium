//! The current local conversation route reports one interval per terminal admission.
//! Session snapshots and streaming updates never enter this ledger.
mod attribution;
mod signals;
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
    signals::init(db)?;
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
        signals::record(db, session, admission, provider, &usage["analytics_v1"])?;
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

pub fn clear_filtered(db: &Connection, f: &super::wire::RouteFilter) -> Result<()> {
    let valid = |day: &str| -> Result<bool> {
        if day.is_empty() {
            return Ok(true);
        }
        db.query_row("SELECT COALESCE(date(?1,'+0 days')=?1,0)", [day], |r| {
            r.get(0)
        })
    };
    if !valid(&f.from)?
        || !valid(&f.through)?
        || (!f.through.is_empty() && f.from > f.through)
        || [&f.from, &f.through, &f.model, &f.provider, &f.outcome]
            .iter()
            .all(|v| v.is_empty())
    {
        return Err(rusqlite::Error::InvalidQuery);
    }
    let provider = if f.provider == "?" {
        String::from("?")
    } else {
        format!(r#""{}""#, f.provider)
    };
    db.execute(
        "DELETE FROM conversation_usage_v1
        WHERE (?1='' OR date(measured,'unixepoch')>=?1)
        AND (?2='' OR date(measured,'unixepoch')<=?2)
        AND (?3='' OR coalesce(model,'?')=?3)
        AND (?4='' OR coalesce(provider,'?')=?5)
        AND (?6='' OR coalesce(outcome,'unknown')=?6)",
        params![f.from, f.through, f.model, f.provider, provider, f.outcome],
    )?;
    Ok(())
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
        "WITH samples AS (
            SELECT c.*,date(measured,'unixepoch') AS day,coalesce(outcome,'unknown') AS bucket,
            cpu,gpu,inference,ram,estimate,settled,allowance,reset,
            row_number() OVER (PARTITION BY date(measured,'unixepoch'),provider,model,coalesce(outcome,'unknown')
              ORDER BY allowance IS NOT NULL DESC, measured DESC,c.rowid DESC) AS position
            FROM conversation_usage_v1 c LEFT JOIN route_signals_v1 s USING(session,admission))
         SELECT day, model,bucket,
         count(*), count(input+output),
         sum(input) FILTER (WHERE output IS NOT NULL),
         sum(output) FILTER (WHERE input IS NOT NULL), provider,
         sum(cpu),count(cpu),sum(gpu),count(gpu),sum(inference),count(inference),max(ram),count(ram),
         sum(estimate),count(estimate),sum(settled),count(settled),
         max(allowance) FILTER (WHERE position=1),count(allowance),
         max(measured) FILTER (WHERE allowance IS NOT NULL),max(reset) FILTER (WHERE position=1)
         FROM samples GROUP BY day, provider, model, bucket ORDER BY day, provider, model, bucket",
    )?;
    let rows = statement.query_map([], |row| {
        Ok(super::wire::Route {
            signals: Some(signals::group(row)?),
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

#[test]
fn separated_signals_include_real_zero_and_no_subscription_conversion() {
    let db = Connection::open_in_memory().unwrap();
    init(&db).unwrap();
    let data = serde_json::json!({"input_tokens":2,"output_tokens":5,"analytics_v1":{
        "estimate_microusd":300,"price_version":"v1","settled_microusd":125,
        "cpu_ms":123,"allowance_tokens":0,"reset_utc":2012345678}});
    for (id, provider) in [("a", Provider::Hermes), ("b", Provider::Chatgpt)] {
        record(&db, "s", id, &data, Some(("sample", provider)), "completed").unwrap();
    }
    let rows = routes(&db).unwrap();
    let row =
        |p| serde_json::to_value(rows.iter().find(|r| r.provider == Some(p)).unwrap()).unwrap();
    let local = row(Provider::Hermes);
    assert_eq!(local["signals"]["estimate"]["value"], 300);
    assert_eq!(local["signals"]["settled"]["value"], 125);
    assert_eq!(local["signals"]["cpu"]["value"], 123);
    assert_eq!(local["signals"]["allowance"]["value"], 0);
    assert!(local["signals"]["gpu"]["value"].is_null());
    assert!(row(Provider::Chatgpt)["signals"]["estimate"]["value"].is_null());
}

#[test]
fn filtered_removal_preserves_other_days_and_prunes_attribution() {
    let db = Connection::open_in_memory().unwrap();
    init(&db).unwrap();
    let data = serde_json::json!({"input_tokens":3,"output_tokens":2,"analytics_v1":{"cpu_ms":4},
      "attribution_v1":{"parent":"exclusive","workers":[{"request":"w","attempt":1,"end":2,"input_tokens":4,"output_tokens":1}]}});
    for id in ["a", "b"] {
        record(
            &db,
            id,
            "same",
            &data,
            Some(("sample", Provider::Ollama)),
            "completed",
        )
        .unwrap();
    }
    db.execute(
        "UPDATE conversation_usage_v1 SET measured=86399 WHERE session='a'",
        [],
    )
    .unwrap();
    let apply = |day: &str| {
        clear_filtered(
            &db,
            &super::wire::RouteFilter {
                from: day.into(),
                through: day.into(),
                model: "sample".into(),
                provider: "ollama".into(),
                outcome: "completed".into(),
            },
        )
    };
    assert!(apply("not-a-day").is_err());
    apply("1970-01-01").unwrap();
    assert_eq!(report(&db).unwrap().tokens, Some(10));
    assert_eq!(report(&db).unwrap().attribution.unwrap().receipts, 1);
    assert_eq!(routes(&db).unwrap().len(), 1);
    assert_eq!(
        db.query_row("SELECT count(*) FROM route_signals_v1", [], |r| r
            .get::<_, u32>(0))
            .unwrap(),
        1
    );
    clear(&db).unwrap();
    assert!(routes(&db).unwrap().is_empty());
    assert_eq!(
        db.query_row("SELECT count(*) FROM route_signals_v1", [], |r| r
            .get::<_, u32>(0))
            .unwrap(),
        0
    );
}
