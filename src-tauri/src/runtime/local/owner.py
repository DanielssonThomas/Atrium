"""Atrium's window-independent owner of a private Hermes Local router."""
import json
import msvcrt
import os
from pathlib import Path
import sys
import time
import uuid

sys.path.insert(0, sys.argv[1])
import logging
logging.basicConfig(level=logging.WARNING)
import hermes_bootstrap
from hermes_cli.local_runtime import bootstrap
from hermes_cli.local_runtime.binaries import runtimes_root
from hermes_cli.local_runtime.presets import read_preset_decisions


def report_residency(home, identity, router):
    prefix = "residency-" + identity + "-"
    for request in home.glob(prefix + "*.request"):
        nonce = request.name[len(prefix):-len(".request")]
        try:
            if str(uuid.UUID(nonce)) != nonce:
                continue
            response = home / (prefix + nonce + ".json")
            if response.exists():
                continue
            inventory = router.models(timeout_s=5)
            state = dict(id=identity, nonce=nonce,
                         models=[name for name, status in inventory.items() if status == "loaded"])
            if not request.exists():
                continue
            temp = home / (prefix + nonce + ".tmp")
            temp.write_text(json.dumps(state), encoding="utf-8")
            if request.exists():
                temp.replace(response)
                if not request.exists():
                    response.unlink(missing_ok=True)
            else:
                temp.unlink(missing_ok=True)
        except Exception:
            # A metadata query must not take down the owner or expose router credentials.
            continue


def serve(home, minimum):
    if runtimes_root() != home / "runtimes" / "llamacpp" or bootstrap.models_dir() != home / "models":
        raise RuntimeError("Unexpected Hermes home")
    ready = home / "ready.json"
    ready.unlink(missing_ok=True)
    identity = str(uuid.uuid4())
    stop = home / ("stop-" + identity)
    config = {"local_runtime": {"enabled": True, "models_max": 1}}
    router = bootstrap.ensure_local_runtime(config)
    if router is None:
        raise RuntimeError("Hermes could not start its local engine")
    try:
        # Never request a model load. Use the actual launch windows, which can
        # be smaller than the training context in a GGUF header.
        inventory = router.models(timeout_s=5)
        decisions = read_preset_decisions()
        models = [name for name, policy in decisions.items()
                  if name in inventory and not policy.refusal and policy.window >= minimum]
        state = dict(id=identity, port=router.port, models=models,
                     unloaded=all(status == "unloaded" for status in inventory.values()))
        temp = home / "ready.tmp"
        temp.write_text(json.dumps(state), encoding="utf-8")
        temp.replace(ready)
        while not stop.exists():
            report_residency(home, identity, router)
            time.sleep(1)
    finally:
        bootstrap.shutdown_local_runtime()
        ready.unlink(missing_ok=True)
        stop.unlink(missing_ok=True)


with (Path(os.environ["HERMES_HOME"]) / "owner.lock").open("a+b") as lease:
    lease.seek(0)
    msvcrt.locking(lease.fileno(), msvcrt.LK_NBLCK, 1)
    serve(Path(lease.name).parent, int(sys.argv[2]))
