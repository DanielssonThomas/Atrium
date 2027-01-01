"""Use explicit Hermes capability data. Never assume a generic endpoint's effort options."""
import json
import sys

project, provider, name = sys.argv[1:]
sys.path.insert(0, project)
from agent.reasoning_effort import codex_supported_efforts
from hermes_cli.local_runtime.capabilities import managed_reasoning_efforts

if provider == "openai-codex":
    levels = codex_supported_efforts(name)
else:
    known = managed_reasoning_efforts(provider, "", name)
    levels = ("none", *known) if known else ()
print(json.dumps(levels))
