use super::{
    journal::Journal,
    protocol::{check_receipt, MISMATCH},
    session::Session,
    wire::Snapshot,
    Result,
};
use serde_json::{json, Value};

const STALE: &str = "The operation changed. Reconnect and review its status.";

// A comparison key for a particular review, never a gateway credential.
// The admission and session are always read from native state.
pub fn key(operation: &str, receipt: &Value) -> Option<String> {
    if receipt["status"] != "unknown" {
        return None;
    }
    let epoch = receipt["authority_epoch"].as_u64()?;
    let generation = receipt["execution_generation"].as_u64()?;
    Some(format!("{operation}/{epoch}/{generation}"))
}

impl Session {
    pub fn resolve(&mut self, db: &Journal, expected: &str) -> Result<Snapshot> {
        let Some((operation, Some(admission))) = db.pending(&self.id)? else {
            return Err(STALE.into());
        };
        let receipt = self.socket.rpc(
            "prompt.receipt",
            json!({
                "session_id":self.id,"admission_id":admission
            }),
            &mut |_| {},
        )?;
        check_receipt(&receipt, &self.socket.profile, &self.id, Some(&admission))?;
        if key(&operation, &receipt).as_deref() != Some(expected) {
            return Err(STALE.into());
        }
        let result = self.socket.rpc(
            "prompt.resolve_unknown",
            json!({
                "session_id":self.id,"admission_id":admission,
                "execution_generation":receipt["execution_generation"]
            }),
            &mut |_| {},
        )?;
        check_receipt(&result, &self.socket.profile, &self.id, Some(&admission))?;
        if result["status"] != "terminal" {
            return Err(MISMATCH.into());
        }
        // Only a subsequent authoritative receipt can unlock the local journal.
        self.refresh(db)
    }
}
