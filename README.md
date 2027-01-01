# Atrium

Atrium is a voice-first desktop home for a [Hermes](https://hermesagent.com/docs/) assistant. Ask about a project and see its latest build, a screenshot and the decision holding it up. Ask about today and see the schedule while the assistant explains the conflicts.

- Keep one calm canvas. Bring evidence forward when it matters.
- Report what actually happened. An approval, a submitted request and a finished task are different events.
- Start with a neutral assistant. Keep identities replaceable, local operation useful and external services optional.

**Windows development build.** The desktop starts in the neutral Atrium workspace. The optional [Hermes connection](docs/runtime.md#desktop-lifecycle) uses an isolated home and a local Ollama route. Review setup before enabling it. An independent [layout lab](https://github.com/DanielssonThomas/Atrium/issues/2) remains available for manual qualification. Benchmarks are deferred until the owner schedules a quiet run.

## Open the desktop

Build with the Windows prerequisites and command below. Run `atrium.exe` without arguments. The droplet opens Appearance, including 75% center size, a 64 px corner view and five motion previews. Talking and bass previews use sample signals. The workspace does not capture your microphone or desktop audio.

Open the top-left status control to inspect local setup. To enable chat, have a compatible Windows Hermes launcher in `HERMES_HOME\bin` or `%USERPROFILE%\.hermes\bin` and a running Ollama with a local text model. Refresh, select the model and review **Connect Hermes**. This saves the launcher fingerprint and model and can start the separate gateway when absent. First contact may install Hermes dependencies. The current build pins this choice and has no in-app migration flow yet.

Choose a text model with at least 64,000 tokens of context for the supported Hermes version. Atrium checks Ollama’s model metadata, configured window and any active runner before binding or dispatch. A maximum in the model metadata cannot guarantee the window a cold runner will serve. Starting a large model may use substantial memory.

The native broker stores operation identifiers, hashes, outcomes and reported counts in the app’s local data directory. Hermes owns conversation content in a separate home. Connection settings show a countdown for temporary failures. Owner and protocol mismatches require review. An unconfirmed submission blocks another send. Reconnect to check the original session. When Hermes explicitly reports a lost turn with a known admission, review possible effects in Hermes before acknowledging it in Atrium. Acknowledgment can let queued work resume. Atrium never resends that input automatically. Never clear the journal to retry a pending turn.

## Run the layout lab

Use Windows x64, WebView2, Visual Studio C++ build tools and Windows SDK, stable Rust MSVC with Clippy and rustfmt, Node 22.14 or newer with npm, and PowerShell 7. From the repository root run `npm ci`, then `npm run verify`. The latter runs documentation checks, lint, type checks, unit tests and the release build. Open `src-tauri/target/release/atrium.exe --lab` or the equivalent release folder under `CARGO_TARGET_DIR`.

Start with the empty shell. Choose **Show views**, put different markers in each browser and scroll. **Anchored** is the default. Grow either view, interrupt with F6 and check F7, hide, restore and full view. For the overlap comparison, select **Overlap**, swap the front browser and move the local card with the footer slider. Record [manual results and limitations](docs/delivery.md#early-windows-check) before milestone sign-off.

[Planning index](docs/INDEX.md) · [Decisions and releases](docs/plan.md) · [Milestones](https://github.com/DanielssonThomas/Atrium/milestones) · [Issues](https://github.com/DanielssonThomas/Atrium/issues)
