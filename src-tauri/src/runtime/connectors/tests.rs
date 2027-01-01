use super::*;
use serde_json::json;
use std::fs;

#[test]
fn no_caller_chosen_tool_or_credentials() {
    for invalid in [
        json!({"action":"tools"}),
        json!({"action":"inspect","path":"other"}),
        json!({"action":"read","account":"sample"}),
        json!({"action":"hosted","token":"fake"}),
        json!({"action":"connect","revision":"sample","url":"other"}),
    ] {
        assert!(serde_json::from_value::<Request>(invalid).is_err());
    }
    let leaked = json!({"checked":1, "skill":true, "token":"private"});
    assert!(serde_json::from_value::<Report>(leaked).is_err());
}

#[test]
fn installed_connector_if_requested() {
    if std::env::var_os("ATRIUM_CONNECTOR_SMOKE").is_none() {
        return;
    }
    let exe = setup::candidate().unwrap();
    let dir = std::env::temp_dir().join(format!("Atrium-connector-{}", uuid::Uuid::new_v4()));
    fs::create_dir(&dir).unwrap();
    let empty = review(&exe, &dir, Request::Inspect {}).unwrap();
    assert!(empty.skill && empty.revision.is_none());
    assert!(!dir.join("auth.json").exists());
    let project = paths::installation(&exe).unwrap().join("hermes-agent");
    // Run production review logic with installed Hermes and a fake HTTP transport.
    let output = paths::interpreter(&exe, &dir)
        .unwrap()
        .arg(include_str!("synthetic.py"))
        .arg(project)
        .arg(Path::new(env!("CARGO_MANIFEST_DIR")).join("src/runtime/connectors/review.py"))
        .output()
        .unwrap();
    assert!(
        output.status.success(),
        "{}",
        String::from_utf8_lossy(&output.stdout)
    );
    assert_eq!(output.stdout, b"verified");
    fs::remove_dir_all(&dir).unwrap();
}
