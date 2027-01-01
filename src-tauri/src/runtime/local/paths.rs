use super::*;
use std::process::Command;

const UNAVAILABLE: &str = "Install the Hermes Local engine and stage a GGUF in Hermes first.";
pub(in crate::runtime) fn installed(exe: &Path) -> Option<&Path> {
    installation(exe).filter(|root| root.join("models").is_dir())
}
pub(in crate::runtime) fn installation(exe: &Path) -> Option<&Path> {
    let root = exe.parent()?.parent()?;
    (exe.is_file()
        && root.join("hermes-agent/hermes_bootstrap.py").is_file()
        && root.join("tools").is_dir()
        && root.join("installs").is_dir())
    .then_some(root)
}

fn physical(path: &Path) -> Result<PathBuf> {
    path.canonicalize().map_err(|_| FAILED.into())
}
fn directory(parent: &Path, name: &str) -> Result<PathBuf> {
    let dir = parent.join(name);
    fs::create_dir_all(&dir).map_err(|_| FAILED)?;
    if physical(&dir)? != physical(parent)?.join(name) {
        return Err(FAILED.into());
    }
    Ok(dir)
}
// Never replace an existing folder or redirect another installation's state.
fn link(source: &Path, dest: &Path) -> Result<()> {
    if !source.is_dir() {
        return Err(UNAVAILABLE.into());
    }
    if dest.symlink_metadata().is_err() {
        junction::create(source, dest).map_err(|_| FAILED)?
    }
    if physical(source)? != physical(dest)? {
        return Err("A different Hermes folder is already linked. Check local setup.".into());
    }
    Ok(())
}
pub(super) fn connect(root: &Path, home: &Path) -> Result<()> {
    let runtimes = directory(&directory(root, "hermes")?, "runtimes")?;
    link(&home.join("runtimes/llamacpp"), &runtimes.join("llamacpp"))
}

pub(in crate::runtime) fn interpreter(exe: &Path, home: &Path) -> Result<Command> {
    let root = installation(exe).ok_or(UNAVAILABLE)?;
    let tools = root.join("tools");
    let reply = launch::isolated(exe, root)
        .arg("--print-runtime-command")
        .output()
        .map_err(|_| UNAVAILABLE)?;
    let args: Vec<String> = serde_json::from_slice(&reply.stdout).map_err(|_| UNAVAILABLE)?;
    let python = Path::new(args.first().ok_or(UNAVAILABLE)?);
    if !reply.status.success()
        || !python.is_absolute()
        || !python.ends_with("python.exe")
        || !physical(python)?.starts_with(physical(&tools)?)
    {
        return Err(UNAVAILABLE.into());
    }
    // Ask Hermes which dependency generation it has selected. Giving the
    // launcher a separate state directory prevents a full sync per profile.
    let project = root.join("hermes-agent");
    let resolved=launch::isolated(python,root)
      .args(["-I","-c","import sys;from pathlib import Path;p=Path(sys.argv[1]);sys.path.insert(0,str(p));from pm.environments import project_python;print(project_python(p))"])
      .arg(&project).output().map_err(|_|UNAVAILABLE)?;
    let python = Path::new(
        std::str::from_utf8(&resolved.stdout)
            .map_err(|_| UNAVAILABLE)?
            .trim(),
    );
    if !resolved.status.success()
        || !python.is_absolute()
        || !python.ends_with("python.exe")
        || !physical(python)?.starts_with(physical(&root.join("installs"))?)
    {
        return Err(UNAVAILABLE.into());
    }
    let mut cmd = launch::isolated(python, home);
    cmd.env("HERMES_INSTALL_STATE_DIR", home.join("installation"));
    cmd.env("HERMES_RUNTIME_DIR", tools)
        .env("NO_PROXY", "127.0.0.1,localhost")
        .args(["-I", "-c"]);
    Ok(cmd)
}
pub(super) fn owner(base: &Path, exe: &Path) -> Result<Command> {
    let root = installed(exe).ok_or(UNAVAILABLE)?;
    let home = directory(base, HOME)?;
    link(&root.join("models"), &home.join("models"))?;
    let mut cmd = interpreter(exe, &home)?;
    cmd.arg(include_str!("owner.py"))
        .arg(root.join("hermes-agent"))
        .arg(ollama::MIN_CONTEXT.to_string())
        .stdout(std::process::Stdio::null());
    Ok(cmd)
}
