use super::{scope::Access, setup, wire::MemoryReport, Result};
use std::{fs, io::Read, path::Path};

#[test]
fn memory_stays_under_the_selected_home() {
    let base = std::env::temp_dir().join(uuid::Uuid::new_v4().to_string());
    let dir = base.join("hermes/memories");
    fs::create_dir_all(&dir).unwrap();
    fs::write(dir.join("USER.md"), "first\r\n§\r\nsecond").unwrap();
    assert_eq!(
        records(&base.join("hermes"), "USER.md").unwrap(),
        ["first", "second"]
    );
    assert_eq!(records(&base.join("other"), "USER.md"), None);
    assert_eq!(records(&base.join("hermes"), "MEMORY.md"), None);
    fs::write(dir.join("MEMORY.md"), vec![b'a'; LIMIT + 1]).unwrap();
    assert_eq!(records(&base.join("hermes"), "MEMORY.md"), None);
    fs::remove_dir_all(base).unwrap();
}

const LIMIT: usize = 256 * 1024;
fn records(root: &Path, name: &str) -> Option<Vec<String>> {
    let file = fs::canonicalize(root).ok()?.join("memories").join(name);
    if fs::canonicalize(&file).ok()? != file || !file.is_file() {
        return None;
    }
    let mut text = String::new();
    fs::File::open(file)
        .ok()?
        .take((LIMIT + 1) as u64)
        .read_to_string(&mut text)
        .ok()?;
    if text.len() > LIMIT {
        return None;
    }
    Some(
        text.replace("\r\n", "\n")
            .split("\n§\n")
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .map(str::to_owned)
            .collect(),
    )
}
pub(super) fn read(scope: &Access) -> Result<MemoryReport> {
    let binding = setup::binding(&scope.db)?.ok_or(super::protocol::MISMATCH)?;
    if scope
        .db
        .get("session")?
        .is_none_or(|id| id.trim().is_empty())
    {
        return Err(super::protocol::MISMATCH.into());
    }
    let home = super::launch::home(&binding, &scope.root)?;
    let source = |name| records(&home, name);
    let preferences = source("USER.md");
    let notes = source("MEMORY.md");
    let count =
        |v: &Option<Vec<String>>| v.as_ref().and_then(|list| u32::try_from(list.len()).ok());
    Ok(MemoryReport {
        share_preferences: if local(binding.provider) {
            Some(scope.db.share_preferences()?)
        } else {
            None
        },
        observations: scope.db.observe(count(&preferences), count(&notes))?,
        historical: scope.db.historical_counts()?,
        days: scope.db.activity()?,
        preferences,
        notes,
    })
}

use super::{journal::Journal, protocol::MISMATCH, wire::Provider};

fn local(provider: Provider) -> bool {
    matches!(provider, Provider::Hermes | Provider::Ollama)
}

pub(super) fn set_sharing(scope: &Access, expected: &str, enabled: bool) -> Result<()> {
    let binding = setup::binding(&scope.db)?.ok_or(MISMATCH)?;
    if expected.trim().is_empty()
        || scope.db.get("session")?.as_deref() != Some(expected)
        || !local(binding.provider)
    {
        return Err(MISMATCH.into());
    }
    scope.db.set_sharing(enabled)
}

// Only the local, validated turn can request this profile's current USER.md.
pub(super) fn for_turn(
    root: &Path,
    db: &Journal,
    session: &str,
    provider: Provider,
) -> Result<Option<String>> {
    if !local(provider) || !db.share_preferences()? {
        return Ok(None);
    }
    let binding = setup::binding(db)?.ok_or(MISMATCH)?;
    if binding.provider != provider
        || session.trim().is_empty()
        || db.get("session")?.as_deref() != Some(session)
    {
        return Err(MISMATCH.into());
    }
    let home = super::launch::home(&binding, root)?;
    let Some(entries) = records(&home, "USER.md").filter(|list| !list.is_empty()) else {
        return Ok(None);
    };
    // Hermes expands raw @ references before inference. Stored data cannot request files.
    let data = serde_json::to_string(&entries)
        .map_err(|_| MISMATCH)?
        .replace('@', r"\u0040");
    if data.len() > 16384 {
        return Err(
            "Preferences exceed 16 KiB. Shorten USER.md or disable preference sharing in Memory."
                .into(),
        );
    }
    Ok(Some(data))
}

#[cfg(test)]
mod tests;
