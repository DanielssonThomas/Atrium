//! Hermes named profiles borrow the root subscription through Hermes's own
//! credential locks. A profile is never reused on the basis of its name alone.
use super::*;
use std::fs;
use uuid::Uuid;

const PROBLEM: &str =
    "The ChatGPT profile folder changed. Restore the original Hermes profile to reconnect.";
const ID: &str = "subscription.id";
const MARKER: &str = ".atrium-owner";

pub(super) fn profile(root: &Path, installation: &Path, create: bool) -> Result<PathBuf> {
    let id_file = root.join(ID);
    let existing = id_file.try_exists().map_err(|_| PROBLEM)?;
    let id = if existing {
        let saved = fs::read_to_string(&id_file).map_err(|_| PROBLEM)?;
        let parsed = Uuid::parse_str(&saved).map_err(|_| PROBLEM)?;
        if parsed.get_version_num() != 4 || parsed.to_string() != saved {
            return Err(PROBLEM.into());
        }
        saved
    } else if create {
        Uuid::new_v4().to_string()
    } else {
        return Err(PROBLEM.into());
    };
    let parent = installation.join("profiles");
    let name = format!("atrium-{id}");
    let home = parent.join(&name);
    if create && !existing {
        fs::create_dir_all(&parent).map_err(|_| PROBLEM)?;
    }
    if parent.canonicalize().map_err(|_| PROBLEM)?
        != installation
            .canonicalize()
            .map_err(|_| PROBLEM)?
            .join("profiles")
    {
        return Err(PROBLEM.into());
    }
    if !existing {
        // Publish the fully configured profile at once. Otherwise a running
        // multiplexing gateway could claim it before its private owner starts.
        let staging = installation.join(format!(".atrium-{id}"));
        fs::create_dir(&staging).map_err(|_| PROBLEM)?;
        fs::write(
            staging.join("config.yaml"),
            "gateway:\n  standalone: true\n",
        )
        .map_err(|_| PROBLEM)?;
        fs::rename(staging, &home).map_err(|_| PROBLEM)?;
    }
    if home.canonicalize().map_err(|_| PROBLEM)?
        != parent.canonicalize().map_err(|_| PROBLEM)?.join(&name)
    {
        return Err(PROBLEM.into());
    }
    if existing {
        if fs::read_to_string(home.join(MARKER)).map_err(|_| PROBLEM)? != id {
            return Err(PROBLEM.into());
        }
    } else {
        use std::io::Write;
        for file in [home.join(MARKER), id_file] {
            fs::File::create_new(file)
                .and_then(|mut f| f.write_all(id.as_bytes()))
                .map_err(|_| PROBLEM)?;
        }
    }
    Ok(home)
}

#[test]
fn separate_profiles_reject_missing_or_replaced_homes() {
    let dir = std::env::temp_dir().join(Uuid::new_v4().to_string());
    let first = dir.join("a");
    let second = dir.join("b");
    for root in [&first, &second] {
        fs::create_dir_all(root).unwrap();
    }
    let home = profile(&first, &dir, true).unwrap();
    assert_eq!(
        fs::read_to_string(home.join("config.yaml")).unwrap(),
        "gateway:\n  standalone: true\n"
    );
    assert_ne!(home, profile(&second, &dir, true).unwrap());
    assert_eq!(profile(&first, &dir, false).unwrap(), home);
    fs::write(home.join(MARKER), "other").unwrap();
    assert!(profile(&first, &dir, true).is_err());
    fs::write(first.join(ID), "../other").unwrap();
    assert!(profile(&first, &dir, true).is_err());
    fs::remove_dir_all(dir).unwrap();
}
