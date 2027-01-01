"""Refuse auxiliary image analysis, including Hermes auto-fallback for a missing projector."""
import sys

project, model = sys.argv[1:]
sys.path.insert(0, project)
from agent.image_routing import decide_image_input_mode
from hermes_cli.config import load_config
from hermes_cli.local_runtime.capabilities import managed_model_supports_vision

if managed_model_supports_vision(model) is True:
    if decide_image_input_mode("llamacpp", model, load_config()) == "native":
        print("native")
