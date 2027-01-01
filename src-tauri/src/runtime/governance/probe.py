"""No task input, import of staged code, model, tools or workspace in a live check."""
import sys


def inventory(root):
    # A local bundle is descriptive only. Even an internally consistent manifest
    # cannot authorize itself. Ignore logs, environment and parent registration.
    bundle = root / "profiles" / "worker" / "plugins" / "axiom"
    if not bundle.exists():
        return None
    if bundle.resolve() != bundle:
        raise ValueError("Redirected installation")

    def read(name):
        path = bundle / name
        if not path.is_relative_to(bundle) or path.resolve() != path or not path.is_file():
            raise ValueError("Invalid bundle member")
        if path.stat().st_size > 8_000_000:
            raise ValueError("Oversized bundle member")
        return path.read_bytes()

    manifest = json.loads(read("axiom-bundle.json"))
    digest = manifest.pop("digest")
    data = json.dumps(manifest, ensure_ascii=False, separators=(",", ":")).encode()
    if (fingerprint(data) != digest or manifest["host"] != "hermes" or manifest["fixture"] is not False
            or not re.fullmatch(r"[0-9]{1,6}(?:\.[0-9]{1,6}){2}", manifest["version"])):
        raise ValueError("Unrecognized package")
    files = manifest["files"]
    required = {"__init__.py", "checker.mjs", "core/AXIOMS.md", "plugin.yaml"}
    if (len(files) > 512 or not required <= {item["path"] for item in files}
            or any(fingerprint(read(item["path"])) != item["digest"] for item in files)):
        raise ValueError("Incomplete package")
    return manifest["version"]


def check():
    action, = sys.argv[1:]
    root = Path(os.environ["HERMES_HOME"]).resolve()
    ledger = worker_ledger(root.parent)
    try:
        try:
            installed = inventory(root)
        except (OSError, KeyError, ValueError, TypeError):
            installed = "Unreadable"
        if action == "check":
            # Current upstream Hermes provides only post-provider worker reports.
            # Deliberately supply NO observer, even with a staged/approved bundle.
            for route in ROUTES:
                task = ledger.prepare(route, str(uuid4()), 1, b"", b"")
                ledger.guard(task, lambda: None, None)
        elif action != "status":
            raise ValueError("Unknown request")
        active = ledger.current()[1]
        print(json.dumps(dict(installed=installed, approved=active.version if active else None,
                              loaded=None, receipts=ledger.latest(), routes=ROUTES)))
    finally:
        ledger.db.close()


check()
