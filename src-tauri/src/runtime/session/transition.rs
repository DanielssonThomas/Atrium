use super::*;
use crate::runtime::setup;
use crate::runtime::wire::Context;

pub(super) fn occupancy(info: &Value) -> Context {
    let u = &info["usage"];
    let number = |v: &Value| v.as_u64().and_then(|n| u32::try_from(n).ok());
    let limit = number(&u["context_max"])
        .or_else(|| number(&info["context_length"]))
        .filter(|n| *n > 0);
    let tokens = number(&u["context_used"]);
    Context {
        tokens,
        limit,
        source: u["context_source"].as_str().map(str::to_owned),
    }
}

pub(super) fn create(
    socket: &mut Socket,
    model: &str,
    request: &str,
    provider: Provider,
) -> Result<Value> {
    let mut params = json!({"request_id":request,"source":"gui","safe_mode":true,
       "model":model,"toolsets":[],"follow_profile_config":false});
    match provider {
        Provider::Hermes => params["provider"] = json!("llamacpp"),
        Provider::Ollama => {
            params["provider"] = json!("custom");
            params["base_url"] = json!(LOCAL);
        }
    }
    socket.rpc("session.create", params, &mut |_| {})
}

fn clear(state: &Snapshot) -> bool {
    !state.running && state.pending.is_none() && !state.uncertain && state.decisions == 0
}

impl Session {
    // The caller drops this socket on any failure. The original durable pointer
    // remains authoritative until the verified empty session is committed.
    pub fn restart(&mut self, db: &Journal, expected: &str) -> Result<Snapshot> {
        self.start_fresh(db, expected, None)
    }

    pub fn switch_model(
        &mut self,
        db: &Journal,
        expected: &str,
        model: &str,
        provider: Provider,
    ) -> Result<Snapshot> {
        if model.is_empty() || (model == self.model && provider == self.provider) {
            return Err("Choose a different local model.".into());
        }
        self.start_fresh(db, expected, Some((model, provider)))
    }

    fn start_fresh(
        &mut self,
        db: &Journal,
        expected: &str,
        model: Option<(&str, Provider)>,
    ) -> Result<Snapshot> {
        if expected != self.id || !clear(&self.refresh(db)?) {
            return Err("Finish outstanding work and decisions before starting fresh.".into());
        }
        // A dropped reply must replay the same launch parameters. The legacy
        // restart key always targets the model of the current conversation.
        let mut replacement = None;
        let mut key = String::from("restart");
        if let Some((model, provider)) = model {
            let previous = db.get("binding")?.ok_or(MISMATCH)?;
            let mut binding = setup::binding(db)?.ok_or(MISMATCH)?;
            if binding.model != self.model || binding.provider != self.provider {
                return Err(MISMATCH.into());
            }
            binding.model = model.to_owned();
            binding.provider = provider;
            replacement = Some((
                previous,
                serde_json::to_string(&binding).map_err(|_| MISMATCH)?,
            ));
            self.provider = provider;
            key = match provider {
                Provider::Ollama => format!("restart:{model}"),
                Provider::Hermes => format!("restart:h|{model}"),
            };
            self.model = binding.model;
        }
        let request = db.get(&key)?.unwrap_or_else(|| Uuid::new_v4().to_string());
        db.bind(&key, &request)?;
        let v = create(&mut self.socket, &self.model, &request, self.provider)?;
        self.id = field(&v, "session_id")?.to_owned();
        if self.id == expected
            || db.pending(&self.id)?.is_some()
            || v["messages"] != json!([])
            || v["messages_omitted"] == true
            || v["message_count"].as_u64().is_some_and(|count| count != 0)
        {
            return Err("Hermes did not confirm a new empty conversation.".into());
        }
        self.check(&v)?;
        let next = self.project(db, v)?;
        if !clear(&next) || next.outcome.is_some() {
            return Err(MISMATCH.into());
        }
        db.replace_foreground(expected, &self.id, &request, replacement)?;
        Ok(next)
    }
}
