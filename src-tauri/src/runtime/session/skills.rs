//! Only verified skill directives enter the normal durable submit path. Never expose a
//! general command runner to the renderer or include expanded instructions in UI.
use super::*;
use std::collections::BTreeSet;

const UNAVAILABLE: &str = "Hermes could not verify this skill. Refresh the list before sending.";
const INVALID: &str = "Use one available Hermes skill at a time.";

fn names(catalog: &Value) -> Result<Vec<String>> {
    // User aliases, built-ins and plugin commands can take precedence over a
    // skill in Hermes. Exclude all collisions, including hidden commands.
    let mut reserved = BTreeSet::new();
    for field in ["canon", "commands", "plugin_commands"] {
        for name in catalog[field].as_object().ok_or(UNAVAILABLE)?.keys() {
            reserved.insert(name.trim_start_matches('/').to_ascii_lowercase());
        }
    }
    let skills = catalog["skills"].as_object().ok_or(UNAVAILABLE)?;
    if skills.len() > 4096
        || catalog["plugin_discovery_error"]
            .as_str()
            .is_some_and(|s| !s.is_empty())
    {
        return Err(UNAVAILABLE.into());
    }
    let mut allowed = BTreeSet::new();
    for key in skills.keys() {
        let Some(name) = key.strip_prefix('/') else {
            continue;
        };
        if !name.is_empty()
            && name.len() <= 128
            && name
                .bytes()
                .all(|c| c.is_ascii_alphanumeric() || b"._-".contains(&c))
            && !reserved.contains(&name.to_ascii_lowercase())
        {
            allowed.insert(name.to_owned());
        }
    }
    Ok(allowed.into_iter().collect())
}

// The GUI worker reads only the admitted text.
// Keep the original invocation on one escaped line for transcript projection.
const HEADER: &str = "[Atrium skill] ";

pub(super) fn invocation(text: &str) -> Option<String> {
    let (quoted, _) = text.strip_prefix(HEADER)?.split_once("\n\n")?;
    let draft: String = serde_json::from_str(quoted).ok()?;
    draft.starts_with('/').then_some(draft)
}

impl Session {
    pub(in crate::runtime) fn admit_skill_text(
        draft: &str,
        payload: &mut Value,
        has_image: bool,
    ) -> Result<()> {
        let expanded = payload["api_text"]
            .as_str()
            .ok_or(INVALID)?
            .replace('@', r"\u0040");
        let invocation = json!(draft).to_string().replace('@', r"\u0040");
        let text = format!("{HEADER}{invocation}\n\n{expanded}");
        if text.len() > 65536 {
            return Err("The expanded skill exceeds 64 KiB. Shorten the request.".into());
        }
        payload["text"] = text.into();
        if has_image {
            payload.as_object_mut().ok_or(INVALID)?.remove("api_text");
        } else {
            payload["api_text"] = expanded.into();
        }
        Ok(())
    }

    pub(in crate::runtime) fn skill_names(
        &mut self,
        db: &Journal,
        expected: &str,
    ) -> Result<Vec<String>> {
        if self.id != expected || db.get("session")?.as_deref() != Some(expected) {
            return Err(MISMATCH.into());
        }
        let catalog = self.socket.rpc(
            "commands.catalog",
            json!({"session_id":expected}),
            &mut |_| {},
        )?;
        names(&catalog)
    }

    pub(in crate::runtime) fn expand_skill(&mut self, db: &Journal, draft: &str) -> Result<String> {
        if self.provider == Provider::Chatgpt {
            return Err("Hermes skills include local instructions and paths. Choose a local model before sending.".into());
        }
        let body = draft.strip_prefix('/').ok_or(INVALID)?;
        let (name, arg) = body.split_once(char::is_whitespace).unwrap_or((body, ""));
        if arg.trim_start().starts_with('/') || name.is_empty() || arg.contains('\0') {
            return Err(INVALID.into());
        }
        let id = self.id.clone();
        if !self.skill_names(db, &id)?.iter().any(|key| key == name) {
            return Err(UNAVAILABLE.into());
        }
        let command = format!("/{name}");
        let suggestions = self.socket.rpc(
            "complete.slash",
            json!({"session_id":id,"text":command}),
            &mut |_| {},
        )?;
        let verified = suggestions["items"].as_array().is_some_and(|items| {
            items.iter().any(|row| {
                row["kind"] == "skill"
                    && row["text"]
                        .as_str()
                        .is_some_and(|key| key.trim_end().trim_start_matches('/') == name)
            })
        });
        if !verified {
            return Err(UNAVAILABLE.into());
        }
        let result = self.socket.rpc(
            "command.dispatch",
            json!({"session_id":id,"name":name,"arg":arg}),
            &mut |_| {},
        )?;
        directive(&result)
    }
}

fn directive(result: &Value) -> Result<String> {
    if result["type"] != "skill" || !result["notice"].is_null() {
        return Err(INVALID.into());
    }
    result["message"]
        .as_str()
        .filter(|text| !text.trim().is_empty() && text.len() <= 65536 && !text.contains('\0'))
        .map(str::to_owned)
        .ok_or_else(|| {
            "Hermes returned an empty or unsupported skill request. Nothing was sent.".into()
        })
}

#[test]
fn no_exec_send_redirect_or_partial_skill_is_admitted() {
    for v in [
        json!({"type":"exec","message":"text"}),
        json!({"type":"send","message":"text"}),
        json!({"type":"skill","message":"partial","notice":"missing"}),
        json!({"type":"skill","message":""}),
        json!({"type":"skill","message":"x".repeat(65537)}),
    ] {
        assert!(directive(&v).is_err());
    }
}
