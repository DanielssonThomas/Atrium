//! Optional, disjoint terminal receipt fields. Accept only bounded measurements.
//! Missing telemetry never prevents settling a turn or becomes a zero.
use super::{sum, Connection, Provider, Result, Value};
use crate::runtime::wire::{Reading, Signals};
use rusqlite::{params, Row};

pub(super) fn init(db: &Connection) -> Result<()> {
    db.execute_batch(
        "CREATE TABLE IF NOT EXISTS route_signals_v1(
            session TEXT NOT NULL, admission TEXT NOT NULL,
            cpu INTEGER, gpu INTEGER, inference INTEGER, ram INTEGER,
            estimate INTEGER, version TEXT, settled INTEGER, allowance INTEGER, reset INTEGER,
            PRIMARY KEY(session,admission));
         CREATE TEMP TRIGGER IF NOT EXISTS prune_usage AFTER DELETE ON conversation_usage_v1
         BEGIN
            DELETE FROM attributed_usage_v1 WHERE session=old.session AND admission=old.admission;
            DELETE FROM route_signals_v1 WHERE session=old.session AND admission=old.admission;
         END;",
    )
}

pub(super) fn record(
    db: &Connection,
    session: &str,
    admission: &str,
    provider: Option<Provider>,
    raw: &Value,
) -> Result<()> {
    if !raw.is_object() {
        return Ok(());
    }
    let number = |key: &str| raw[key].as_u64().and_then(|n| u32::try_from(n).ok());
    let version = raw["price_version"].as_str().filter(|v| {
        !v.is_empty()
            && v.len() <= 40
            && v.bytes()
                .all(|b| b.is_ascii_alphanumeric() || b"._-".contains(&b))
    });
    let estimate = match provider {
        Some(Provider::Hermes | Provider::Ollama) if version.is_some() => {
            number("estimate_microusd")
        }
        _ => None,
    };
    let reset = number("reset_utc").filter(|n| *n > 0);
    let allowance = provider.and(reset).and(number("allowance_tokens"));
    db.execute(
        "INSERT INTO route_signals_v1 VALUES(?,?,?,?,?,?,?,?,?,?,?)",
        params![
            session,
            admission,
            number("cpu_ms"),
            number("gpu_ms"),
            number("inference_ms"),
            number("peak_ram_mib"),
            estimate,
            estimate.and(version),
            number("settled_microusd"),
            allowance,
            allowance.and(reset)
        ],
    )?;
    Ok(())
}

pub(super) fn group(row: &Row<'_>) -> Result<Signals> {
    let field = |i: usize| -> Result<Reading> {
        Ok(Reading {
            value: sum(row, i)?,
            covered: row.get(i + 1)?,
        })
    };
    Ok(Signals {
        cpu: field(8)?,
        gpu: field(10)?,
        inference: field(12)?,
        ram: field(14)?,
        estimate: field(16)?,
        settled: field(18)?,
        allowance: field(20)?,
        observed: sum(row, 22)?,
        reset: sum(row, 23)?,
    })
}
