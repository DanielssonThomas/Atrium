use super::{journal::Journal, session::Session, Result};
use std::{
    collections::HashMap,
    fs::{self, File},
    path::{Path, PathBuf},
    sync::{Arc, Mutex},
};
use tauri::{Manager, Webview};

#[test]
fn validate_id_and_separate_viewers() {
    let broker = Broker::default();
    let id = uuid::Uuid::new_v4().to_string();
    for bad in [
        "",
        "ATRIUM",
        "../atrium",
        "a\\b",
        "00000000-0000-0000-0000-000000000000",
        &format!("{{{id}}}"),
    ] {
        assert!(broker.viewer(bad).is_err());
    }
    let first = broker.viewer("atrium").unwrap();
    assert!(!Arc::ptr_eq(&first, &broker.viewer(&id).unwrap()));
    assert!(Arc::ptr_eq(&first, &broker.viewer("atrium").unwrap()));
}

#[derive(Default)]
pub struct Broker(Mutex<HashMap<String, Arc<Viewer>>>);
#[derive(Default)]
pub(super) struct Viewer {
    pub session: Mutex<Option<Session>>,
    pub stop: Mutex<Option<String>>,
}

fn validate(id: &str) -> Result<()> {
    if id == "atrium"
        || uuid::Uuid::parse_str(id)
            .is_ok_and(|uuid| uuid.get_version_num() == 4 && uuid.to_string() == id)
    {
        Ok(())
    } else {
        Err("Invalid assistant identity.".into())
    }
}
impl Broker {
    pub(super) fn viewer(&self, id: &str) -> Result<Arc<Viewer>> {
        validate(id)?;
        let mut registry = self.0.lock().map_err(|_| "Session registry unavailable.")?;
        // Release idle sockets on profile change. An active dispatch retains its viewer.
        registry.retain(|key, value| key == id || Arc::strong_count(value) > 1);
        Ok(registry.entry(id.to_owned()).or_default().clone())
    }
}

pub(super) struct Access {
    _service: File,
    _lease: File,
    pub root: PathBuf,
    pub db: Journal,
}
impl Access {
    #[cfg(test)]
    pub(super) fn for_test(base: &Path, profile: &str) -> Result<Self> {
        Self::open(base, profile)
    }

    fn open(base: &Path, profile: &str) -> Result<Self> {
        validate(profile)?;
        let service = service_lease(base, false)?;
        let root = base.join(profile);
        let unavailable = "Local profile storage is unavailable.";
        fs::create_dir_all(&root).map_err(|_| unavailable)?;
        let physical = fs::canonicalize(base)
            .map_err(|_| unavailable)?
            .join(profile);
        if fs::canonicalize(&root).map_err(|_| unavailable)? != physical {
            return Err(unavailable.into());
        }
        for name in ["viewer.lock", "operations.sqlite3"] {
            let file = root.join(name);
            if file.symlink_metadata().is_ok()
                && fs::canonicalize(&file).map_err(|_| unavailable)? != physical.join(name)
            {
                return Err(unavailable.into());
            }
        }
        let lease = File::options()
            .create(true)
            .truncate(false)
            .write(true)
            .open(root.join("viewer.lock"))
            .map_err(|_| unavailable)?;
        lease
            .try_lock()
            .map_err(|_| "Another Atrium window is connecting or sending. Reconnect shortly.")?;
        let db = Journal::open(&root.join("operations.sqlite3"))?;
        db.bind("profile", profile)?;
        Ok(Self {
            _service: service,
            root,
            _lease: lease,
            db,
        })
    }
}
#[test]
fn service_shutdown_requires_every_profile_idle() {
    let dir = std::env::temp_dir().join(uuid::Uuid::new_v4().to_string());
    let guard = idle(&dir).unwrap();
    assert!(Access::open(&dir, "atrium").is_err());
    drop(guard);
    let scope = Access::open(&dir, "atrium").unwrap();
    assert!(idle(&dir).is_err());
    drop(scope);
    drop(idle(&dir).unwrap());
    let scope = Access::open(&dir, &uuid::Uuid::new_v4().to_string()).unwrap();
    scope.db.begin("partial", "session", "draft").unwrap();
    drop(scope);
    assert!(idle(&dir).is_err());
    fs::remove_dir_all(dir).unwrap();
}
pub(super) fn access(webview: &Webview, profile: &str) -> Result<Access> {
    crate::trusted(webview)?;
    Access::open(
        &webview
            .path()
            .app_local_data_dir()
            .map_err(|_| "No local data directory.")?,
        profile,
    )
}

#[test]
fn independent_journals_and_profile_locks() {
    let id = uuid::Uuid::new_v4().to_string();
    let dir = std::env::temp_dir().join(&id);
    let a = Access::open(&dir, "atrium").unwrap();
    a.db.bind("session", "first").unwrap();
    assert!(Access::open(&dir, "atrium").is_err());
    let b = Access::open(&dir, &id).unwrap();
    assert_eq!(b.db.get("session").unwrap(), None);
    drop((a, b));
    assert_eq!(
        Access::open(&dir, "atrium")
            .unwrap()
            .db
            .get("session")
            .unwrap()
            .as_deref(),
        Some("first")
    );
    fs::remove_dir_all(dir).unwrap();
}
pub(super) fn service_lease(base: &Path, exclusive: bool) -> Result<File> {
    let error = "Could not lock the local services folder.";
    fs::create_dir_all(base).map_err(|_| error)?;
    let lock = File::options()
        .create(true)
        .read(true)
        .write(true)
        .truncate(false)
        .open(base.join("services.lock"))
        .map_err(|_| error)?;
    if exclusive {
        lock.try_lock()
    } else {
        lock.try_lock_shared()
    }
    .map_err(|_| "Local services are busy. Try again shortly.")?;
    Ok(lock)
}
fn idle(base: &Path) -> Result<File> {
    let guard = service_lease(base, true)?;
    let error = "Could not verify idle sessions. Reconnect before stopping.";
    for entry in fs::read_dir(base).map_err(|_| error)? {
        let path = entry.map_err(|_| error)?.path();
        if !path
            .file_name()
            .and_then(|n| n.to_str())
            .is_some_and(|s| validate(s).is_ok())
        {
            continue;
        }
        let journal = path.join("operations.sqlite3");
        if !journal.try_exists().map_err(|_| error)? {
            continue;
        }
        if journal.canonicalize().map_err(|_| error)?
            != base
                .canonicalize()
                .map_err(|_| error)?
                .join(path.file_name().ok_or(error)?)
                .join("operations.sqlite3")
        {
            return Err(error.into());
        }
        let db = rusqlite::Connection::open_with_flags(
            journal,
            rusqlite::OpenFlags::SQLITE_OPEN_READ_ONLY,
        )
        .map_err(|_| error)?;
        let busy: bool = db
            .query_row(
                "SELECT EXISTS(SELECT 1 FROM turns WHERE outcome IS NULL)",
                [],
                |row| row.get(0),
            )
            .map_err(|_| error)?;
        if busy {
            return Err(
                "Finish or review outstanding work in all profiles before stopping a service."
                    .into(),
            );
        }
    }
    Ok(guard)
}
pub(super) fn idle_for_shutdown(webview: &Webview) -> Result<File> {
    idle(
        &webview
            .path()
            .app_local_data_dir()
            .map_err(|_| "No local data directory.")?,
    )
}
