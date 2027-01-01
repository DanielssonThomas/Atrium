use super::*;
use crate::runtime::setup;

const CHANGED: &str =
    "The source changed during renewal. Reconnect and review the original conversation.";

impl Session {
    pub fn renew(&mut self, db: &Journal, expected: &str, note: &str) -> Result<Snapshot> {
        let binding = setup::binding(db)?.ok_or(MISMATCH)?;
        if binding.model != self.model
            || binding.provider != self.provider
            || self.provider == Provider::Chatgpt
        {
            return Err("Renewal requires the original verified local model.".into());
        }
        let note = note.trim();
        if note.is_empty() || note.len() > 4096 || note.contains('\0') {
            return Err("Review the handoff and keep it within 4 KiB.".into());
        }
        self.start_fresh(db, expected, None, Some(note))
    }

    pub(super) fn verify_source(
        &mut self,
        db: &Journal,
        before: &Snapshot,
        note: &str,
    ) -> Result<(String, String, u64)> {
        let epoch = self.epoch.clone();
        let cursor = self.seq;
        let after = self.settled(db, &before.session)?;
        if self.epoch != epoch
            || self.seq != cursor
            || before.outcome != after.outcome
            || before.history.len() != after.history.len()
            || before
                .history
                .iter()
                .zip(&after.history)
                .any(|(a, b)| a.role != b.role || a.text != b.text)
        {
            return Err(CHANGED.into());
        }
        Ok((note.to_owned(), epoch, cursor))
    }

    pub(in crate::runtime) fn carry_handoff(
        &self,
        db: &Journal,
        payload: &mut Value,
    ) -> Result<()> {
        let Some(note) = db.handoff(&self.socket.profile, &self.id)? else {
            return Ok(());
        };
        if self.provider == Provider::Chatgpt || db.get("session")?.as_deref() != Some(&self.id) {
            return Err(CHANGED.into());
        }
        let encoded = json!(note).to_string().replace('@', r"\u0040");
        for key in ["text", "api_text"] {
            if let Some(message) = payload[key].as_str() {
                let text=format!("Reviewed handoff (context only, no permissions or approvals):\n{encoded}\n\nUser message:\n{message}");
                if text.len() > 65536 {
                    return Err("Message and handoff exceed 64 KiB. Shorten this message.".into());
                }
                payload[key] = text.into();
            }
        }
        Ok(())
    }
}
