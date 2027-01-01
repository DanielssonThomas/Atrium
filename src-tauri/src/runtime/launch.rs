use super::{protocol::MISMATCH, setup::Binding, Result};
use serde_json::Value;
use std::{
    env, fs,
    os::windows::process::CommandExt,
    path::Path,
    process::{Command, Stdio},
};

pub(super) fn isolated(exe: &Path, home: &Path) -> Command {
    let mut cli = Command::new(exe);
    cli.env_clear()
        .current_dir(home)
        .creation_flags(0x08000000)
        .stdin(Stdio::null())
        .stderr(Stdio::null());
    for key in [
        "SystemRoot",
        "WINDIR",
        "COMSPEC",
        "PATH",
        "PATHEXT",
        "LOCALAPPDATA",
        "APPDATA",
        "TEMP",
        "TMP",
        "USERPROFILE",
        "PROGRAMDATA",
        "SYSTEMDRIVE",
        "USERNAME",
        "USERDOMAIN",
        "PROGRAMFILES",
        "PROGRAMFILES(X86)",
    ] {
        if let Some(value) = env::var_os(key) {
            cli.env(key, value);
        }
    }
    cli.env("HERMES_HOME", home)
        .env("PYTHONUTF8", "1")
        .env("PYTHONNOUSERSITE", "1");
    cli
}
pub(super) fn gateway(b: &Binding, home: &Path) -> Result<Command> {
    b.verify()?;
    let mut cli = if b.provider != super::wire::Provider::Ollama {
        let project = super::local::paths::installation(&b.exe)
            .ok_or(MISMATCH)?
            .join("hermes-agent");
        let mut cli = super::local::paths::interpreter(&b.exe, home)?;
        cli.arg("import sys,runpy;sys.path.insert(0,sys.argv.pop(1));import hermes_bootstrap;runpy.run_module('hermes_cli.main',run_name='__main__',alter_sys=True)").arg(project);
        cli
    } else {
        isolated(&b.exe, home)
    };
    if b.provider != super::wire::Provider::Chatgpt {
        cli.args(["-p", "default"]);
    }
    cli.arg("gateway");
    Ok(cli)
}
fn attach(b: &Binding, home: &Path, start: bool) -> Result<Value> {
    let mut cli = gateway(b, home)?;
    cli.args([
        "attach",
        "--json",
        "--timeout",
        if start { "45" } else { "5" },
    ]);
    if start {
        cli.arg("--start");
    }
    let result = cli
        .output()
        .map_err(|_| "Unable to launch the approved Hermes executable.")?;
    let data: Value = serde_json::from_slice(&result.stdout)
        .map_err(|_| "Hermes returned an unsupported startup response. Check its installation.")?;
    if result.status.success() != (data["state"] == "ready") {
        return Err(MISMATCH.into());
    }
    Ok(data)
}
pub(super) fn home(b: &Binding, root: &Path) -> Result<std::path::PathBuf> {
    if b.provider == super::wire::Provider::Chatgpt {
        return super::subscription::home(root, &b.exe, false);
    }
    let home = root.join("hermes");
    fs::create_dir_all(&home).map_err(|_| "Unable to prepare a private Atrium home.")?;
    let physical = fs::canonicalize(&home).map_err(|_| MISMATCH)?;
    if physical != fs::canonicalize(root).map_err(|_| MISMATCH)?.join("hermes") {
        return Err(MISMATCH.into());
    }
    Ok(home)
}
pub fn discover(b: &Binding, root: &Path) -> Result<(Value, String)> {
    let home = home(b, root)?;
    let mut data = attach(b, &home, false)?;
    if data["state"] == "absent"
        && b.automatic
        && data["start_context"]["windows_service_session"] == false
    {
        data = attach(b, &home, true)?;
    }
    match data["state"].as_str() {
        Some("ready") => Ok((data, home.to_string_lossy().into_owned())),
        Some("absent") => {
            Err("The isolated Hermes gateway is offline. Start it for Atrium and reconnect.".into())
        }
        Some("starting" | "draining") => Err("Hermes is changing state. Reconnecting…".into()),
        _ => Err(MISMATCH.into()),
    }
}
