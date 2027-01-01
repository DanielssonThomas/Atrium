use super::*;
use crate::runtime::{local::paths, setup, wire::Compression};

const UNAVAILABLE: &str =
    "Could not verify the Hermes compression settings. Reopen Context and retry.";

impl Session {
    pub(in crate::runtime) fn compression(
        &mut self,
        root: &Path,
        db: &Journal,
        expected: &str,
        percent: Option<u8>,
        previous: Option<f64>,
    ) -> Result<Compression> {
        let binding = setup::binding(db)?.ok_or(MISMATCH)?;
        if binding.model != self.model
            || binding.provider != self.provider
            || db.get("session")?.as_deref() != Some(expected)
            || expected != self.id
        {
            return Err(MISMATCH.into());
        }
        let provider = match binding.provider {
            Provider::Chatgpt => {
                return Err("Use Hermes to review compression for this connected account.".into())
            }
            Provider::Hermes => "llamacpp",
            Provider::Ollama => "custom",
        };
        if let Some(value) = percent {
            if !(1..=99).contains(&value) || previous.is_none() {
                return Err(UNAVAILABLE.into());
            }
            self.settled(db, expected)?;
        }
        binding.verify()?;
        let home = launch::home(&binding, root)?;
        if home != Path::new(&self.socket.profile) {
            return Err(MISMATCH.into());
        }
        let project = paths::installation(&binding.exe)
            .ok_or(UNAVAILABLE)?
            .join("hermes-agent");
        let reply = paths::interpreter(&binding.exe, &home)?
            .arg(include_str!("compression.py"))
            .arg(project)
            .arg(&binding.model)
            .arg(provider)
            .arg(percent.map(|p| p.to_string()).unwrap_or_default())
            .arg(previous.map(|p| p.to_string()).unwrap_or_default())
            .output()
            .map_err(|_| UNAVAILABLE)?;
        if !reply.status.success() || reply.stdout.len() > 1024 {
            return Err(UNAVAILABLE.into());
        }
        serde_json::from_slice(&reply.stdout).map_err(|_| UNAVAILABLE.into())
    }
}
