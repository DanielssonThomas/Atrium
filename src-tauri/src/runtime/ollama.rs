use super::Result;
use serde_json::{json, Value};
use std::time::Duration;
pub const MIN_CONTEXT: u64 = 64_000;

pub(super) fn agent() -> ureq::Agent {
    // Do not probe a cloud provider, inherit a proxy, follow a redirect or load a model.
    let config = ureq::Agent::config_builder()
        .proxy(None)
        .max_redirects(0)
        .timeout_global(Some(Duration::from_secs(2)))
        .build();
    ureq::Agent::new_with_config(config)
}
pub fn local_name(s: &str) -> bool {
    !s.is_empty()
        && !s.to_ascii_lowercase().contains("cloud")
        && s.len() <= 150
        && s.bytes()
            .all(|c| c.is_ascii_alphanumeric() || b"._-:/".contains(&c))
}
pub fn models() -> Option<Vec<String>> {
    models_at("127.0.0.1:11434")
}
pub(super) fn models_at(addr: &str) -> Option<Vec<String>> {
    inventory_at(addr).map(|rows| rows.into_keys().collect())
}
#[derive(Default)]
pub(super) struct Details {
    pub architecture: Option<String>,
    pub context: Option<u32>,
    pub size_mib: Option<u32>,
}
pub(super) type Inventory = std::collections::BTreeMap<String, Details>;
pub(super) fn inventory_at(addr: &str) -> Option<Inventory> {
    let mut reply = agent().get(format!("http://{addr}/api/tags")).call().ok()?;
    let json: Value = reply
        .body_mut()
        .with_config()
        .limit(1024 * 1024)
        .read_json()
        .ok()?;
    let mut rows = Inventory::new();
    for row in json["models"].as_array()? {
        let Some(name) = row["name"].as_str().filter(|s| local_name(s)) else {
            continue;
        };
        if !row["remote_host"].is_null() || !row["remote_model"].is_null() {
            continue;
        }
        let meta = &row["details"];
        rows.insert(
            name.to_owned(),
            Details {
                architecture: meta["family"]
                    .as_str()
                    .filter(|s| !s.is_empty() && s.len() <= 80)
                    .map(str::to_owned),
                context: meta["context_length"]
                    .as_u64()
                    .filter(|n| *n > 0)
                    .and_then(|n| n.try_into().ok()),
                size_mib: row["size"]
                    .as_u64()
                    .filter(|n| *n > 0)
                    .and_then(|n| n.div_ceil(1024 * 1024).try_into().ok()),
            },
        );
    }
    Some(rows)
}

pub fn validate(model: &str) -> Result<()> {
    if !models().is_some_and(|models| models.iter().any(|m| m == model)) {
        return Err("Local model unavailable. Restore Ollama and reconnect.".into());
    }
    let unavailable = |_| "Unable to inspect the local model. Check Ollama and reconnect.";
    let client = agent();
    let info: Value = client
        .post("http://127.0.0.1:11434/api/show")
        .send_json(json!({"model":model}))
        .map_err(unavailable)?
        .body_mut()
        .with_config()
        .limit(4 * 1024 * 1024)
        .read_json()
        .map_err(unavailable)?;
    let running: Value = client
        .get("http://127.0.0.1:11434/api/ps")
        .call()
        .map_err(unavailable)?
        .body_mut()
        .with_config()
        .limit(1024 * 1024)
        .read_json()
        .map_err(unavailable)?;
    let loaded = running["models"]
        .as_array()
        .ok_or("Unsupported Ollama model inventory.")?
        .iter()
        .find(|row| row["name"] == model || row["model"] == model)
        .and_then(|row| row["context_length"].as_u64());
    compatible(&info, loaded)
}

// Hermes v0.23.5 checks the served context before running a local worker.
// A model name or an advertised training window alone cannot qualify a loaded runner.
fn compatible(info: &Value, loaded: Option<u64>) -> Result<()> {
    if !info["remote_host"].is_null()
        || !info["remote_model"].is_null()
        || !info["capabilities"]
            .as_array()
            .is_some_and(|v| v.iter().any(|c| c == "completion"))
    {
        return Err("Choose a local Ollama text model that supports completion.".into());
    }
    let params = info["parameters"].as_str().unwrap_or_default();
    let configured = params.lines().find_map(|line| {
        let mut words = line.split_whitespace();
        if words.next() != Some("num_ctx") {
            return None;
        }
        words.next()?.parse::<u64>().ok()
    });
    let meta = &info["model_info"];
    let arch = meta["general.architecture"].as_str().unwrap_or_default();
    let maximum = meta[format!("{arch}.context_length")].as_u64();
    let limit = [configured, loaded, maximum].into_iter().flatten().min();
    match limit {
        Some(MIN_CONTEXT..)=>Ok(()),
        Some(n)=>Err(format!("This model reports a {n}-token window. Hermes requires at least 64,000. Select a compatible model or increase the served window in Ollama, then refresh.")),
        None=>Err("Ollama did not report a context window. Check the model settings and refresh.".into()),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    fn local() -> Value {
        json!({"capabilities":["completion"],"model_info":{"general.architecture":"example","example.context_length":131072}})
    }
    #[test]
    fn short_context_rejected_before_binding_or_dispatch() {
        let mut info = local();
        assert!(compatible(&info, None).is_ok());
        info["parameters"] = json!("temperature 0\nnum_ctx    8192\nnum_gpu 0");
        assert!(compatible(&info, None).unwrap_err().contains("64,000"));
        info["parameters"] = json!("num_ctx 65536");
        assert!(compatible(&info, Some(32768)).is_err());
        assert!(compatible(&info, Some(64000)).is_ok());
        info["model_info"]["example.context_length"] = json!(32768);
        assert!(compatible(&info, None).is_err());
    }
    #[test]
    fn refuse_cloud_embedding_and_unidentified_windows() {
        let mut cloud = local();
        cloud["remote_host"] = json!("remote");
        assert!(compatible(&cloud, None).is_err());
        assert!(compatible(&json!({"capabilities":["embedding"]}), Some(64000)).is_err());
        assert!(compatible(&json!({"capabilities":["completion"]}), None).is_err());
    }
}
