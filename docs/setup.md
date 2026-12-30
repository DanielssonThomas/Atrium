# Setup, profiles and sessions

## Guided first run
*Reach a working local conversation with explicit recovery paths.*

1. Discover supported [native Windows](https://hermesagent.com/docs/user-guide/windows-native) and [WSL](https://hermesagent.com/docs/user-guide/windows-wsl-quickstart) installations separately. Identify the selected binary, origin, version, profile and owner health. Never auto-start an arbitrary PATH match. Offer guided official install or repair for a missing prerequisite and rerun only that probe. Show why a terminal tool might need Git Bash. No shell for everyday UI.
2. Offer the neutral Atrium profile or an explicitly selected existing profile with its effective sharing boundaries. Display changes before creating anything. Select a compatible local text route if confirmed. Otherwise guide a consented model download with source, size, license, checksum, memory headroom, progress, cancellation and disk-space recovery, or sign in via the provider. No paid dependency. Keep help and Settings available without a model.
3. Verify an actual reply when the user sends the first message. Offer a local microphone test and voice pack next. Allow text-only use with denied audio. Hide absent optional products. Put advanced paths, logs and endpoint details behind diagnostics with redacted export.
4. On failure show the failed component, last reliable state and one specific action such as retry attach, grant mic, select another device, free disk or reauthorize. Keep drafts and known operations. Never wipe a profile to recover. Upgrades checkpoint schema and profile pointers, validate the new version and restore the old binding on failure.

## Identity packages
*Keep presentation, personality and profile authority independently replaceable.*

The built-in Atrium v1 reference assistant is professional, concise and explicit about uncertainty. It presents evidence, asks before consequential actions and remembers durable preferences only under the chosen memory policy. No named modes required. Proposed manifest has schema and package versions, immutable ID, display name, reviewed persona reference, emblem digest, theme tokens, locale, voice references, optional modes with scoped guidance and voice/model/effort overrides, preferences and a logical Hermes profile reference. Resolve machine bindings locally. Never ship secrets, absolute paths, executable hooks or memory in a package.

Validate compatibility and show identity, permissions and diff in Settings. Preview before applying. Store user overrides outside packages. Resolve explicit next-turn choice over mode over profile over safe default. Preserve one history and memory across modes. Profile switch fences input, saves drafts separately, keeps the old owner's work bound and revokes access to its surfaces, handles and event feed. Return by explicit selection. Never delete or overwrite prior profiles.

[Hermes provisioning](https://github.com/NousResearch/hermes-agent/blob/a428f5344f777ccafe389c79d5b09384abef1437/hermes_cli/profile_provision.py#L1-L16) can mirror keys and fall back to root logins even when copying is disabled. A [profile](https://hermesagent.com/docs/user-guide/profiles) alone cannot promise isolation. Prefer separate roots and constrained environments, including CLI credential paths, board, caches, browser data and OS credential namespaces. Require an OS isolation boundary for mutually untrusted workloads. Block unintended inheritance and verify with distinct canaries in both directions. Explain shared legacy bindings before offering reuse.

For optional legacy migration, inventory read-only, let the user select persona, modes and approved memories, flag outdated tool instructions, exclude credentials and host assumptions, then stage in a new isolated profile. Compare, verify recall and review the exact diff before activation. Retain the original and support immediate reversal.

## Routes and connections
*Discover capabilities without treating configuration as authorization.*

Use [Hermes providers](https://hermesagent.com/docs/integrations/providers) and `model.options` first, then authorized runtime catalogs such as Ollama `/api/tags` and compatible `/v1/models` on a selected endpoint. Do not scan the network. Track provider, endpoint identity, auth kind, model ID, source, timestamp, reachability, entitlement, modality, context, effort options, local fit and last successful route. A downloaded model can be offline or too large. A listed cloud model can be forbidden. Show applicable choices with unknowns marked and a separate Connect path. Keep unavailable selections visible for repair.

Distinguish supported Hermes [Codex sign-in](https://developers.openai.com/codex/auth), direct API accounts and native [Claude Code boundaries](https://code.claude.com/docs/en/legal-and-compliance). Permit only provider-sanctioned paths for this client. Never import subscription cookies or bearer tokens. When uncertain disable the route and offer a documented direct API path. Do not infer access from CLI installation. For local-only mode require enforceable local routing across conversation, workers, tools, voice, compression, embeddings and maintenance. Disable remote and paid fallback, verify effective settings and block any unconfirmed route before sending data.

Pin work to its accepted route. Queue changes at a safe turn boundary, use supported `session.mutate` with revision, generation and request ID, read `session.info` back and compare the actual response route. Revert rejected preferences and surface mismatches. Keep conversation and voice backend indicators distinct. On exhaustion preserve unsent input and offer an explicit local choice with capability and context changes. Do not replay ambiguous work.

Settings unifies [hosted connectors](https://hermesagent.com/docs/user-guide/features/tool-gateway), MCP servers, skills and provider configuration while labeling their different authority. Under the selected profile, negotiate `connectors.catalog`, `list` and `accounts` only where passive. Display observed account label, scopes/tools, expiry, stale time, errors and unknowns. [Tool enumeration](https://github.com/NousResearch/hermes-agent/blob/a428f5344f777ccafe389c79d5b09384abef1437/tui_gateway/methods_connectors_account.py#L17-L63) may provision guest identity. Do not do it on discovery.

For an advertised Drive read-only proof, reuse authorized access after scope review or launch the native connect flow, system browser consent and supported OAuth/PKCE. Offer manual instructions if automation is unavailable. Verify callback state, refresh after connection, revocation, capability changes and profile switch. Keep credentials with the supported owner or OS vault. Distinguish local detach from remote revocation. Test two synthetic accounts, denial and expired scopes before a separately approved live read.

## Composer and continuity
*Preserve native commands, attachments and deliberate context boundaries.*

Discover [slash commands](https://hermesagent.com/docs/reference/slash-commands) using `commands.catalog` and `complete.slash`. Invalidate on skills or route changes. Slash opens filtered choices with arrow keys, Tab completion, Escape and explicit send. Preserve aliases, quoting, multiline arguments and native dispatch via `command.dispatch` or `slash.exec` by capability. A returned skill/send directive produces exactly one submission with clean display text. Block unsupported commands visibly. Explain any app-level override before execution.

DraftV1 holds profile, route revision, text or command, and ordered attachment IDs with source, validated MIME, byte size, digest and scoped staging handle. File picker, paste and drop share preview, remove and cleanup. Validate count, type, decoded size, path access and actual model/skill support before any part is sent. A pasted image can use `image.attach_bytes` and prompt media. A document via `file.attach` yields a reference, which does not guarantee native document vision. Reject unsupported combinations intact. Prove one image reaches the chosen emblem skill once even after a lost reply.

Beside input show the actual model and a quiet context ring. Expand for session, source, timestamp, used, capacity, remaining and separate last-turn usage. Use the same definitions as [Statistics](statistics.md#measurement-rules). Distinguish a configured or estimated limit from measured usage. Unknown is never empty.

| Action | Contract |
|---|---|
| [Native compaction](https://hermesagent.com/docs/developer-guide/context-compression-and-caching) | Keep supported threshold controls. Show effective settings, changed context and summary risk. Compression may preserve logical session identity. Record overhead separately. |
| Preserve and renew | Freeze foreground submission. Reconcile unresolved work. Atomically checkpoint a protected versioned handoff file with goals, decisions, evidence references, open runs, pending requests, unreported outcomes, last cursor and next actions. Start a new session with only that handoff. Verify references, active IDs and user-visible continuity against the journal before swapping the foreground pointer. Recover original pointer on failure. |
| `/clear` | Explain clean restart and confirm discard of unsent context where necessary. Start a fresh foreground with no handoff or theatrical transition. Retain historical records, durable memory, pending work and reachable approvals. Never implement via destructive deletion. |

Use an idempotent transition ID and generation fence. Block with an explanation if active foreground or approvals cannot be safely reconciled. Keep approval authority on the original request. Never silently transfer grants. Automatic renewal starts off. Compare summary cost, wrong carryovers, lost facts and unresolved operations against native compaction before enabling it.
