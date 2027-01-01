use super::*;
use crate::runtime::setup;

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
        self.start_fresh(db, expected, None, None)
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
        self.start_fresh(db, expected, Some((root, model, provider)), None)
    }

    pub(super) fn settled(&mut self, db: &Journal, expected: &str) -> Result<Snapshot> {
        if self.id != expected {
            return Err(MISMATCH.into());
        }
        let current = self.refresh(db)?;
        if !clear(&current) {
            return Err(
                "Finish outstanding work and decisions before changing conversations.".into(),
            );
        }
        Ok(current)
    }

    pub(super) fn start_fresh(
        &mut self,
        db: &Journal,
        expected: &str,
        model: Option<(&Path, &str, Provider)>,
        note: Option<&str>,
    ) -> Result<Snapshot> {
        let before = self.settled(db, expected)?;
        // A dropped reply must replay the same launch parameters. The legacy
        // restart key always targets the model of the current conversation.
        let mut replacement = None;
        let mut key = String::from(if note.is_some() {
            "restart:renew"
        } else {
            "restart"
        });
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
        let source = if let Some(note) = note {
            Some(self.verify_source(db, &before, note)?)
        } else {
            None
        };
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
        let mut next = self.project(db, v)?;
        if !clear(&next) || next.outcome.is_some() {
            return Err(MISMATCH.into());
        }
        let checkpoint = source.as_ref().map(|(note, epoch, cursor)| {
            crate::runtime::journal::handoff::Checkpoint {
                profile: &self.socket.profile,
                note,
                epoch,
                cursor: *cursor,
            }
        });
        next.context.handoff = note.map(str::to_owned);
        db.commit_foreground(
            expected,
            &self.id,
            Some(&request),
            replacement,
            before.history.len(),
            checkpoint,
        )?;
        Ok(next)
    }
}
