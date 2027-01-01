use super::*;
use crate::runtime::setup;

const MISSING: &str = "This conversation is unavailable in this assistant's history.";
impl Session {
    pub fn reopen(
        &mut self,
        root: &Path,
        db: &Journal,
        expected: &str,
        target: &str,
    ) -> Result<Snapshot> {
        if self.id != expected || target == expected {
            return Err(MISSING.into());
        }
        let entry = db
            .conversations()?
            .into_iter()
            .find(|r| r.session == target)
            .ok_or(MISSING)?;
        let original = db.get("binding")?.ok_or(MISMATCH)?;
        let mut b = setup::binding(db)?.ok_or(MISMATCH)?;
        if b.model != self.model || b.provider != self.provider || db.pending(target)?.is_some() {
            return Err(MISMATCH.into());
        }
        let current = self.settled(db, expected)?;
        b.model = entry.model;
        b.provider = entry.provider;
        // The target may be in the other isolated home. Do not copy any
        // text between homes, and never fall back to creating a session.
        let (data, profile) = launch::discover(&b, root)?;
        let socket = Socket::open(data, profile)?;
        let mut next = Self {
            socket,
            id: target.to_owned(),
            model: b.model.clone(),
            provider: b.provider,
            epoch: String::new(),
            seq: 0,
            subscription: String::new(),
        };
        let state = next.restore_snapshot(db, entry.messages)?;
        let updated = serde_json::to_string(&b).map_err(|_| MISMATCH)?;
        db.replace_foreground(
            expected,
            target,
            None,
            Some((original, updated)),
            current.history.len(),
        )?;
        *self = next;
        Ok(state)
    }
    fn restore_snapshot(&mut self, db: &Journal, messages: u32) -> Result<Snapshot> {
        let v = self
            .socket
            .rpc("session.resume", json!({"session_id":self.id}), &mut |_| {})?;
        self.check(&v)?;
        if v["messages_omitted"] == true {
            return Err("Hermes omitted part of this conversation.".into());
        }
        let state = self.project(db, v)?;
        if !transition::clear(&state) || state.history.len() < messages as usize {
            return Err(
                "Hermes could not verify the saved conversation is complete and idle.".into(),
            );
        }
        Ok(state)
    }
}
