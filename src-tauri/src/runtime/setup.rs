use super::ollama;
use super::{journal::Journal, protocol::MISMATCH, wire::Setup, Result};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::{
    env, fs,
    path::{Path, PathBuf},
};

#[derive(Serialize, Deserialize)]
pub struct Binding {
    pub exe: PathBuf,
    digest: Vec<u8>,
    pub model: String,
    pub automatic: bool,
}

fn candidate() -> Option<PathBuf> {
    let root = env::var_os("HERMES_HOME").map(PathBuf::from);
    let fallback = env::var_os("USERPROFILE").map(|v| PathBuf::from(v).join(".hermes"));
    [root, fallback]
        .into_iter()
        .flatten()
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
pub fn inspect(db: &Journal) -> Result<Setup> {
    let saved = binding(db)?;
    let exe = saved.as_ref().map(|b| b.exe.clone()).or_else(candidate);
    let found = ollama::models();
    Ok(Setup {
        launcher: exe.map(|p| p.to_string_lossy().into_owned()),
        automatic: saved.as_ref().is_some_and(|b| b.automatic),
        selected: saved.map(|b| b.model),
        online: found.is_some(),
        models: found.unwrap_or_default(),
        usage: db.usage()?,
    })
}
pub fn configure(db: &Journal, launcher: String, model: String, automatic: bool) -> Result<()> {
    let exe = candidate()
        .filter(|p| p.to_string_lossy() == launcher)
        .ok_or(MISMATCH)?;
    ollama::validate(&model)?;
    let b = Binding {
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
