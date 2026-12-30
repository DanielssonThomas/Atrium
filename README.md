# Atrium

Atrium is a voice-first desktop home for a [Hermes](https://hermesagent.com/docs/) assistant. Ask about a project and see its latest build, a screenshot and the decision holding it up. Ask about today and see the schedule while the assistant explains the conflicts.

- Keep one calm canvas. Bring evidence forward when it matters.
- Report what actually happened. An approval, a submitted request and a finished task are different events.
- Start with a neutral assistant. Keep identities replaceable, local operation useful and external services optional.

**Planning only.** Windows comes first. Atrium will use [Rust and Tauri 2](docs/delivery.md#stack-choice) with [Svelte 5 and atomic design](docs/frontend.md). It will set up and reconnect to an [independent Hermes runtime](docs/runtime.md#desktop-lifecycle) so work can continue when the desktop closes. There is no application to install yet.

[Planning index](docs/INDEX.md) · [Decisions and releases](docs/plan.md) · [Milestones](https://github.com/DanielssonThomas/Atrium/milestones) · [Issues](https://github.com/DanielssonThomas/Atrium/issues)
