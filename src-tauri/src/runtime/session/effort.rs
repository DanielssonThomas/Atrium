//! Hermes owns each session's reasoning policy. Read the actual route before
//! editing and verify the effective setting again after the guarded mutation.
use super::*;
use crate::runtime::{local::paths, wire::Reasoning};

const UNAVAILABLE: &str = "Could not verify this model's effort settings. Refresh the connection.";
const CHANGED: &str =
    "Reasoning changed or is still pending. Reconnect to check the current effort.";

pub(in crate::runtime) fn levels(root: &Path, b: &Binding) -> Result<Vec<String>> {
    b.verify()?;
    let provider = match b.provider {
        Provider::Ollama => return Ok(Vec::new()),
        Provider::Chatgpt => "openai-codex",
        Provider::Hermes => "llamacpp",
    };
    let project = paths::installation(&b.exe)
        .ok_or(UNAVAILABLE)?
        .join("hermes-agent");
    let reply = paths::interpreter(&b.exe, &launch::home(b, root)?)?
        .arg(include_str!("levels.py"))
        .arg(project)
        .arg(provider)
        .arg(&b.model)
        .output()
        .map_err(|_| UNAVAILABLE)?;
    if !reply.status.success() || reply.stdout.len() > 1024 {
        return Err(UNAVAILABLE.into());
    }
    let mut list: Vec<String> = serde_json::from_slice(&reply.stdout).map_err(|_| UNAVAILABLE)?;
    list.retain(|level| {
        matches!(
            level.as_str(),
            "none" | "minimal" | "low" | "medium" | "high" | "xhigh" | "max" | "ultra"
        )
    });
    Ok(list)
}

fn current(info: &Value) -> Option<String> {
    ["reasoning_effort_wire", "reasoning_effort"]
        .into_iter()
        .filter_map(|field| info[field].as_str().filter(|s| !s.is_empty()))
        .next()
        .map(str::to_owned)
}

impl Session {
    pub(in crate::runtime) fn reasoning(
        &mut self,
        db: &Journal,
        b: &Binding,
        levels: Vec<String>,
        requested: Option<&str>,
    ) -> Result<Reasoning> {
        if self.model != b.model
            || self.provider != b.provider
            || db.get("session")?.as_deref() != Some(&self.id)
        {
            return Err(MISMATCH.into());
        }
        if let Some(effort) = requested {
            if !levels.iter().any(|name| name == effort) {
                return Err("Select a supported effort for this model.".into());
            }
            let v = self.resume(db)?;
            let revision = v["revision"].as_u64();
            let generation = v["execution_generation"].as_u64();
            let state = self.project(db, v)?;
            if !transition::clear(&state) {
                return Err("Finish outstanding work and decisions before changing effort.".into());
            }
            let params = json!({
                "session_id":self.id, "request_id":Uuid::new_v4().to_string(),
                "expected_revision":revision.ok_or(UNAVAILABLE)?,
                "expected_generation":generation.ok_or(UNAVAILABLE)?,
                "operation":"reasoning","payload":{"effort":effort}
            });
            // A lost response requires reconciliation by reading again. Never
            // automatically replay mutations or dispatch a message as a probe.
            let result = self.socket.rpc("session.mutate", params, &mut |_| {})?;
            if result["status"] == "deferred" || result["effort"] != effort {
                return Err(CHANGED.into());
            }
        }
        let info = self
            .socket
            .rpc("session.info", json!({"session_id":self.id}), &mut |_| {})?;
        self.check(&json!({"session_id":self.id,"info":info}))?;
        let current = current(&info);
        if requested.is_some() && requested != current.as_deref() {
            return Err(CHANGED.into());
        }
        Ok(Reasoning { levels, current })
    }
}

#[test]
fn effective_effort_uses_the_wire_value_when_hermes_clamps_it() {
    assert_eq!(
        current(&json!({"reasoning_effort":"max","reasoning_effort_wire":"high"})).as_deref(),
        Some("high")
    );
    assert_eq!(
        current(&json!({"reasoning_effort":"none","reasoning_effort_wire":""})).as_deref(),
        Some("none")
    );
    assert_eq!(current(&json!({})), None);
}
