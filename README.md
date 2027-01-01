# Atrium

Atrium is a voice-first desktop home for a [Hermes](https://hermesagent.com/docs/) assistant. Ask about a project and see its latest build, a screenshot and the decision holding it up. Ask about today and see the schedule while the assistant explains the conflicts.

- Keep one calm canvas. Bring evidence forward when it matters.
- Report what actually happened. An approval, a submitted request and a finished task are different events.
- Start with a neutral assistant. Keep identities replaceable, local operation useful and external services optional.

**Windows development build.** The desktop starts in the neutral Atrium workspace. The optional [Hermes connection](docs/runtime.md#desktop-lifecycle) uses an isolated home and a local Ollama route. Review setup before enabling it. An independent [layout lab](https://github.com/DanielssonThomas/Atrium/issues/2) remains available for manual qualification. Benchmarks are deferred until the owner schedules a quiet run.

## Open the desktop

Build with the Windows prerequisites and command below. Run `atrium.exe` without arguments. Select the assistant name to review or create a local profile. Each profile gets a separate Hermes home, journal and draft. Changing modes within a profile keeps the current conversation and applies the new style to future turns. Presentation packages contain plain text, colors and material settings. Review them before installing. The built-in profile uses pearl white and silver.

Type `/` to see workspace commands. The plus button stages local UTF-8 text files for review. Sending includes the selected contents in the message, subject to a combined 64 KiB limit. `/clear` opens Context and requires confirmation. Starting fresh changes the foreground session without deleting its predecessor.

Memory shows readable Hermes notes, preferences and current history. Opening Memory saves the latest observed entry counts for each UTC day when a source is available. The growth timeline stores no entry text. Clear those counts in Memory. Statistics and Memory both show daily activity from retained receipts, with aggregate CSV export. Missing days and incomplete token counts remain unknown. Statistics also groups settled requests by UTC date, model and outcome. This table includes tokens from fully reported turns and shows coverage. Earlier records keep unknown model and outcome fields. Filter and export this breakdown separately from the daily chart. Clearing the profile’s usage totals removes both breakdowns while retaining the operation journal for recovery.

Select **Voice** for input, playback and recognition settings. Select the lotus or press Alt+V to start and finish a recording, up to 30 seconds. Escape discards it. Local dictation adds an editable draft. Read latest uses a local system voice. The default Balanced setting releases idle recognition after 120 seconds. To enable English CPU recognition, put [the pinned tiny.en weights](https://huggingface.co/ggerganov/whisper.cpp/resolve/5359861c739e955e79d9a303bcbc70fb988958b1/ggml-tiny.en.bin) in `models/ggml-tiny.en.bin` beside the executable. The native engine verifies the file before loading. See the [Whisper license](https://github.com/openai/whisper/blob/main/LICENSE).

The droplet opens Appearance, including 75% center size, a 64 px corner view and five motion previews. Previews use sample signals. Optional playback analysis starts only after opting in and returning to idle. It analyzes the Windows default playback mix locally, including other apps. It stops during microphone use, speech, work, mute, reduced motion or when hidden. It starts off each launch. Wake detection and cloud voice remain unavailable.

Open the top-left status control to inspect local setup. To enable chat, have a compatible Windows Hermes launcher in `HERMES_HOME\bin` or `%USERPROFILE%\.hermes\bin` and a running Ollama with a local text model. Refresh, select the model and review **Connect Hermes**. This saves the launcher fingerprint and model and can start the separate gateway when absent. First contact may install Hermes dependencies. To change a connected model, select **Switch and start fresh** after the current turn and any decisions settle. The new model and foreground conversation are saved together only after Hermes verifies an empty session. Old records, profile memory and unsent drafts remain. Reopening historical sessions and changing a pinned launcher still require separate support.

**Connection**, **Memory** and **Statistics** use the main workspace. Escape returns to the composer when no voice operation needs stopping. Search the model library by name or architecture and filter by source. Atrium reads the local Ollama inventory, on-disk manifests and GGUF metadata from the shared Hermes models folder and older profile locations. It skips companion assets and incomplete shard sets. On-disk entries can appear while a server is offline.

For compatible single-file downloads, **Register in Ollama** creates a local text tag via [Ollama's GGUF import](https://docs.ollama.com/import). Review the executable, file and disk impact before starting. Registration can copy the entire file. It leaves the original in place and does not change the conversation. The current local Hermes route needs a context of at least 64,000 tokens. File metadata cannot establish compatibility with the server or available resources.

Choose a text model with at least 64,000 tokens of context for the supported Hermes version. Atrium checks Ollama’s model metadata, configured window and any active runner before binding or dispatch. A maximum in the model metadata cannot guarantee the window a cold runner will serve. Starting a large model may use substantial memory.

The native broker stores operation identifiers, hashes, outcomes and reported counts in the app’s local data directory. Hermes owns conversation content in a separate home. Connection settings show a countdown for temporary failures. Owner and protocol mismatches require review. An unconfirmed submission blocks another send. Reconnect to check the original session. When Hermes explicitly reports a lost turn with a known admission, review possible effects in Hermes before acknowledging it in Atrium. Acknowledgment can let queued work resume. Atrium never resends that input automatically. Never clear the journal to retry a pending turn.

## Run the layout lab

Use Windows x64, WebView2, Visual Studio C++ build tools with CMake and Windows SDK, LLVM with libclang, stable Rust MSVC with Clippy and rustfmt, Node 22.14 or newer with npm, and PowerShell 7. Set `LIBCLANG_PATH` to the directory containing `libclang.dll` for nonstandard LLVM locations. From the repository root run `npm ci`, then `npm run verify`. The latter runs documentation checks, lint, type checks, unit tests and the release build. Open `src-tauri/target/release/atrium.exe --lab` or the equivalent release folder under `CARGO_TARGET_DIR`.

Start with the empty shell. Choose **Show views**, put different markers in each browser and scroll. **Anchored** is the default. Grow either view, interrupt with F6 and check F7, hide, restore and full view. For the overlap comparison, select **Overlap**, swap the front browser and move the local card with the footer slider. Record [manual results and limitations](docs/delivery.md#early-windows-check) before milestone sign-off.

[Planning index](docs/INDEX.md) · [Decisions and releases](docs/plan.md) · [Milestones](https://github.com/DanielssonThomas/Atrium/milestones) · [Issues](https://github.com/DanielssonThomas/Atrium/issues)
