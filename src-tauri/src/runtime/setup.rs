pub(super) mod installer;
use super::{local, ollama, wire::Provider};
fn legacy() -> Provider {
    Provider::Ollama
}
fn legacy_route(provider: &Provider) -> bool {
    *provider == Provider::Ollama
}
impl Provider {
    pub(super) fn validate(self, root: &Path, model: &str) -> Result<()> {
        match self {
            Provider::Hermes => local::prepare(root, model),
            Provider::Ollama => ollama::validate(model),
            Provider::Chatgpt => super::subscription::validate(root, model),
        }
    }
}
use super::{journal::Journal, protocol::MISMATCH, wire::Setup, Result};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::{
    fs,
    path::{Path, PathBuf},
};

#[derive(Serialize, Deserialize)]
pub struct Binding {
    #[serde(default = "legacy", skip_serializing_if = "legacy_route")]
    pub provider: Provider,
    pub exe: PathBuf,
    digest: Vec<u8>,
    pub model: String,
    pub automatic: bool,
}

fn unique_launcher(roots: Vec<PathBuf>) -> Result<Option<PathBuf>> {
    let mut selected: Option<PathBuf> = None;
    for root in roots {
        let path = root.join("bin/hermes.exe");
        if !path.is_absolute() || !path.is_file() || !installer::discoverable(&root) {
            continue;
        }
        if let Some(first) = &selected {
            if path.canonicalize().map_err(|_| MISMATCH)?
                != first.canonicalize().map_err(|_| MISMATCH)?
            {
                return Err("Hermes installation mismatch. Multiple launchers found. Select your installation with HERMES_HOME, then reopen Atrium.".into());
            }
        } else {
            selected = Some(path);
        }
    }
    Ok(selected)
}
fn discover() -> Result<Option<PathBuf>> {
    let configured = super::catalog::configured_homes();
    unique_launcher(if configured.is_empty() {
        super::catalog::homes()
    } else {
        configured
    })
}
pub(super) fn candidate() -> Option<PathBuf> {
    discover().ok().flatten()
}

fn available_mib() -> Option<u32> {
    use windows::Win32::System::SystemInformation::{GlobalMemoryStatusEx, MEMORYSTATUSEX};
    let mut status = MEMORYSTATUSEX {
        dwLength: std::mem::size_of::<MEMORYSTATUSEX>() as u32,
        ..Default::default()
    };
    // SAFETY: status is initialized with the required size and lives through this synchronous call.
    unsafe { GlobalMemoryStatusEx(&mut status) }.ok()?;
    u32::try_from(status.ullAvailPhys / (1024 * 1024)).ok()
}
fn fingerprint(exe: &Path) -> Result<Vec<u8>> {
    let data =
        fs::read(exe).map_err(|_| "Restore the original approved Hermes launcher and retry.")?;
    Ok(Sha256::digest(data).to_vec())
}
pub fn binding(db: &Journal) -> Result<Option<Binding>> {
    db.get("binding")?
        .map(|s| serde_json::from_str(&s).map_err(|_| MISMATCH.into()))
        .transpose()
}
pub fn inspect(db: &Journal, root: &Path) -> Result<Setup> {
    let saved = binding(db)?;
    let exe = match &saved {
        Some(binding) => {
            binding.verify()?;
            Some(binding.exe.clone())
        }
        None => discover()?,
    };
    let found = ollama::inventory_at("127.0.0.1:11434");
    let online = found.is_some();
    let found = found.unwrap_or_default();
    Ok(Setup {
        provider: saved.as_ref().map_or(Provider::Hermes, |b| b.provider),
        local: local::inspect(root, exe.as_deref()),
        available_mib: available_mib(),
        min_context: ollama::MIN_CONTEXT as u32,
        catalog: super::catalog::discover(&found),
        launcher: exe.map(|p| p.to_string_lossy().into_owned()),
        automatic: saved.as_ref().is_some_and(|b| b.automatic),
        selected: saved.map(|b| b.model),
        online,
        models: found.into_keys().collect(),
        usage: db.usage()?,
    })
}
pub fn configure(
    db: &Journal,
    root: &Path,
    provider: Provider,
    launcher: String,
    model: String,
    automatic: bool,
) -> Result<()> {
    let exe = candidate()
        .filter(|p| p.to_string_lossy() == launcher)
        .ok_or(MISMATCH)?;
    provider.validate(root, &model)?;
    let b = Binding {
        provider,
        digest: fingerprint(&exe)?,
        exe,
        model,
        automatic,
    };
    db.bind("binding", &serde_json::to_string(&b).map_err(|_| MISMATCH)?)
}
impl Binding {
    pub fn verify(&self) -> Result<()> {
        if fingerprint(&self.exe)? != self.digest {
            return Err("Hermes launcher mismatch. Restore the original approved installation and reconnect.".into());
        }
        Ok(())
    }
}

#[test]
fn setup_includes_local_files_independently_of_the_running_server() {
    let db = Journal::open(Path::new(":memory:")).unwrap();
    let setup = serde_json::to_value(inspect(&db, Path::new("test/atrium")).unwrap()).unwrap();
    let entries = setup["catalog"].as_array().expect("local model library");
    assert_eq!(setup["provider"], "hermes");
    if let Ok(expected) = std::env::var("ATRIUM_EXPECT_GGUF") {
        for name in expected.split(';').filter(|s| !s.is_empty()) {
            assert!(entries.iter().any(|e| e["name"] == name), "missing {name}");
        }
        for entry in entries {
            eprintln!(
                "{} {} {}",
                entry["name"], entry["architecture"], entry["context"]
            );
        }
    }
}

#[test]
fn restored_binding_rejects_replaced_launcher_before_discovery() {
    let dir = std::env::temp_dir().join(uuid::Uuid::new_v4().to_string());
    fs::create_dir(&dir).unwrap();
    let exe = dir.join("hermes.exe");
    fs::write(&exe, b"approved").unwrap();
    let path = dir.join("journal.db");
    let original = Binding {
        provider: Provider::Hermes,
        digest: fingerprint(&exe).unwrap(),
        exe: exe.clone(),
        model: "selected".into(),
        automatic: true,
    };
    let encoded = serde_json::to_string(&original).unwrap();
    Journal::open(&path)
        .unwrap()
        .bind("binding", &encoded)
        .unwrap();
    let db = Journal::open(&path).unwrap();
    let restored = binding(&db).unwrap().unwrap();
    assert!(restored.provider == Provider::Hermes);
    assert_eq!(restored.model, "selected");
    assert!(restored.automatic);
    restored.verify().unwrap();
    fs::write(&exe, b"unexpected").unwrap();
    let result = inspect(&db, &dir);
    assert_eq!(
        db.get("binding").unwrap().as_deref(),
        Some(encoded.as_str())
    );
    drop(db);
    fs::remove_dir_all(dir).unwrap();
    assert!(matches!(result, Err(message) if message.contains("launcher")));
}

#[test]
fn discovery_rejects_multiple_distinct_installations() {
    let dir = std::env::temp_dir().join(uuid::Uuid::new_v4().to_string());
    let first = dir.join("first");
    let other = dir.join("other");
    for root in [&first, &other] {
        fs::create_dir_all(root.join("bin")).unwrap();
        fs::write(root.join("bin/hermes.exe"), b"same version").unwrap();
    }
    assert_eq!(
        unique_launcher(vec![first.clone(), first.clone()]).unwrap(),
        Some(first.join("bin/hermes.exe"))
    );
    assert!(unique_launcher(vec![first, other])
        .unwrap_err()
        .contains("Multiple launchers"));
    fs::remove_dir_all(dir).unwrap();
}
