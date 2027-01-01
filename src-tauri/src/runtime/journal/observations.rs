use super::{storage, Journal, Result};
use crate::runtime::wire::Observation;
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
        self.0
            .execute_batch(
                "CREATE TABLE IF NOT EXISTS observed_layers_v1(
    day TEXT PRIMARY KEY, preferences INTEGER, notes INTEGER
 )",
            )
            .map_err(storage)?;
        // Each observation replaces the day's counts. It cannot attest to an addition,
        // deletion, the text that changed, or the time at which it changed.
        if preferences.is_some() || notes.is_some() {
            self.0
                .execute(
                    "INSERT OR REPLACE INTO observed_layers_v1 VALUES(date('now'),?,?)",
                    params![preferences, notes],
                )
                .map_err(storage)?;
        }
        let mut statement = self
            .0
            .prepare("SELECT day,preferences,notes FROM observed_layers_v1 ORDER BY day")
            .map_err(storage)?;
        let rows = statement
            .query_map([], |r| {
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
            .execute_batch("DROP TABLE IF EXISTS observed_layers_v1")
            .map_err(storage)
    }
}
