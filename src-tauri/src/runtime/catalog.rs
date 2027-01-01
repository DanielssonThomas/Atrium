//! Machine assets only. No profile contents, network calls or tensor reads.
mod gguf;
pub(super) mod manifests;
#[cfg(test)]
mod tests;

use super::{ollama, wire::LocalModel};
use sha2::{Digest, Sha256};
use std::{
    collections::{BTreeMap, BTreeSet, HashMap},
    env, fs,
    path::{Path, PathBuf},
    sync::{LazyLock, Mutex},
};

pub(super) fn configured_homes() -> Vec<PathBuf> {
    let mut roots = Vec::new();
    if let Some(home) = env::var_os("HERMES_HOME")
        .map(PathBuf::from)
        .filter(|p| p.is_absolute())
    {
        if let Some(profiles) = home.parent().filter(|p| p.ends_with("profiles")) {
            if let Some(root) = profiles.parent() {
                roots.push(root.to_owned())
            }
        }
        roots.push(home);
    }
    roots
}

pub(super) fn homes() -> Vec<PathBuf> {
    let mut roots = configured_homes();
    if let Some(home) = super::setup::installer::default_home() {
        roots.push(home);
    }
    if let Some(home) = env::var_os("USERPROFILE")
        .map(PathBuf::from)
        .filter(|p| p.is_absolute())
    {
        roots.push(home.join(".hermes"));
    }
    roots
}
fn folders(roots: Vec<PathBuf>) -> BTreeSet<PathBuf> {
    let mut dirs = BTreeSet::new();
    for root in roots {
        dirs.insert(root.join("models"));
        for child in fs::read_dir(root.join("profiles"))
            .into_iter()
            .flatten()
            .flatten()
        {
            let path = child.path();
            let name = child.file_name();
            let Some(id) = name.to_str() else { continue };
            if !(1..=64).contains(&id.len())
                || !id.as_bytes()[0].is_ascii_alphanumeric()
                || !id
                    .bytes()
                    .all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || b"_-".contains(&c))
            {
                continue;
            }
            if [
                "config.yaml",
                ".env",
                "SOUL.md",
                "profile.yaml",
                "auth.json",
                "state.db",
            ]
            .iter()
            .any(|marker| path.join(marker).is_file())
            {
                dirs.insert(path.join("models"));
            }
        }
    }
    dirs
}
fn staged(dir: &Path) -> Vec<(PathBuf, String, u32, u64)> {
    let mut files = BTreeMap::new();
    for entry in fs::read_dir(dir).into_iter().flatten().flatten() {
        let path = entry.path();
        if !path
            .extension()
            .is_some_and(|e| e.eq_ignore_ascii_case("gguf"))
        {
            continue;
        }
        let Some(stem) = path.file_stem().and_then(|s| s.to_str()) else {
            continue;
        };
        if stem.to_ascii_lowercase().starts_with("mmproj") {
            continue;
        }
        if let Ok(meta) = path.metadata() {
            if meta.is_file() && meta.len() > 0 {
                files.insert(stem.to_owned(), (path, meta.len()));
            }
        }
    }
    files
        .iter()
        .filter_map(|(stem, (path, length))| {
            let mut name = stem.as_str();
            let mut parts = 1;
            let mut size = *length;
            if let Some((head, total)) = stem.rsplit_once("-of-") {
                if let Some((base, index)) = head.rsplit_once('-') {
                    if total.len() == 5
                        && index.len() == 5
                        && index
                            .bytes()
                            .chain(total.bytes())
                            .all(|b| b.is_ascii_digit())
                    {
                        parts = total.parse::<u32>().ok()?;
                        if index != "00001" || parts == 0 || parts as usize > files.len() {
                            return None;
                        }
                        for part in 2..=parts {
                            size = size.checked_add(
                                files.get(&format!("{base}-{part:05}-of-{total}"))?.1,
                            )?;
                        }
                        name = base;
                    }
                }
            }
            Some((path.clone(), name.to_owned(), parts, size))
        })
        .collect()
}
fn alias(name: &str, key: &str) -> String {
    let slug: String = name
        .chars()
        .take(80)
        .map(|c| {
            if c.is_ascii_alphanumeric() || c == '.' {
                c.to_ascii_lowercase()
            } else {
                '-'
            }
        })
        .collect();
    format!("atrium-{}:{key}", slug.trim_matches(['-', '.']))
}

// Reconnect and recovery must not repeatedly parse unchanged vocabularies.
static CACHE: LazyLock<Mutex<HashMap<String, gguf::Metadata>>> = LazyLock::new(Default::default);
fn inspect(path: &Path, key: &str) -> Option<gguf::Metadata> {
    if let Some(meta) = CACHE.lock().ok()?.get(key) {
        return Some(meta.clone());
    }
    let meta = gguf::inspect(path)?;
    let mut cache = CACHE.lock().ok()?;
    if cache.len() >= 256 {
        cache.clear()
    }
    cache.insert(key.to_owned(), meta.clone());
    Some(meta)
}
pub(super) fn files() -> Vec<LocalModel> {
    let mut seen = BTreeSet::new();
    let mut out = Vec::new();
    for dir in folders(homes()) {
        for (path, name, parts, size) in staged(&dir) {
            let Ok(physical) = path.canonicalize() else {
                continue;
            };
            if !seen.insert(physical.clone()) {
                continue;
            }
            let Ok(modified) = physical.metadata().and_then(|m| m.modified()) else {
                continue;
            };
            let Some(file) = physical.to_str() else {
                continue;
            };
            let file = file.strip_prefix(r"\\?\").unwrap_or(file);
            let digest = Sha256::digest(format!("{file}\0{size}\0{modified:?}"));
            let key = digest[..8]
                .iter()
                .map(|b| format!("{b:02x}"))
                .collect::<String>();
            let Some(metadata) = inspect(&physical, &key) else {
                continue;
            };
            let context = metadata.context.and_then(|n| n.try_into().ok());
            let tag = alias(&name, &key);
            let eligible = parts == 1
                && context.is_some_and(|n| u64::from(n) >= ollama::MIN_CONTEXT)
                && ollama::local_name(&tag)
                && Path::new(file).is_absolute()
                && file.as_bytes().get(1) == Some(&b':')
                && !file.contains(['[', ']', '*', '?', '"', '#'])
                && !file.chars().any(char::is_control);
            out.push(LocalModel {
                name,
                file: Some(file.to_owned()),
                size_mib: size.div_ceil(1024 * 1024).try_into().ok(),
                context,
                architecture: Some(metadata.architecture),
                alias: eligible.then_some(tag),
                parts,
            });
        }
    }
    out
}
fn registry(online: &ollama::Inventory, installed: BTreeMap<String, u32>) -> Vec<LocalModel> {
    let names = online
        .keys()
        .chain(installed.keys())
        .filter(|s| ollama::local_name(s))
        .collect::<BTreeSet<_>>();
    names
        .into_iter()
        .map(|name| LocalModel {
            name: name.clone(),
            size_mib: online
                .get(name)
                .and_then(|row| row.size_mib)
                .or_else(|| installed.get(name).copied()),
            file: None,
            architecture: online.get(name).and_then(|row| row.architecture.clone()),
            context: online.get(name).and_then(|row| row.context),
            parts: 0,
            alias: None,
        })
        .collect()
}
pub(super) fn discover(online: &ollama::Inventory) -> Vec<LocalModel> {
    let mut rows = registry(online, manifests::installed());
    rows.extend(files());
    rows
}
