use super::*;
use crate::runtime::wire::Context;
use std::time::{SystemTime, UNIX_EPOCH};

impl Session {
    pub(super) fn occupancy(
        &mut self,
        db: &Journal,
        v: &Value,
        has_messages: bool,
    ) -> Result<Context> {
        let info = &v["info"];
        // This is a read of the attached agent. It never creates a turn.
        // Don't poll while streaming or block a valid receipt on a missing gauge.
        let stats =
            if has_messages && v["running"] == false && info["usage"]["context_used"].is_null() {
                self.socket
                    .rpc("session.stats", json!({"session_id":self.id}), &mut |_| {})
                    .unwrap_or_default()
            } else {
                Value::Null
            };
        let mut context = reading(info, &stats);
        context.handoff = db.handoff(&self.socket.profile, &self.id)?;
        (context.last_input, context.last_output) = db.last_tokens(&self.id)?;
        Ok(context)
    }
}

fn reading(info: &Value, stats: &Value) -> Context {
    let u = &info["usage"];
    let number = |v: &Value| v.as_u64().and_then(|n| u32::try_from(n).ok());
    let positive = |v: &Value| number(v).filter(|n| *n > 0);
    // Hermes sends zero counters for a cold agent, even after resuming a long chat.
    let tokens = number(&u["context_used"])
        .or_else(|| positive(&stats["context_tokens"]))
        .or_else(|| positive(&stats["last_prompt_tokens"]));
    let limit = positive(&stats["context_length"])
        .or_else(|| positive(&u["context_max"]))
        .or_else(|| positive(&info["context_length"]));
    let observed = tokens.and_then(|_| {
        SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .ok()?
            .as_secs()
            .try_into()
            .ok()
    });
    Context {
        handoff: None,
        tokens,
        limit,
        observed,
        source: stats["context_source"]
            .as_str()
            .or_else(|| u["context_source"].as_str())
            .map(str::to_owned),
        last_input: None,
        last_output: None,
    }
}

#[test]
fn cold_agent_is_unknown_even_with_accounting_totals() {
    let cold = reading(
        &Value::Null,
        &json!({"input_tokens":2800,"last_prompt_tokens":0,"context_tokens":0,"context_length":null}),
    );
    assert_eq!((cold.tokens, cold.limit, cold.observed), (None, None, None));
    let explicit = reading(&json!({"usage":{"context_used":0}}), &Value::Null);
    assert_eq!(explicit.tokens, Some(0));
}
