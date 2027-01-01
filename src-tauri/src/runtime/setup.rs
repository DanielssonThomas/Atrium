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

pub(super) fn candidate() -> Option<PathBuf> {
    super::catalog::homes()
        .into_iter()
        .map(|dir| dir.join("bin/hermes.exe"))
        .find(|path| path.is_absolute() && path.is_file())
}
fn fingerprint(exe: &Path) -> Result<Vec<u8>> {
    let data = fs::read(exe).map_err(|_| "Restore the approved Hermes launcher and retry.")?;
    Ok(Sha256::digest(data).to_vec())
}
pub fn binding(db: &Journal) -> Result<Option<Binding>> {
    db.get("binding")?
        .map(|s| serde_json::from_str(&s).map_err(|_| MISMATCH.into()))
        .transpose()
}
pub fn inspect(db: &Journal, root: &Path) -> Result<Setup> {
    let saved = binding(db)?;
    let exe = saved.as_ref().map(|b| b.exe.clone()).or_else(candidate);
    let found = ollama::inventory_at("127.0.0.1:11434");
    let online = found.is_some();
    let found = found.unwrap_or_default();
    Ok(Setup {
        provider: saved.as_ref().map_or(Provider::Hermes, |b| b.provider),
        local: local::inspect(root, exe.as_deref()),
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
            return Err(MISMATCH.into());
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
