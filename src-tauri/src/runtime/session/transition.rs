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
        Provider::Chatgpt => params["provider"] = json!("openai-codex"),
        Provider::Hermes => params["provider"] = json!("llamacpp"),
        Provider::Ollama => {
            params["provider"] = json!("custom");
            params["base_url"] = json!(LOCAL);
        }
    }
    // The durable request ID makes this empty-session operation idempotent.
    // Never replay prompts or generic refusals in the transport.
    let mut result = socket.rpc("session.create", params.clone(), &mut |_| {});
    for delay in [650, 1500, 3000] {
        if result.as_ref().err().map(String::as_str)
            != Some(crate::runtime::socket::CREATE_INTERRUPTED)
        {
            break;
        }
        std::thread::sleep(std::time::Duration::from_millis(delay));
        result = socket.rpc("session.create", params.clone(), &mut |_| {});
    }
    result
}

pub(super) fn clear(state: &Snapshot) -> bool {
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
        root: &Path,
        db: &Journal,
        expected: &str,
        model: &str,
        provider: Provider,
    ) -> Result<Snapshot> {
        if model.is_empty() || (model == self.model && provider == self.provider) {
            return Err("Choose a different model.".into());
        }
        self.start_fresh(db, expected, Some((root, model, provider)))
    }

    fn start_fresh(
        &mut self,
        db: &Journal,
        expected: &str,
        model: Option<(&Path, &str, Provider)>,
    ) -> Result<Snapshot> {
        if expected != self.id || !clear(&self.refresh(db)?) {
            return Err("Finish outstanding work and decisions before starting fresh.".into());
        }
        // A dropped reply must replay the same launch parameters. The legacy
        // restart key always targets the model of the current conversation.
        let mut replacement = None;
        let mut key = String::from("restart");
        if let Some((root, model, provider)) = model {
            let previous = db.get("binding")?.ok_or(MISMATCH)?;
            let mut binding = setup::binding(db)?.ok_or(MISMATCH)?;
            if binding.model != self.model || binding.provider != self.provider {
                return Err(MISMATCH.into());
            }
            binding.model = model.to_owned();
            binding.provider = provider;
            if (self.provider == Provider::Chatgpt) != (provider == Provider::Chatgpt) {
                let (data, profile) = launch::discover(&binding, root)?;
                self.socket = Socket::open(data, profile)?;
            }
            replacement = Some((
                previous,
                serde_json::to_string(&binding).map_err(|_| MISMATCH)?,
            ));
            self.provider = provider;
            key = match provider {
                Provider::Chatgpt => format!("restart:c|{model}"),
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
