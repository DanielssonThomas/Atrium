use serde_json::Value;
use std::{
    fs,
    path::Path,
    thread::sleep,
    time::{Duration, Instant},
};
use tauri::{Manager, Webview};

fn ollama_names(value: &Value) -> Option<Vec<String>> {
    let mut names = Vec::new();
    for row in value["models"].as_array()? {
        if !row["remote_host"].is_null() || !row["remote_model"].is_null() {
            continue;
        }
        if let Some(name) = row["name"]
            .as_str()
            .or_else(|| row["model"].as_str())
            .filter(|n| super::ollama::local_name(n))
        {
            let name = format!("ollama:{name}");
            if !names.contains(&name) {
                names.push(name);
            }
        }
    }
    Some(names)
}

fn hermes_names(value: &Value, id: &str, nonce: &str, eligible: &[String]) -> Option<Vec<String>> {
    if value["id"].as_str()? != id || value["nonce"].as_str()? != nonce {
        return None;
    }
    let mut names = Vec::new();
    for item in value["models"].as_array()? {
        let name = item.as_str()?;
        if eligible.iter().any(|e| e == name) {
            let name = format!("hermes:{name}");
            if !names.contains(&name) {
                names.push(name);
            }
        }
    }
    Some(names)
}

pub(super) fn hermes(home: &Path) -> Option<Vec<String>> {
    let router = super::local::ready(home)?;
    let nonce = uuid::Uuid::new_v4().to_string();
    let request = home.join(format!("residency-{}-{nonce}.request", router.id));
    let response = home.join(format!("residency-{}-{nonce}.json", router.id));
    fs::OpenOptions::new()
        .write(true)
        .create_new(true)
        .open(&request)
        .ok()?;
    let deadline = Instant::now() + Duration::from_secs(7);
    let result = loop {
        if let Ok(metadata) = response.metadata() {
            if metadata.len() > 1024 * 1024 {
                break None;
            }
            let value = fs::read(&response)
                .ok()
                .and_then(|b| serde_json::from_slice::<Value>(&b).ok());
            let current = super::local::ready(home);
            break current
                .filter(|r| r.id == router.id && r.port == router.port)
                .and_then(|_| {
                    value.and_then(|v| hermes_names(&v, &router.id, &nonce, &router.models))
                });
        }
        if Instant::now() >= deadline {
            break None;
        }
        sleep(Duration::from_millis(100));
    };
    let _ = fs::remove_file(request);
    let _ = fs::remove_file(response);
    result
}

fn ollama() -> Option<Vec<String>> {
    let mut response = super::ollama::agent()
        .get("http://127.0.0.1:11434/api/ps")
        .call()
        .ok()?;
    let value = response
        .body_mut()
        .with_config()
        .limit(1024 * 1024)
        .read_json()
        .ok()?;
    ollama_names(&value)
}

#[tauri::command]
pub async fn loaded_models(webview: Webview) -> super::Result<Vec<String>> {
    crate::trusted(&webview)?;
    let home = webview
        .path()
        .app_local_data_dir()
        .map_err(|_| "Model residency unavailable.")?
        .join(super::local::HOME);
    tauri::async_runtime::spawn_blocking(move || {
        let mut names = ollama().unwrap_or_default();
        names.extend(hermes(&home).unwrap_or_default());
        names
    })
    .await
    .map_err(|_| "Model residency unavailable.".into())
}
#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn ollama_reports_only_valid_local_running_names() {
        let response = json!({"models":[
            {"name":"small:latest"}, {"model":"other:latest"},
            {"name":"remote:latest", "remote_host":"example"},
            {"name":"bad name"}, {"name":"small:latest"}
        ]});
        assert_eq!(
            ollama_names(&response),
            Some(vec![
                "ollama:small:latest".to_string(),
                "ollama:other:latest".to_string()
            ])
        );
        assert_eq!(ollama_names(&json!({"models": {}})), None);
    }

    #[test]
    fn hermes_snapshot_requires_current_owner_and_nonce_and_eligible_names() {
        let eligible = vec!["one".to_string(), "two".to_string()];
        let snapshot = json!({"id":"owner", "nonce":"request", "models":["one", "unknown", "one"]});
        assert_eq!(
            hermes_names(&snapshot, "owner", "request", &eligible),
            Some(vec!["hermes:one".to_string()])
        );
        assert_eq!(hermes_names(&snapshot, "other", "request", &eligible), None);
        assert_eq!(hermes_names(&snapshot, "owner", "old", &eligible), None);
        assert_eq!(
            hermes_names(
                &json!({"id":"owner", "nonce":"request", "models":"one"}),
                "owner",
                "request",
                &eligible
            ),
            None
        );
    }
}
