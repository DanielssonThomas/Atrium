"""Only read and write the compression ratio in Atrium's bound local Hermes home."""
import json
import os
from pathlib import Path
import sys

project, model, provider, requested, expected = sys.argv[1:]
sys.path.insert(0, project)
from hermes_cli.config import get_config_path, load_config_readonly, save_config
from agent.context_compressor import resolve_model_threshold

path = Path(get_config_path())
home = Path(os.environ["HERMES_HOME"])
if path != home / "config.yaml" or path.resolve() != home.resolve() / "config.yaml":
    raise ValueError("Invalid configuration path")


def read():
    settings = load_config_readonly()["compression"]
    threshold = settings["threshold"]
    if type(threshold) not in (int, float) or not 0 < threshold <= 1:
        raise ValueError("Unrecognized threshold")
    return settings, threshold


settings, threshold = read()
if requested:
    ratio = int(requested) / 100
    if not 0.01 <= ratio <= 0.99 or threshold != float(expected):
        raise ValueError("Compression settings changed")
    save_config({"compression": {"threshold": ratio}}, merge_existing=True,
                preserve_keys={("compression", "threshold")})
    settings, threshold = read()
    if threshold != ratio:
        raise ValueError("Setting was not applied")

print(json.dumps({
    "enabled": settings["enabled"],
    "ratio": threshold,
    "selected": resolve_model_threshold(model, settings.get("model_thresholds"), threshold, provider),
    "cap": settings.get("threshold_tokens"),
}, allow_nan=False))
