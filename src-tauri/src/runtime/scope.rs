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
    _lease: File,
    pub root: PathBuf,
    pub db: Journal,
}
impl Access {
    fn open(base: &Path, profile: &str) -> Result<Self> {
        validate(profile)?;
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
            root,
            _lease: lease,
            db,
        })
    }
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
