//! Publish a fresh, inactive local profile. No existing home may be merged or replaced.
use super::Result;
use serde::Deserialize;
use std::{collections::BTreeSet, fs, path::Path};
use tauri::{Manager, Webview};
use uuid::Uuid;

const FAILED: &str = "The staged profile could not be verified. No assistant was switched.";

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Record {
    index: u16,
    kind: String,
    text: String,
}

#[tauri::command]
pub async fn stage_profile(
    webview: Webview,
    profile: String,
    digest: String,
    records: Vec<Record>,
    verify: bool,
) -> Result<()> {
    crate::trusted(&webview)?;
    let base = webview.path().app_local_data_dir().map_err(|_| FAILED)?;
    tauri::async_runtime::spawn_blocking(move || {
        publish(&base, &profile, &digest, &records, verify).map_err(|_| FAILED.to_owned())
    })
    .await
    .map_err(|_| FAILED)?
}

type Files = Vec<(&'static str, String)>;

fn contents(id: &str, digest: &str, records: &[Record]) -> std::io::Result<Files> {
    if !Uuid::parse_str(id).is_ok_and(|v| v.get_version_num() == 4 && v.to_string() == id)
        || digest.len() != 64
        || !digest.bytes().all(|c| c.is_ascii_hexdigit())
        || records.len() > 256
    {
        return Err(invalid());
    }
    let mut origin = format!("profile {id}\nreview {digest}\n");
    let mut indexes = BTreeSet::new();
    let mut seen = BTreeSet::new();
    let (mut prefs, mut notes) = (Vec::new(), Vec::new());
    for r in records {
        let out = match r.kind.as_str() {
            "preference" => &mut prefs,
            "fact" | "relationship" | "convention" => &mut notes,
            _ => return Err(invalid()),
        };
        if !indexes.insert(r.index)
            || !seen.insert(&r.text)
            || r.text.trim() != r.text
            || r.text.is_empty()
            || r.text.len() > 1024
            || r.text.contains(['§', '@', '/', '\\'])
            || r.text.chars().any(char::is_control)
        {
            return Err(invalid());
        }
        out.push(r.text.as_str());
        origin.push_str(&format!("{} {} {}\n", r.index, r.kind, out.len()));
    }
    let mut files = vec![("migration.txt", origin)];
    for (name, records) in [
        ("hermes/memories/USER.md", prefs),
        ("hermes/memories/MEMORY.md", notes),
    ] {
        let joined = records.join("\n§\n");
        if joined.len() > 16384 {
            return Err(invalid());
        }
        if !joined.is_empty() {
            files.push((name, joined));
        }
    }
    Ok(files)
}

fn invalid() -> std::io::Error {
    std::io::Error::other(FAILED)
}

fn compare(root: &Path, files: &Files) -> std::io::Result<()> {
    // Compare the entire tree. A binding, task, extra file or redirected path fails closed.
    for (name, count) in [("", 2), ("hermes", 1), ("hermes/memories", files.len() - 1)] {
        let path = if name.is_empty() {
            root.to_owned()
        } else {
            root.join(name)
        };
        if fs::canonicalize(&path)? != path || fs::read_dir(path)?.count() != count {
            return Err(invalid());
        }
    }
    for (name, body) in files {
        let path = root.join(name);
        if fs::canonicalize(&path)? != path
            || fs::metadata(&path)?.len() != body.len() as u64
            || fs::read_to_string(path)? != *body
        {
            return Err(invalid());
        }
    }
    Ok(())
}

fn publish(
    base: &Path,
    id: &str,
    digest: &str,
    records: &[Record],
    verify: bool,
) -> std::io::Result<()> {
    let files = contents(id, digest, records)?;
    fs::create_dir_all(base)?;
    let base = fs::canonicalize(base)?;
    let root = base.join(id);
    if !verify && !root.try_exists()? {
        let temp = base.join(format!(".stage-{}", Uuid::new_v4()));
        fs::create_dir(&temp)?;
        let result = (|| {
            fs::create_dir_all(temp.join("hermes/memories"))?;
            for (name, body) in &files {
                fs::write(temp.join(name), body)?;
            }
            compare(&temp, &files)?;
            fs::rename(&temp, &root)
        })();
        if result.is_err() {
            let _ = fs::remove_dir_all(&temp);
        }
        result?;
    }
    compare(&root, &files)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn rechecks_private_records_and_refuses_extra_or_changed_data() {
        let base = std::env::temp_dir().join(Uuid::new_v4().to_string());
        let id = Uuid::new_v4().to_string();
        let digest = "d".repeat(64);
        let rows = [
            Record {
                index: 3,
                kind: "preference".into(),
                text: "Tea with milk".into(),
            },
            Record {
                index: 5,
                kind: "relationship".into(),
                text: "Mila mentors Sam".into(),
            },
        ];
        let run = |verify| publish(&base, &id, &digest, &rows, verify);
        assert!(run(true).is_err());
        assert!(publish(&base, "atrium", &digest, &rows, false).is_err());
        run(false).unwrap();
        run(false).unwrap();
        run(true).unwrap();
        let home = base.join(&id).join("hermes");
        let read = |name| fs::read_to_string(home.join("memories").join(name)).unwrap();
        assert_eq!(read("USER.md"), "Tea with milk");
        assert_eq!(read("MEMORY.md"), "Mila mentors Sam");
        assert!(!fs::read_to_string(base.join(&id).join("migration.txt"))
            .unwrap()
            .contains("Mila"));
        assert!(publish(&base, &id, &"f".repeat(64), &rows, false).is_err());
        fs::write(home.join("auth.json"), "unexpected").unwrap();
        assert!(run(true).is_err());
        fs::remove_file(home.join("auth.json")).unwrap();
        fs::write(home.join("memories/MEMORY.md"), "Sam mentors Mila").unwrap();
        assert!(run(true).is_err());
        assert!(run(false).is_err());
        assert_eq!(read("MEMORY.md"), "Sam mentors Mila");
        fs::remove_dir_all(base).unwrap();
    }
}
