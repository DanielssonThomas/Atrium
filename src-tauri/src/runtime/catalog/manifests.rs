use serde_json::Value;
use std::{
    collections::BTreeMap,
    fs::{self, File},
    io::Read,
    path::{Path, PathBuf},
};

const MAX_MANIFEST: u64 = 1024 * 1024;
const MAX_ENTRIES: usize = 10_000;
const MIB: u64 = 1024 * 1024;

pub(super) fn installed() -> BTreeMap<String, u32> {
    let root = std::env::var_os("OLLAMA_MODELS")
        .filter(|value| !value.is_empty())
        .map(PathBuf::from)
        .or_else(|| {
            std::env::var_os("USERPROFILE").map(|home| PathBuf::from(home).join(".ollama/models"))
        });
    root.map_or_else(BTreeMap::new, |path| scan(&path))
}

// Read only the fixed registry/namespace/model/tag tree, never arbitrary descendants.
pub(in crate::runtime) fn scan(root: &Path) -> BTreeMap<String, u32> {
    let mut found = BTreeMap::new();

    let blobs = root.join("blobs");
    if !plain_dir(root) || !plain_dir(&blobs) {
        return found;
    }
    let mut budget = MAX_ENTRIES;
    for folder in ["manifests-v2", "manifests"] {
        let manifests = root.join(folder);
        if !plain_dir(&manifests) {
            continue;
        }
        for (registry, registry_path) in directories(&manifests, &mut budget) {
            for (namespace, namespace_path) in directories(&registry_path, &mut budget) {
                for (model, model_path) in directories(&namespace_path, &mut budget) {
                    for (tag, manifest) in entries(&model_path, &mut budget) {
                        let name = match (registry.as_str(), namespace.as_str()) {
                            ("registry.ollama.ai" | "ollama.com", "library") => {
                                format!("{model}:{tag}")
                            }
                            ("registry.ollama.ai" | "ollama.com", _) => {
                                format!("{namespace}/{model}:{tag}")
                            }
                            _ => format!("{registry}/{namespace}/{model}:{tag}"),
                        };
                        if name.len() > 150 || name.to_ascii_lowercase().contains("cloud") {
                            continue;
                        }
                        if let Some(size) = manifest_size(&manifest, &blobs) {
                            found.entry(name).or_insert(size);
                        }
                    }
                }
            }
        }
    }
    found
}

fn plain_dir(path: &Path) -> bool {
    fs::symlink_metadata(path).is_ok_and(|m| m.is_dir() && !m.file_type().is_symlink())
}
fn entries(path: &Path, budget: &mut usize) -> Vec<(String, PathBuf)> {
    let mut result = Vec::new();
    let Ok(iter) = fs::read_dir(path) else {
        return result;
    };
    for entry in iter.take(*budget) {
        *budget -= 1;
        let Ok(entry) = entry else { continue };
        let Some(name) = entry.file_name().to_str().map(str::to_owned) else {
            continue;
        };
        if name.is_empty()
            || !name
                .bytes()
                .all(|c| c.is_ascii_alphanumeric() || b"._-".contains(&c))
        {
            continue;
        }
        result.push((name, entry.path()));
    }
    result
}
fn directories(path: &Path, budget: &mut usize) -> Vec<(String, PathBuf)> {
    entries(path, budget)
        .into_iter()
        .filter(|(_, path)| plain_dir(path))
        .collect()
}
fn manifest_size(path: &Path, blobs: &Path) -> Option<u32> {
    let metadata = fs::symlink_metadata(path).ok()?;
    if !metadata.is_file() || metadata.file_type().is_symlink() || metadata.len() > MAX_MANIFEST {
        return None;
    }
    let mut bytes = Vec::new();
    File::open(path)
        .ok()?
        .take(MAX_MANIFEST + 1)
        .read_to_end(&mut bytes)
        .ok()?;
    if bytes.len() as u64 > MAX_MANIFEST {
        return None;
    }
    let manifest: Value = serde_json::from_slice(&bytes).ok()?;
    if manifest["schemaVersion"].as_u64() != Some(2)
        || !manifest["remote_host"].is_null()
        || !manifest["remote_model"].is_null()
    {
        return None;
    }
    let layers = manifest["layers"].as_array()?;
    let mut total = 0u64;
    let mut models = 0;
    for layer in layers {
        let kind = layer["mediaType"].as_str()?;
        if kind.to_ascii_lowercase().contains("remote")
            || kind.to_ascii_lowercase().contains("cloud")
        {
            return None;
        }
        if kind != "application/vnd.ollama.image.model" {
            continue;
        }
        let digest = layer["digest"].as_str()?.strip_prefix("sha256:")?;
        if digest.len() != 64 || !digest.bytes().all(|b| b.is_ascii_hexdigit()) {
            return None;
        }
        let size = layer["size"].as_u64()?;
        if size == 0 {
            return None;
        }
        let blob = fs::symlink_metadata(blobs.join(format!("sha256-{digest}"))).ok()?;
        if !blob.is_file() || blob.file_type().is_symlink() || blob.len() != size {
            return None;
        }
        total = total.checked_add(size)?;
        models += 1;
    }
    if models == 0 {
        return None;
    }
    u32::try_from(total.saturating_add(MIB - 1) / MIB).ok()
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;
    use std::{
        fs,
        path::PathBuf,
        sync::atomic::{AtomicU64, Ordering},
    };

    static NEXT: AtomicU64 = AtomicU64::new(0);
    struct Fixture(PathBuf);
    impl Fixture {
        fn new() -> Self {
            let root = std::env::temp_dir().join(format!(
                "atrium-manifests-{}-{}",
                std::process::id(),
                NEXT.fetch_add(1, Ordering::Relaxed)
            ));
            fs::create_dir_all(&root).unwrap();
            Self(root)
        }
        fn manifest(&self, name: &str, body: &str) {
            let path = self.0.join("manifests").join(name);
            fs::create_dir_all(path.parent().unwrap()).unwrap();
            fs::write(path, body).unwrap();
        }
        fn blob(&self, digest: &str, bytes: &[u8]) {
            let path = self.0.join("blobs").join(format!("sha256-{digest}"));
            fs::create_dir_all(path.parent().unwrap()).unwrap();
            fs::write(path, bytes).unwrap();
        }
    }
    impl Drop for Fixture {
        fn drop(&mut self) {
            let _ = fs::remove_dir_all(&self.0);
        }
    }
    fn model(digest: &str, size: usize) -> String {
        json!({"schemaVersion":2,"layers":[{"mediaType":"application/vnd.ollama.image.model","digest":format!("sha256:{digest}"),"size":size}]}).to_string()
    }
    #[test]
    fn discovers_installed_tags_and_custom_namespaces() {
        let f = Fixture::new();
        let digest = "a".repeat(64);
        f.blob(&digest, b"model");
        for name in [
            "registry.ollama.ai/library/example/4b",
            "registry.ollama.ai/library/example/4b-instruct",
            "registry.ollama.ai/team/other/latest",
        ] {
            f.manifest(name, &model(&digest, 5));
        }
        let rows = scan(&f.0);
        assert_eq!(rows.len(), 3);
        assert_eq!(rows.get("example:4b"), Some(&1));
        assert_eq!(rows.get("example:4b-instruct"), Some(&1));
        assert_eq!(rows.get("team/other:latest"), Some(&1));
    }
    #[test]
    fn excludes_missing_malformed_remote_and_mismatched_blobs() {
        let f = Fixture::new();
        let digest = "b".repeat(64);
        f.blob(&digest, b"model");
        f.manifest(
            "registry.ollama.ai/library/mismatch/latest",
            &model(&digest, 6),
        );
        f.manifest(
            "registry.ollama.ai/library/missing/latest",
            &model(&"c".repeat(64), 5),
        );
        f.manifest("registry.ollama.ai/library/bad/latest", "not json");
        f.manifest(
            "registry.ollama.ai/library/huge/latest",
            &" ".repeat(1024 * 1024 + 1),
        );
        f.manifest("registry.ollama.ai/library/remote/latest", &json!({"schemaVersion":2,"remote_host":"example","layers":[{"mediaType":"application/vnd.ollama.image.model","digest":format!("sha256:{digest}"),"size":5}]}).to_string());
        f.manifest(
            "registry.ollama.ai/library/cloud/latest",
            &model(&digest, 5),
        );
        f.manifest(
            "registry.ollama.ai/library/invalid/latest",
            &model("../../escape", 5),
        );
        assert!(scan(&f.0).is_empty());
    }
    #[cfg(windows)]
    #[test]
    fn ignores_symlinked_manifest_when_creation_is_allowed() {
        use std::os::windows::fs::symlink_file;
        let f = Fixture::new();
        let digest = "d".repeat(64);
        f.blob(&digest, b"model");
        f.manifest(
            "registry.ollama.ai/library/valid/latest",
            &model(&digest, 5),
        );
        let source =
            f.0.join("manifests/registry.ollama.ai/library/valid/latest");
        let link = f.0.join("manifests/registry.ollama.ai/library/valid/link");
        if symlink_file(source, link).is_ok() {
            assert_eq!(scan(&f.0).len(), 1);
        }
    }
}
