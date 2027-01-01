# Setup, profiles and sessions

## Guided first run
*Automate discovery, approved provisioning and attachment without requiring a terminal.*

1. Automatically discover supported [native Windows](https://hermesagent.com/docs/user-guide/windows-native) and [WSL](https://hermesagent.com/docs/user-guide/windows-wsl-quickstart) installations separately. Check trusted origin, version, runtime identity, profiles and gateway health. Reuse a compatible installation. Never auto-start an arbitrary PATH match. If several bindings are plausible, explain the choice once and save the selected identity.
2. Offer the neutral Atrium profile or an explicitly selected existing profile with its effective sharing boundaries. For any required changes, present one setup plan with downloads, storage and required permissions. After consent, Atrium installs missing prerequisites through supported installers, verifies the result, provisions only what is missing and [connects automatically](runtime.md#desktop-lifecycle). Show progress and the failing step. Checkpoint each verified step and recheck actual state after interruption before continuing. Never duplicate a profile, overwrite an existing setup or enable start at login as a side effect. Keep any required OS prompts and provider sign-in in their supported flows.
3. Select a compatible local text route if confirmed. Otherwise automate a consented model download with source, size, license, checksum, memory headroom, progress, cancellation and disk-space recovery, or offer provider sign-in. No paid dependency. Keep help and Settings available without a model.
4. Verify an actual reply when the user sends the first message. Offer a local microphone test and optional speech packs. Manage verified downloads, placement, compatibility checks and interrupted transfers through the same setup flow. Start local voice with [Balanced](voice.md#resource-preferences). Show the timeout in Voice settings. Allow text-only use with denied audio. Hide absent optional products. Put advanced paths, logs and endpoint details behind diagnostics with redacted export.
5. On later launches, resume the saved binding automatically. Retry transient failures in the background. For a persistent blocker show the failed step, last reliable state and one specific remedy. Keep drafts and known operations. Never wipe a profile to recover. Defer disruptive repairs or updates while work is active or uncertain. Checkpoint schema and profile pointers, validate the new version and restore the old binding on failure.

## Identity packages
*Keep presentation, personality and profile authority independently replaceable.*

Atrium is the neutral built-in default. It is professional, concise and explicit about uncertainty. It presents evidence, asks before consequential actions and remembers durable preferences only under the chosen memory policy. It works without a custom package or named modes. Hide the mode selector when a profile defines none.

Use one versioned package contract for built-in and custom assistants. Include schema and package versions, immutable profile ID, display name, reviewed persona reference, emblem digest, [appearance](#profile-appearance), locale, voice references, preferences and a logical Hermes profile reference. Each optional mode has a stable ID within its profile, a name and scoped overrides for style, appearance, voice, model and effort. Resolve machine bindings locally. Keep credentials, absolute paths, executable hooks, memory and conversation history out of portable packages.

Validate compatibility and show identity, permissions and diff in Settings. Preview before applying. Store user overrides outside packages. Resolve explicit next-turn choice over mode over profile over safe default. Keep each private package out of the public distribution. Never delete or overwrite prior profiles.

[Hermes provisioning](https://github.com/NousResearch/hermes-agent/blob/a428f5344f777ccafe389c79d5b09384abef1437/hermes_cli/profile_provision.py#L1-L16) can mirror keys and fall back to root logins even when copying is disabled. A [profile](https://hermesagent.com/docs/user-guide/profiles) alone cannot promise isolation. Prefer separate roots and constrained environments, including CLI credential paths, board, caches, browser data and OS credential namespaces. Require an OS isolation boundary for mutually untrusted workloads. Block unintended inheritance and verify with distinct canaries in both directions. Explain shared legacy bindings before offering reuse.

## Selective migration
*Review exactly what will move before creating a private candidate, then verify it before activation.*

1. **Inspect locally.** Open only the selected legacy profile and notebook read-only. Keep sources unchanged throughout. Do not execute old instructions, upload records or copy a vault. Exclude credentials, executable hooks, machine paths, obsolete tools, host-specific instructions, permissions and live task state.
2. **Preview before import.** Show each proposed item as retained, rewritten, excluded or unresolved, with source, destination and reason. Show exact before and after text for rewrites. Redact secrets and omit protected content. Let the owner select persona, modes, preferences, relevant facts, sourced relationships, notebook conventions and compatible assets. Leave conflicts unresolved until reviewed. No candidate writes before explicit approval of the preview.
3. **Stage privately.** Recheck source revisions, selections and destination against the approved preview. If anything relevant changed, refresh it for review. Create a separate, inactive profile with isolated storage. Import only approved items into their [owning layers](memory.md#truth-and-lifetime). Preserve provenance and scope. Keep personal records outside the portable package. Retry interrupted steps without duplicate records.
4. **Verify and activate.** Compare the staged records with the approved selection. Check persona, recall, relationship accuracy, exclusions, [mode continuity](#switching-modes-and-profiles) and isolation from other assistants. Show mismatches and unsupported items. Block activation on failed checks. Require the owner's separate review and explicit selection of the verified candidate.
5. **Recover.** Cancellation or failure leaves the active binding and sources unchanged. Keep partial candidates inactive. After activation, offer return to the previous binding without deleting either profile, transferring pending approvals or restarting work. Qualify the entire flow first with synthetic sources, including changes after preview and interruption during import.

### Local notebook export

In **Settings → Profiles → Migrate notebook**, select a single sanitized JSON export (64 KiB maximum). Its `identity` is a schema 1 presentation package. Its `notebook` is an array of up to 256 objects containing only `kind` and `text`. Use a short, single-line statement per item (up to 240 characters). A `preference` goes to the private local Hermes USER.md. A `fact`, sourced `relationship` or `convention` goes to MEMORY.md. Supply direction and evidence in the text of each relationship. The importer does no inference. Never supply secrets or a raw vault. Protective filtering cannot recognize arbitrary sensitive prose.

After approving the selection, reselect the export. WebView2 may retain an older snapshot of an open file. Atrium compares fresh contents and verifies the entire inactive directory against the approved records, including a revision receipt with source row numbers. If interrupted, repeat the same review from the same owner to resume. Activation requires owner comparison of the presentation, facts and relationships, another source selection and another read-back. The comparison measures stored text and exclusions. Qualify actual conversational recall separately. Personal records remain outside the exported package. Local preference sharing stays off until explicitly enabled.

A mode can pin the connected model with `"route": {"model":"example"}`. Selecting it requires that exact model in Connection. A pin cannot silently change provider, effort, consent or billing. Unsupported overrides fail validation. Use **Emblem size** under Profiles to open the shared Appearance controls for this assistant.

## Switching modes and profiles
*Change how one assistant responds while preserving its conversation, memory and work.*

**Change mode.** Keep the same Hermes binding, session, [memory scope](memory.md#truth-and-lifetime), transcript, draft, attachments and open surfaces. A mode ID selects preferences only. It cannot grant permissions, create a new assistant, renew a session, reset budgets or change approval ownership.

Apply a validated appearance immediately. Capture the effective mode and [route](#routes-and-connections) when a turn is accepted. Finish its speech and work under that selection. Apply new personality guidance, voice and reasoning choices at the next safe turn boundary. Show pending changes. Rapid switches leave only the latest valid choice pending. If an override cannot apply safely, preserve the last working settings and explain why. Never open paid audio or resend a prompt to apply a mode.

Keep following the original run and approval IDs across changes. A delayed result belongs to the original turn even if the current mode has changed. Use the existing [recovery process](runtime.md#desktop-lifecycle) after a disconnect. A mode change alone never cancels, restarts or duplicates work.

**Change assistant.** Save the outgoing draft privately, stop its audio, clear visible data and revoke access to its surfaces, handles and event feed before showing the selected profile. Leave accepted work with its original owner. Keep its approvals private and pending until resolved or expired. When returning, restore only that assistant's state and reconcile against its original receipts.

**Manual qualification.** In a disposable two-mode profile, save a preference and introduce a fact that exists only in the conversation. Start a tracked task, leave a separate decision pending and switch in both directions while a response streams. Ask about both facts, verify unchanged profile, session, run and approval IDs and observe one result. Repeat with rapid changes, reconnection and an unsupported override. Switch to a different profile, check for leakage, then return and confirm the same history and actual task outcome.

## Profile appearance
*Customize colors and finishes for one assistant or mode without changing its artwork or other profiles.*

The built-in Atrium profile supplies pearl white and silver through the same appearance contract available to imported profiles. Named modes and their signature looks belong exclusively to their defining package. Core has no identity-specific branches or global mode presets.

| Proposed field | Role |
|---|---|
| `appearance.colors` | Semantic colors for canvas, card surface, text, accent, focus outline, emblem body, edge light and working ring. The same resolved palette feeds Svelte tokens and the emblem renderer. |
| `appearance.materials` | Map exposed [emblem slots](canvas.md#emblem-packages) to supported finishes and parameters such as tint, roughness, metallic response, opacity and glow. The renderer declares supported ranges and fallbacks. |
| `modes[].appearance` | Optional partial overrides. A mode can change just the highlights or finish and inherit the remaining profile values. |

Resolve each field from safe defaults, then the package profile, saved profile edits, the selected package mode and saved edits for that mode, in that order. Later values win. A mode-free profile skips the last two layers. Keep local edits keyed by profile, mode where applicable and compatible material slot. Recompute from scratch when switching. Never inherit values from the previous assistant.

In **Settings → Profiles → Appearance**, choose the whole profile or one mode. Preview [all five states](canvas.md#lotus-and-activity) alongside a sample card and decision. Apply the validated result together, cancel without changing the live view or reset only the selected scope. Keep original packages immutable. A visual edit alone must preserve the session, active work and layout.

Show unsupported finishes with a preview of the safe replacement. Require confirmation before substituting. Reject malformed or out-of-range values and preserve the last valid look on failure. Keep keyboard focus, text, microphone, approval and error states legible with non-color cues. Accessibility preferences take precedence over styling. Never accept executable styles or shaders.

## Emblem size
*Preview independent center and corner sizes against the current window.*

In **Settings → Profiles → Appearance → Emblem size**, start the center at **75%** of the reference scene fitted to the available canvas and the corner at **64 logical px** for the assembled lotus. Fit the scattered pose and [optional audio visualizer](canvas.md#audio-visualizer) within their available space. Provide keyboard-operable sliders, visible values, a full-canvas preview and a reset to these starting values. Keep automatic fitting available. Save choices with the selected profile on this device. A personality change preserves the size. Check the starting sizes and automatic fit on the real desktop at several window sizes and DPI settings.

The scene controller fits the complete motion envelope inside the available space, including scattered petals, ring, status and captions. Scale the emblem as a unit. Keep text, controls and hit targets independent. Preserve the preferred value if a smaller window temporarily limits it, show the effective size and restore it when space returns. Never cover Stop, a pending decision or a pinned surface. Resizing cannot restart the current animation, microphone or task.

## Routes and connections
*Discover capabilities without treating configuration as authorization.*

Use [Hermes providers](https://hermesagent.com/docs/integrations/providers) and `model.options` first, then authorized runtime catalogs such as Ollama `/api/tags` and compatible `/v1/models` on a selected endpoint. Do not scan the network. Track provider, endpoint identity, auth kind, model ID, source, timestamp, reachability, entitlement, modality, context, effort options, local fit and last successful route. A downloaded model can be offline or too large. A listed cloud model can be forbidden. Show applicable choices with unknowns marked and a separate Connect path. Keep unavailable selections visible for repair.

Distinguish supported Hermes [Codex sign-in](https://developers.openai.com/codex/auth), direct API accounts and native [Claude Code boundaries](https://code.claude.com/docs/en/legal-and-compliance). Permit only provider-sanctioned paths for this client. Never import subscription cookies or bearer tokens. When uncertain disable the route and offer a documented direct API path. Do not infer access from CLI installation. For local-only mode require enforceable local routing across conversation, workers, tools, voice, compression, embeddings and maintenance. Disable remote and paid fallback, verify effective settings and block any unconfirmed route before sending data.

In advanced profile settings, save **Voice** and **Reasoning** independently. Voice selects local recognition and synthesis engines or a supported GPT-Live model, plus its compatible voice and language. Remember each voice path's last valid choices. Reasoning selects the Hermes provider, model and supported effort, including compatible local models. Resolve profile, mode and explicit overrides separately for each field. Show both effective selections and where audio and text go. Local speech alone does not ensure local reasoning. A saved preference cannot authorize cloud capture.

Pin work to its accepted reasoning route. Queue reasoning changes at a safe turn boundary, use supported `session.mutate` with revision, generation and request ID, read `session.info` back and compare the actual response route. Revert rejected preferences and surface mismatches. Changing reasoning preserves the voice choice. [Changing voice](voice.md#switching-voice) never mutates the Hermes route. On exhaustion preserve unsent input and offer an explicit local choice with capability and context changes. Do not replay ambiguous work.

Settings unifies [hosted connectors](https://hermesagent.com/docs/user-guide/features/tool-gateway), MCP servers, skills and provider configuration while labeling their different authority. Under the selected profile, negotiate `connectors.catalog`, `list` and `accounts` only where passive. Display observed account label, scopes/tools, expiry, stale time, errors and unknowns. [Tool enumeration](https://github.com/NousResearch/hermes-agent/blob/a428f5344f777ccafe389c79d5b09384abef1437/tui_gateway/methods_connectors_account.py#L17-L63) may provision guest identity. Do not do it on discovery.

For an advertised Drive read-only proof, reuse authorized access after scope review or launch the native connect flow, system browser consent and supported OAuth/PKCE. Offer manual instructions if automation is unavailable. Verify callback state, refresh after connection, revocation, capability changes and profile switch. Keep credentials with the supported owner or OS vault. Distinguish local detach from remote revocation. Test two synthetic accounts, denial and expired scopes before a separately approved live read.

### Read-only connector review

Under **Settings → Connectors**, choose **Inspect this profile** after connecting a Hermes runtime. Inspection checks the installed Google Workspace skill and its private profile grant locally. A model subscription, a configured skill and an authorized connector have separate permissions. **Check hosted accounts** asks the Nous portal for account labels and status with a live, existing profile sign-in. It skips global credential fallback, guest identities, tool enumeration and automatic token refresh. Hosted rows lack verified scopes and cannot authorize a content read.

To connect or renew, use the Google Workspace setup flow in this assistant’s isolated Hermes home. Select a single read-only scope for Gmail, Drive, Drive metadata or Calendar. For Calendar, use the separate [Activity review](plan.md#activity-review) to confirm the account and approve a dated read. Cancel if the provider offers only broader access. Atrium has no browser callback or credential import. It reuses an existing unexpired grant. For Gmail or Drive, choose **Connect** to verify the address with Google, then **Approve read** to retrieve [Gmail profile totals](https://developers.google.com/workspace/gmail/api/reference/rest/v1/users/getProfile) or [the latest Drive file name and modification time](https://developers.google.com/workspace/drive/api/reference/rest/v3/files/list). The source card stays in the current review. No message bodies or file contents are requested.

**Disconnect locally** clears the review. Revoke remotely through the provider, then inspect again. Grant replacement, expiry or a rejected read requires another review. The tab clears results on exit and after one minute. No scheduled refresh runs.

With installed Hermes, set `ATRIUM_CONNECTOR_SMOKE=1` for the [Windows verification run](delivery.md#delivery-practice). The test exercises two isolated homes with fictional grants, the installed portal client and simulated HTTP responses. Live authorization and remote revocation require a separately approved account.

## Composer and continuity
*Preserve native commands, attachments and deliberate context boundaries.*

Discover [slash commands](https://hermesagent.com/docs/reference/slash-commands) using `commands.catalog` and `complete.slash`. Invalidate on skills or route changes. Slash opens filtered choices with arrow keys, Tab completion, Escape and explicit send. Preserve aliases, quoting, multiline arguments and native dispatch via `command.dispatch` or `slash.exec` by capability. A returned skill/send directive produces exactly one submission with clean display text. Block unsupported commands visibly. Explain any app-level override before execution.

DraftV1 holds profile, route revision, text or command, and ordered attachment IDs with source, validated MIME, byte size, digest and scoped staging handle. File picker, paste and drop share preview, remove and cleanup. Validate count, type, decoded size, path access and actual model/skill support before any part is sent. A pasted image can use `image.attach_bytes` and prompt media. A document via `file.attach` yields a reference, which does not guarantee native document vision. Reject unsupported combinations intact. Prove one image reaches the chosen emblem skill once even after a lost reply.

The Windows preview supports text skills on local Hermes and local Ollama routes. Skills can include local instructions and paths, so cloud skill submission is blocked. The preview also accepts a single static PNG with a verified Hermes skill. Pick, drop or paste the image in the intended conversation and review it before sending. Use a Hermes Local model with a working vision projector. Atrium requires both positive model capability and native routing so a missing projector cannot silently send the image to an auxiliary service. The 2 MiB file limit, 4096-pixel limit per side and 4,194,304-pixel total bound transfer and decoding costs. Mixed files, other routes and stale conversation selections require correction before submission.

Hermes stages the bytes under the active profile. The GUI worker reads admitted text, so the expanded skill and its arguments become part of local Hermes history and may be used for session titles. Atrium displays the original invocation and escapes reference directives before sending. Atrium compares the staged bytes to the preview source, binds their digest to the operation and sends one attachment with the expanded skill. After a lost acknowledgment the original operation remains unconfirmed and automatic resubmission stays blocked. Hermes owns cache retention and admitted media.

Beside input show the actual model and a quiet context ring. Expand for session, source, timestamp, used, capacity, remaining and separate last-turn usage. Use the same definitions as [Statistics](statistics.md#measurement-rules). Distinguish a configured or estimated limit from measured usage. Unknown is never empty.

In **Context**, review the local handoff note before choosing **Renew conversation**. Automatic renewal is off. Unresolved foreground work or decisions block renewal. Atrium rechecks the original conversation and protects the reviewed note and journal references with Windows user encryption in the profile database. Renewal sends no prompt. Your next message includes the note in Hermes history. Keep credentials and approval instructions out of it. **Start fresh** skips the note and keeps the original conversation in history.

Compression settings change the local profile default for new conversations. Check the model threshold and token cap for overrides. Hermes may summarize earlier messages and omit details. Saving does not force a summary. Use **Refresh context** to read the latest reported window.

| Action | Contract |
|---|---|
| [Native compaction](https://hermesagent.com/docs/developer-guide/context-compression-and-caching) | Keep supported threshold controls. Show effective settings, changed context and summary risk. Compression may preserve logical session identity. Record overhead separately. |
| Preserve and renew | Freeze foreground submission. Reconcile unresolved work. Atomically checkpoint a protected versioned handoff file with goals, decisions, evidence references, open runs, pending requests, unreported outcomes, last cursor and next actions. Start a new session with only that handoff. Verify references, active IDs and user-visible continuity against the journal before swapping the foreground pointer. Recover original pointer on failure. |
| `/clear` | Explain clean restart and confirm discard of unsent context where necessary. Start a fresh foreground with no handoff or theatrical transition. Retain historical records, durable memory, pending work and reachable approvals. Never implement via destructive deletion. |

Use an idempotent transition ID and generation fence. Block with an explanation if active foreground or approvals cannot be safely reconciled. Keep approval authority on the original request. Never silently transfer grants. Automatic renewal starts off. Compare summary cost, wrong carryovers, lost facts and unresolved operations against native compaction before enabling it.
