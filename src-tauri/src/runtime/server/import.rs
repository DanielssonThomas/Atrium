use super::*;
use crate::runtime::catalog;
use crate::runtime::wire::LocalModel;
use std::{fs, io::Write};
static IMPORT: Mutex<()> = Mutex::new(());
const FAILED:&str="Ollama could not register the file. Check free disk space, GGUF support and the running Ollama version, then refresh.";

fn reviewed(alias: &str, items: Vec<LocalModel>) -> Result<String> {
    items
        .into_iter()
        .find(|m| m.alias.as_deref() == Some(alias))
        .and_then(|m| m.file)
        .ok_or_else(|| {
            "The selected file changed or is incompatible. Refresh the model list.".to_owned()
        })
}
fn definition(file: &str) -> String {
    format!(
        "FROM \"{}\"\nPARAMETER num_ctx 65536\n",
        file.replace('\\', "/")
    )
}

fn create(exe: &Path, addr: &str, alias: &str, file: &str) -> Result<()> {
    let path = env::temp_dir().join(format!("atrium-{}.Modelfile", uuid::Uuid::new_v4()));
    let mut spec =
        fs::File::create_new(&path).map_err(|_| "Cannot create a temporary model definition.")?;
    let run = || -> Result<()> {
        spec.write_all(definition(file).as_bytes())
            .map_err(|_| FAILED)?;
        drop(spec);
        let mut child = local_command(exe, addr)
            .args(["create", alias, "-f"])
            .arg(&path)
            .spawn()
            .map_err(|_| FAILED)?;
        let start = Instant::now();
        loop {
            if let Some(status) = child.try_wait().map_err(|_| FAILED)? {
                return if status.success() {
                    Ok(())
                } else {
                    Err(FAILED.into())
                };
            }
            if start.elapsed() > Duration::from_secs(1800) {
                let _ = child.kill();
                let _ = child.wait();
                return Err(
                    "The import timed out. Refresh the model list before trying again.".into(),
                );
            }
            std::thread::sleep(Duration::from_millis(300));
        }
    };
    let result = run();
    let _ = fs::remove_file(path);
    result
}
fn register(expected: String, alias: String) -> Result<()> {
    let _guard = IMPORT
        .try_lock()
        .map_err(|_| "Another import is in progress.")?;
    let exe = approved(candidate(), &expected)?;
    let file = reviewed(&alias, catalog::files())?;
    let installed = ollama::models().ok_or("Start Ollama before registering a model.")?;
    if installed
        .iter()
        .any(|name| name.eq_ignore_ascii_case(&alias))
    {
        return Err("This tag already exists. Refresh and review it in Ollama.".into());
    }
    create(&exe, ADDRESS, &alias, &file)?;
    if !ollama::models().is_some_and(|models| models.contains(&alias)) {
        return Err("Ollama did not confirm the new tag. Refresh before trying again.".into());
    }
    Ok(())
}
#[tauri::command]
pub async fn register_model(webview: Webview, expected: String, alias: String) -> Result<()> {
    crate::trusted(&webview)?;
    tauri::async_runtime::spawn_blocking(move || register(expected, alias))
        .await
        .map_err(|_| FAILED)?
}

#[test]
fn file_is_selected_by_inventory_identity_only() {
    assert!(reviewed("bogus", Vec::new()).is_err());
    assert_eq!(
        definition(r"D:\Models With Spaces\local.gguf"),
        "FROM \"D:/Models With Spaces/local.gguf\"\nPARAMETER num_ctx 65536\n"
    );
}

#[test]
fn isolated_cli_import_if_requested() {
    if env::var_os("ATRIUM_SERVER_SMOKE").is_none() {
        return;
    }
    let socket = TcpListener::bind("127.0.0.1:0").unwrap();
    let addr = socket.local_addr().unwrap().to_string();
    drop(socket);
    let root = env::temp_dir().join(format!("Atrium fixture {}", uuid::Uuid::new_v4()));
    fs::create_dir(&root).unwrap();
    let gguf = root.join("tiny.gguf");
    // Schema-only fixture with a single scalar tensor. Never invoke inference.
    let mut bytes = b"GGUF".to_vec();
    bytes.extend(3u32.to_le_bytes());
    bytes.extend(1u64.to_le_bytes());
    bytes.extend(2u64.to_le_bytes());
    fn string(out: &mut Vec<u8>, value: &str) {
        out.extend((value.len() as u64).to_le_bytes());
        out.extend(value.as_bytes())
    }
    string(&mut bytes, "general.architecture");
    bytes.extend(8u32.to_le_bytes());
    string(&mut bytes, "llama");
    string(&mut bytes, "llama.context_length");
    bytes.extend(4u32.to_le_bytes());
    bytes.extend(65536u32.to_le_bytes());
    string(&mut bytes, "token_embd.weight");
    bytes.extend(1u32.to_le_bytes());
    bytes.extend(1u64.to_le_bytes());
    bytes.extend(0u32.to_le_bytes());
    bytes.extend(0u64.to_le_bytes());
    bytes.resize(bytes.len().next_multiple_of(32) + 4, 0);
    fs::write(&gguf, bytes).unwrap();
    let path = candidate().unwrap();
    let mut child = command(&path, &addr)
        .env("OLLAMA_MODELS", root.join("store"))
        .spawn()
        .unwrap();
    let start = Instant::now();
    let ok = loop {
        if child.try_wait().unwrap().is_some() || start.elapsed() > Duration::from_secs(12) {
            break false;
        }
        if std::net::TcpStream::connect(&addr).is_ok() {
            break true;
        }
        std::thread::sleep(Duration::from_millis(100));
    };
    let result = ok
        && create(&path, &addr, "atrium-fixture:tiny", gguf.to_str().unwrap()).is_ok()
        && catalog::manifests::scan(&root.join("store")).contains_key("atrium-fixture:tiny")
        && ollama::models_at(&addr).is_some_and(|models| models == ["atrium-fixture:tiny"]);
    let _ = child.kill();
    let _ = child.wait();
    fs::remove_dir_all(root).unwrap();
    assert!(result, "Synthetic GGUF import failed");
}
