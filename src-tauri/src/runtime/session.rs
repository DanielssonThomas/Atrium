use super::{
    journal::Journal,
    launch,
    protocol::{check_receipt, field, MISMATCH, PROTOCOL},
    setup::Binding,
    socket::Socket,
    wire::{Line, Provider, Snapshot},
    Result,
};
use serde_json::{json, Value};
use std::path::Path;
use uuid::Uuid;

mod compression;
mod context;
pub(super) mod effort;
mod image;
mod library;
mod renewal;
mod skills;
mod transition;
const LOCAL: &str = "http://127.0.0.1:11434/v1";
// The gateway running flag and a pending admission can describe the same work.
// Steering transfers input to an existing turn without starting another run.
fn active_runs(rows: &[Value], profile: &str, session: &str, running: bool) -> Option<u32> {
    let mut ids = std::collections::HashSet::new();
    for row in rows {
        let id = check_receipt(row, profile, session, None).ok()?;
        match row["status"].as_str()? {
            "queued" => continue,
            "started" => match &row["steering"] {
                Value::Bool(true) => continue,
                Value::Bool(false) | Value::Null => {
                    ids.insert(id);
                }
                _ => return None,
            },
            _ => return None,
        }
    }
    if running && ids.is_empty() {
        return None;
    }
    ids.len().try_into().ok()
}

pub struct Session {
    pub socket: Socket,
    pub id: String,
    pub epoch: String,
    pub seq: u64,
    subscription: String,
    model: String,
    pub(super) provider: Provider,
}
impl Session {
    pub fn connect(root: &Path, b: &Binding, db: &Journal) -> Result<(Self, Snapshot)> {
        let (data, profile) = launch::discover(b, root)?;
        Self::attach(Socket::open(data, profile)?, &b.model, db)
    }
    pub(super) fn attach(
        mut socket: Socket,
        model: &str,
        db: &Journal,
    ) -> Result<(Self, Snapshot)> {
        let provider = super::setup::binding(db)?.map_or(Provider::Ollama, |b| b.provider);
        let snapshot = if let Some(id) = db.get("session")? {
            socket.rpc("session.resume", json!({"session_id":id}), &mut |_| {})?
        } else {
            let request = db
                .get("request")?
                .unwrap_or_else(|| Uuid::new_v4().to_string());
            db.bind("request", &request)?;
            transition::create(&mut socket, model, &request, provider)?
        };
        let id = field(&snapshot, "session_id")?.to_owned();
        let mut view = Session {
            socket,
            id,
            model: model.to_owned(),
            provider,
            epoch: String::new(),
            seq: 0,
            subscription: String::new(),
        };
        view.check(&snapshot)?;
        db.bind("session", &view.id)?;
        let state = view.project(db, snapshot)?;
        Ok((view, state))
    }
    fn check(&self, v: &Value) -> Result<()> {
        if v["session_id"] != self.id
            || v["messages_omitted"] == true
            || !v["prompts"].is_array()
            || !(v["open_requests"].is_null() || v["open_requests"].is_array())
        {
            return Err(MISMATCH.into());
        }
        self.check_info(&v["info"])
    }

    fn check_info(&self, info: &Value) -> Result<()> {
        let route = &info["launch_request"];
        if info["profile_id"] != self.socket.profile
            || info["desktop_protocol"] != PROTOCOL
            || route["model"] != self.model
            || !route["api_key"].is_null()
            || match self.provider {
                Provider::Chatgpt => {
                    route["provider"] != "openai-codex" || !route["base_url"].is_null()
                }
                Provider::Ollama => route["provider"] != "custom" || route["base_url"] != LOCAL,
                Provider::Hermes => route["provider"] != "llamacpp" || !route["base_url"].is_null(),
            }
            || route["safe_mode"] != true
            || route["toolsets"] != json!([])
            || !matches!(
                route.get("follow_profile_config"),
                None | Some(Value::Bool(false))
            )
            || (info["model"].is_string() && info["model"] != self.model)
        {
            return Err(MISMATCH.into());
        }
        Ok(())
    }
    pub fn refresh(&mut self, db: &Journal) -> Result<Snapshot> {
        let v = self.resume(db)?;
        self.project(db, v)
    }
    fn resume(&mut self, db: &Journal) -> Result<Value> {
        if db.get("session")?.as_deref() != Some(&self.id) {
            return Err("The conversation changed. Reconnect.".into());
        }
        if !self.subscription.is_empty() {
            self.socket.rpc(
                "session.detach",
                json!({"session_id":self.id,"subscription_id":self.subscription}),
                &mut |_| {},
            )?;
            self.subscription.clear();
        }
        let v = self
            .socket
            .rpc("session.resume", json!({"session_id":self.id}), &mut |_| {})?;
        self.check(&v)?;
        Ok(v)
    }
    fn project(&mut self, db: &Journal, v: Value) -> Result<Snapshot> {
        self.epoch = field(&v, "replay_epoch")?.into();
        self.seq = v["last_sequence"].as_u64().ok_or(MISMATCH)?;
        self.subscription = field(&v, "subscription_id")?.into();
        let history: Vec<_> = v["messages"]
            .as_array()
            .ok_or(MISMATCH)?
            .iter()
            .filter_map(|row| {
                let role = row["role"].as_str()?;
                if !matches!(role, "assistant" | "user") || row["display_kind"] == "hidden" {
                    return None;
                }
                let text = row["text"].as_str().or_else(|| row["content"].as_str())?;
                Some(Line {
                    role: role.to_owned(),
                    text: match role {
                        "user" => skills::invocation(text).unwrap_or_else(|| text.to_owned()),
                        _ => text.to_owned(),
                    },
                })
            })
            .collect();
        let mut uncertain = false;
        let mut pending = None;
        let mut recovery = None;
        if let Some((id, admission)) = db.pending(&self.id)? {
            if let Some(a) = admission {
                let r = self.socket.rpc(
                    "prompt.receipt",
                    json!({"session_id":self.id,"admission_id":a,"include_result":true}),
                    &mut |_| {},
                )?;
                check_receipt(&r, &self.socket.profile, &self.id, Some(&a))?;
                match field(&r, "status")? {
                    "terminal" => {
                        let status = field(&r, "outcome")?;
                        db.settle(&self.id, &a, status, &r["usage"])?;
                    }
                    "started" | "queued" => pending = Some(id),
                    "unknown" => {
                        uncertain = true;
                        recovery = super::recovery::key(&id, &r);
                    }
                    _ => uncertain = true,
                }
            } else {
                uncertain = true
            }
        }
        let decisions = ["prompts", "open_requests"]
            .iter()
            .filter_map(|k| v[*k].as_array())
            .map(Vec::len)
            .sum::<usize>() as u32;
        let running = v["running"].as_bool().ok_or(MISMATCH)?;
        let rows = v["pending"].as_array().ok_or(MISMATCH)?;
        Ok(Snapshot {
            context: self.occupancy(db, &v, !history.is_empty())?,
            session: self.id.clone(),
            model: self.model.clone(),
            history,
            submitted_index: None,
            pending,
            running: running || !rows.is_empty(),
            active_runs: active_runs(rows, &self.socket.profile, &self.id, running),
            uncertain,
            decisions: decisions + u32::from(!v["pending_connection"].is_null()),
            recovery,
            outcome: db.last_outcome(&self.id)?,
            usage: db.usage()?,
        })
    }
}
