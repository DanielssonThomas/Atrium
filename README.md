# Atrium

Atrium is a voice-first desktop home for a [Hermes](https://hermesagent.com/docs/) assistant. Ask about a project and see its latest build, a screenshot and the decision holding it up. Ask about today and see the schedule while the assistant explains the conflicts.

- Keep one calm canvas. Bring evidence forward when it matters.
- Report what actually happened. An approval, a submitted request and a finished task are different events.
- Start with a neutral assistant. Keep identities replaceable, local operation useful and external services optional.

**Windows development build.** The desktop starts in the neutral Atrium workspace. The optional [Hermes connection](docs/runtime.md#desktop-lifecycle) uses an isolated home with Hermes Local by default and optional Ollama or ChatGPT subscription support. Review setup before enabling it. An independent [layout lab](https://github.com/DanielssonThomas/Atrium/issues/2) remains available for manual qualification. Benchmarks are deferred until the owner schedules a quiet run.

## Open the desktop

Build with the Windows prerequisites and command below. Run `atrium.exe` without arguments. Open **Settings → Profiles** to review or create a local profile. Each profile gets a separate Hermes home, journal and draft. Changing modes within a profile keeps the current conversation and applies the new style to future turns. Presentation packages contain plain text, colors and material settings. Review them before installing. The built-in profile uses pearl white and silver.

When connected and idle, type `/` to load text skills from the active assistant’s Hermes profile. Use ↑ and ↓ to browse, Tab to complete, then add your instructions and send. Atrium shortcuts take precedence. One skill per request is supported. Remove staged attachments first. Atrium checks the skill again with Hermes, keeps the slash command in History and submits the expanded instructions through the normal conversation. Skill prompts can reach the selected model, including ChatGPT. This does not grant tool permissions or activate coding workers.

Type `/` to see workspace commands. The plus button stages local UTF-8 text files for review. Sending includes the selected contents in the message, subject to a combined 64 KiB limit. `/clear` opens Context and requires confirmation. Starting fresh changes the foreground session without deleting its predecessor.

Memory shows readable Hermes notes, preferences and current history. Opening Memory saves the latest observed entry counts for each UTC day when a source is available. Local and subscription memory counts stay separate. Earlier counts without a known store appear in a separate list. The growth timeline stores no entry text. Clear those counts in Memory. Statistics and Memory both show daily activity from retained receipts, with aggregate CSV export. Missing days and incomplete token counts remain unknown. Statistics also groups settled requests by UTC date, model and outcome. This table includes tokens from fully reported turns and shows coverage. Earlier records keep unknown model and outcome fields. Filter and export this breakdown separately from the daily chart. Clearing the profile’s usage totals removes both breakdowns while retaining the operation journal for recovery.

Open **Settings → Voice & wake** for input, playback and recognition settings. Select the lotus or press Alt+V to start and finish a recording, up to 30 seconds. Escape discards it. Local dictation adds an editable draft. Read latest uses a local system voice. The default Balanced setting releases idle recognition after 120 seconds. To enable English CPU recognition, put [the pinned tiny.en weights](https://huggingface.co/ggerganov/whisper.cpp/resolve/5359861c739e955e79d9a303bcbc70fb988958b1/ggml-tiny.en.bin) in `models/ggml-tiny.en.bin` beside the executable. The native engine verifies the file before loading. See the [Whisper license](https://github.com/openai/whisper/blob/main/LICENSE).

**Settings → Appearance** includes 75% center size, a 64 px corner view and five motion previews. Previews use sample signals. Optional playback analysis starts only after opting in and returning to idle. It analyzes the Windows default playback mix locally, including other apps. It stops during microphone use, speech, work, mute, reduced motion or when hidden. It starts off each launch. Local wake detection is optional. Cloud voice remains unavailable.

In **Settings → Voice & wake → Test name detection**, choose a specific microphone and turn regular wake off. Select **Guided** or **Manual**, then **Start detector test**. Test hits only increment counters. For each attempt, start, speak once, pause for detection, then finish. The guided sequence covers 60 intended wakes and 100 negatives. **Export attempts** saves only completed rows, without audio, assistant name or microphone ID. Label the file privately with the name and device. Export before changing settings or leaving the tab. Stop testing before returning to regular wake. Repeat each name separately before and after calibration. A passing count alone does not establish accuracy in everyday use.

Under **Voice & wake**, adjust local speech speed, pitch and volume for the current assistant. **Test voice** uses the next playback settings. **Reset playback** leaves the chosen microphone and voice alone.

In **Statistics**, filter by configured provider, model, date and outcome. The filtered CSV uses those same rows. The configured provider identifies the saved route. It cannot confirm downstream fallback. Older receipts without provider metadata appear as unknown.

Open **Settings** with the gear or **/settings**. The six tabs cover models and services, voice and wake detection, appearance, profiles, context and data. Connection stays at the upper left. The compact lotus appears to its right on full pages and in History. The assistant name shows the current profile and mode. Use **Voice & wake** to mute at any time. A quick mute control appears near Connection during voice activity and while muted.

Open **Models & services**. Select a row on the left to inspect it. Use **Connect** on the right to start a local service if needed and open the conversation. Browsing leaves the active model alone. **Selected** marks the row under review. **Connected** identifies the current route. **Running** means a turn is in progress. **Loaded** is a snapshot of local models in memory. Refresh to check again.

**Hermes Local** is the default. Choose a compatible GGUF from the shared Hermes models directory. Connect checks launch presets in place. Sending a prompt can load weights and use the GPU. Older downloads outside the shared directory may need to be staged in Hermes first.

**ChatGPT** uses your existing Hermes subscription sign-in. Opening this page checks the account catalog online through Hermes. Choose **View ChatGPT** to filter the list. If prompted, use **Sign in with ChatGPT**, finish in the browser and return to Atrium. Only models returned for the account appear. Network failures and expired access can prevent verification. Local models stay available.

Connecting to ChatGPT creates an isolated, named Hermes profile for this assistant. Hermes manages authentication. The local and subscription routes keep separate conversations and memory. Messages, included file text and assistant guidance sent with ChatGPT selected go to the online service and use your plan allowance. This is separate from GPT-Live voice. Review drafts and attachments when changing destinations.

Atrium discovers the Windows Hermes launcher in `HERMES_HOME\bin` or `%USERPROFILE%\.hermes\bin`. The direct route expects the managed Windows checkout with its installed engine, tools and selected Python environment. Each assistant uses its own gateway home. Atrium shares the engine’s local state across these homes using Windows junctions. The launcher fingerprint and model are saved on connection.

After connecting, select the active row and review **Reasoning effort** on the right. When Hermes lists supported levels, choose a level and click **Apply**. Atrium checks that the conversation is idle and asks Hermes to confirm the effective value. It stays with the current conversation across reconnects. A fresh conversation uses its own defaults. This does not change microphone, speech or voice preferences.

Services started from this build stay available when you close Atrium. Return to **Models & services** to stop one and release its port. Finish active or unresolved turns in every profile first. Ollama also needs to have unloaded its models. If Atrium cannot verify ownership, use the service’s own controls. An existing Ollama connection keeps its saved route.

To change a connected model, select a new row, click **Connect** and confirm **Switch and start fresh** after the current turn and any decisions settle. The new model and foreground conversation are saved together only after Hermes verifies an empty session. Old records, profile memory and unsent drafts remain. Changing a pinned launcher still requires separate support.

Open **History → Conversations** to reopen an earlier chat from this assistant. Choose by date, model, route and message count, then confirm **Reopen**. Atrium checks that both chats are idle and verifies the saved session with Hermes before switching. Your draft stays unsent. Only conversations you leave from this version onward have a saved route. Older chats remain in Hermes.

**New chat** starts with an empty history. The context ring beside the composer opens the latest Hermes window reading and the last turn’s input and output counts. A cold agent can report no reading. The Memory page shows which store supplies each layer. Select a layer to inspect its entries.

**Connection**, **Memory** and **Statistics** use the main workspace. Escape returns to the composer when no voice operation needs stopping. Search the model library by name or architecture and filter by source. Atrium reads the local Ollama inventory, on-disk manifests and GGUF metadata from the shared Hermes models folder and older profile locations. It skips companion assets and incomplete shard sets. On-disk entries can appear while a server is offline.

For compatible single-file downloads, **Register in Ollama** creates a local text tag via [Ollama's GGUF import](https://docs.ollama.com/import). Review the executable, file and disk impact before starting. Registration can copy the entire file. It leaves the original in place and does not change the conversation. The current local Hermes route needs a context of at least 64,000 tokens. File metadata cannot establish compatibility with the server or available resources.

Choose a text model with at least 64,000 tokens of context for the supported Hermes version. For Ollama connections, Atrium checks Ollama’s model metadata, configured window and any active runner before binding or dispatch. A maximum in the model metadata cannot guarantee the window a cold runner will serve. Starting a large model may use substantial memory.

The native broker stores operation identifiers, hashes, outcomes and reported counts in the app’s local data directory. Hermes owns conversation content in a separate home. Connection settings show a countdown for temporary failures. Owner and protocol mismatches require review. An unconfirmed submission blocks another send. Reconnect to check the original session. When Hermes explicitly reports a lost turn with a known admission, review possible effects in Hermes before acknowledging it in Atrium. Acknowledgment can let queued work resume. Atrium never resends that input automatically. Never clear the journal to retry a pending turn.

## Run the layout lab

Use Windows x64, WebView2, Visual Studio C++ build tools with CMake and Windows SDK, LLVM with libclang, stable Rust MSVC with Clippy and rustfmt, Node 22.14 or newer with npm, and PowerShell 7. Set `LIBCLANG_PATH` to the directory containing `libclang.dll` for nonstandard LLVM locations. From the repository root run `npm ci`, then `npm run verify`. The latter runs documentation checks, lint, type checks, unit tests and the release build. Open `src-tauri/target/release/atrium.exe --lab` or the equivalent release folder under `CARGO_TARGET_DIR`.

Start with the empty shell. Choose **Show views**, put different markers in each browser and scroll. **Anchored** is the default. Grow either view, interrupt with F6 and check F7, hide, restore and full view. For the overlap comparison, select **Overlap**, swap the front browser and move the local card with the footer slider. Record [manual results and limitations](docs/delivery.md#early-windows-check) before milestone sign-off.

[Planning index](docs/INDEX.md) · [Decisions and releases](docs/plan.md) · [Milestones](https://github.com/DanielssonThomas/Atrium/milestones) · [Issues](https://github.com/DanielssonThomas/Atrium/issues)
