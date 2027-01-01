use super::{storage, Journal, Result};
use crate::runtime::{
    setup,
    wire::{Observation, Provider},
};
use rusqlite::params;

#[test]
fn latest_snapshot_per_day_without_content_or_cross_profile_totals() {
    let first = Journal::open(std::path::Path::new(":memory:")).unwrap();
    let second = Journal::open(std::path::Path::new(":memory:")).unwrap();
    assert!(first.observe(None, None).unwrap().is_empty());
    first.observe(Some(2), Some(8)).unwrap();
    first.observe(Some(2), Some(8)).unwrap();
    let rows = first.observe(Some(2), Some(7)).unwrap();
    assert_eq!(rows.len(), 1);
    assert_eq!((rows[0].preferences, rows[0].notes), (Some(2), Some(7)));
    let rows = first.observe(None, Some(0)).unwrap();
    assert_eq!((rows[0].preferences, rows[0].notes), (None, Some(0)));
    assert!(second.observe(None, None).unwrap().is_empty());
    first.bind("session", "first").unwrap();
    first.forget_counts().unwrap();
    assert!(first.observe(None, None).unwrap().is_empty());
    assert_eq!(first.get("session").unwrap().as_deref(), Some("first"));
}

impl Journal {
    pub fn observe(
        &self,
        preferences: Option<u32>,
        notes: Option<u32>,
    ) -> Result<Vec<Observation>> {
        // Local Hermes and Ollama share one home. Subscription sessions have
        // a separate one. Existing daily rows cannot safely be assigned to either.
        let store = match setup::binding(self)?.map(|b| b.provider) {
            Some(Provider::Chatgpt) => "chatgpt",
            Some(Provider::Hermes | Provider::Ollama) => "local",
            None => "unassigned",
        };
        let tx = self.0.unchecked_transaction().map_err(storage)?;
        tx.execute_batch(
            "CREATE TABLE IF NOT EXISTS observed_layers_v2(
              store TEXT NOT NULL, day TEXT NOT NULL, preferences INTEGER, notes INTEGER,
              PRIMARY KEY(store,day));",
        )
        .map_err(storage)?;
        if tx
            .table_exists(None, "observed_layers_v1")
            .map_err(storage)?
        {
            tx.execute_batch(
                "INSERT INTO observed_layers_v2 SELECT 'unassigned',day,preferences,notes FROM observed_layers_v1;
                 DROP TABLE observed_layers_v1;"
            ).map_err(storage)?;
        }
        // Each observation replaces the day's counts. It cannot attest to an addition,
        // deletion, the text that changed, or the time at which it changed.
        if preferences.is_some() || notes.is_some() {
            tx.execute(
                "INSERT OR REPLACE INTO observed_layers_v2 VALUES(?,date('now'),?,?)",
                params![store, preferences, notes],
            )
            .map_err(storage)?;
        }
        tx.commit().map_err(storage)?;
        self.read_counts(store)
    }

    pub fn historical_counts(&self) -> Result<Vec<Observation>> {
        self.read_counts("unassigned")
    }

    fn read_counts(&self, store: &str) -> Result<Vec<Observation>> {
        let mut statement = self
            .0
            .prepare(
                "SELECT day,preferences,notes FROM observed_layers_v2 WHERE store=? ORDER BY day",
            )
            .map_err(storage)?;
        let rows = statement
            .query_map([store], |r| {
                Ok(Observation {
                    date: r.get(0)?,
                    preferences: r.get(1)?,
                    notes: r.get(2)?,
                })
            })
            .map_err(storage)?;
        rows.collect::<rusqlite::Result<_>>().map_err(storage)
    }
    pub fn forget_counts(&self) -> Result<()> {
        self.0
            .execute_batch(
                "DROP TABLE IF EXISTS observed_layers_v1; DROP TABLE IF EXISTS observed_layers_v2;",
            )
            .map_err(storage)
    }
}

#[test]
fn same_day_counts_follow_the_owning_memory_store() {
    let db = Journal::open(std::path::Path::new(":memory:")).unwrap();
    let route = |provider: &str| {
        let binding = serde_json::json!({"exe":"launcher","digest":[1,2],"model":"example","automatic":true,"provider":provider});
        db.0.execute(
            "INSERT OR REPLACE INTO binding VALUES('binding',?)",
            [binding.to_string()],
        )
        .unwrap();
    };
    route("hermes");
    db.observe(Some(1), Some(2)).unwrap();
    route("chatgpt");
    assert!(db.observe(None, None).unwrap().is_empty());
    db.observe(Some(7), Some(5)).unwrap();
    route("ollama");
    assert_eq!(db.observe(None, None).unwrap()[0].notes, Some(2));
    route("chatgpt");
    assert_eq!(db.observe(None, None).unwrap()[0].preferences, Some(7));
    db.forget_counts().unwrap();
    assert!(db.observe(None, None).unwrap().is_empty());
    route("hermes");
    assert!(db.observe(None, None).unwrap().is_empty());
}

#[test]
fn older_counts_remain_readable_without_guessing_a_home() {
    let db = Journal::open(std::path::Path::new(":memory:")).unwrap();
    db.0.execute_batch(
        "CREATE TABLE observed_layers_v1(day TEXT PRIMARY KEY, preferences INTEGER, notes INTEGER);
    INSERT INTO observed_layers_v1 VALUES ('2026-01-03',2,3);",
    )
    .unwrap();
    db.bind(
        "binding",
        &serde_json::json!({"exe":"launcher","digest":[1,2],"model":"example","automatic":true})
            .to_string(),
    )
    .unwrap();
    assert!(db.observe(None, None).unwrap().is_empty());
    assert_eq!(db.historical_counts().unwrap()[0].notes, Some(3));
    db.forget_counts().unwrap();
    assert!(db.observe(None, None).unwrap().is_empty());
    assert!(db.historical_counts().unwrap().is_empty());
}
