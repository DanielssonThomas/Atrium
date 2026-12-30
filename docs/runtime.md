# Runtime contracts

## Ownership
*One assistant authority and a separate projection of what the user sees.*

| Owner | Authoritative data and powers | Boundary |
|---|---|---|
| Hermes profile gateway | Session, transcript, durable baseline memories, model execution, tools, native approvals, Kanban and provider authentication | One existing owner per selected runtime/profile. No parallel assistant loop in the UI. |
| Local Rust broker | Consent, profile binding, dispatch journal, desired scene, renderer receipts, event cursors, local counters and recovery | Only trusted native code handles tickets and typed IPC. SQLite transaction per durable state change. |
| First-party renderer | Observed view epoch, committed geometry, focus, occlusion, media and playback state | Send applied or failed receipts, including user edits. Renderers cannot mint approvals or start shell commands. |
| Voice and optional products | Device/playback events, external job receipts or enhanced notes in their respective domains | Advertise versions, capabilities and health. Never infer outcome from a connection or launch. |

Source baseline reviewed on 2026-12-30 is [Hermes v0.23.5](https://github.com/NousResearch/hermes-agent/tree/a428f5344f777ccafe389c79d5b09384abef1437) plus current [local session documentation](https://hermesagent.com/docs/developer-guide/gateway-local-sessions). A checkout establishes source behavior only. Negotiate the running version. Probe canonical versus interactive-only handlers and return explicit unsupported states. A compatible CLI path may guide a user through missing setup. Never scrape terminal text for success.

Attach via `hermes -p <profile> gateway attach --json`. Consume the single-use ticket in memory over the authenticated local `/api/ws` connection with `hermes-gateway-v1`. Validate endpoint, owner, profile, protocol and `runtime.describe` before accepting requests. Register `client.capabilities` for server requests on each connection. Acquire a fresh ticket on reconnect. Never expose raw gateway access to web content.

## Workspace protocol
*Keep requested layout, actual rendering and execution receipts distinct.*

Offer [Hermes MCP](https://hermesagent.com/docs/user-guide/features/mcp) via a profile-bound stdio adapter and OS-user-restricted, mutually authenticated local IPC. Use short-lived session capabilities scoped to allowed verbs, profile, workspace and turn. Rotate on reconnect and revoke on switch. A loopback alternative needs authenticated requests, explicit origin and host checks and no public listener. Deny arbitrary navigation schemes, native paths, screen capture, shell and credential access by default.

| Proposed v1 call | Input and observable result |
|---|---|
| `workspace.snapshot` | Return view epoch, applied revision, timestamp, desired revision, pending/errors, visible, minimized and obscured surfaces, bounds, focus, content readiness, run links and active cues. Include [browser placement](canvas.md#browser-placement) mode and allowed operations. Redact private fields. |
| `workspace.apply` | Envelope has schema version, scope, operation ID, expected epoch/revision and typed surface mutations. Validate entire batch before allocating the next revision. Return accepted or conflict with current state. |
| `workspace.events` | Resume from local sequence. Include applied, failed, manual changes, content load, playback and run changes. A gap requires a fresh snapshot. |
| `operations.get / cancel` | Read authorized run, request cancellation once and report pending until the owner confirms the final outcome. A layout close leaves work intact. |
| `stats.query` | Read bounded aggregates for the active scope with the same units and provenance as Statistics. No arbitrary SQL. |

Broker owns one versioned schema and derives UI types, MCP schemas and validation from it. Reject incompatible major versions and unknown actions. A visible change needs a renderer receipt with operation, actual revision, per-surface result, timestamp and measured bounds after layout. In anchored mode reject explicit browser overlap requests with supported alternatives. For a focus request report the actual expansion and every displaced surface after native bounds and rendered layout agree. Loading, ready and settled motion are separate observations. A failed native child may leave partial state. Return the observed snapshot and explicit repair options. A timeout is unknown. A hidden or disconnected renderer cannot attest visibility. Restore view state from journal and snapshot without any execution side effect.

## Execution and recovery
*Recover the original operation through retries, interruption and process loss.*

1. Validate actor, permissions, route, attachment digests and approval scope. Bind any decision to immutable operation, target, payload digest, expiry, prompt and generation. Require direct user action in trusted UI. Recheck on dispatch. Reject stale, changed, repeated and cross-profile approvals. Refusal and expiry stop the action.
2. Persist an intent under a unique (logical owner, profile, operation ID) key before crossing the process boundary. Keep that key across process epochs, reconnects and owner replacement. A new gateway cannot admit an unresolved operation as new work. Serialize writers. Store digest, session, generation, parent, route, native IDs, status, timestamps and last receipt. Keep the exact retry envelope protected only for the recovery window. Same key and payload returns the prior receipt or pending state. Different payload conflicts.
3. For `session.create` retain `request_id`. For `prompt.submit` persist `submission_id` and returned `admission_id`. Stream `message.delta`, tool start/progress/complete, subagent, approval and clarification events. Only a terminal owner result proves completion. `prompt.cancel` or `session.interrupt` requests an outcome. Preserve late success, partial effects and cancel rejection.
4. After loss, pause new conflicting work. Resolve `prompt.receipt`, resume `session.events.since` by epoch and sequence, discard duplicates and refresh `session.resume` on gaps or owner change. Recover approvals and background runs before accepting input. Retry an identical submission only under the verified same-owner deduplication contract and retention window. Otherwise freeze as unknown and offer inspect or acknowledge. `prompt.resolve_unknown` cannot stand for successful execution. Keep minimal tombstones beyond replay. Never recreate a job to repopulate its card.
5. Example failure case — the worker launched and the app crashed before recording the response. Find the existing board/task and attempt, read current state, attach its receipt, then recreate the surface. If matching yields zero or multiple plausible attempts, leave it unresolved. The user must see the ambiguity before making a new request.

See [canonical methods](https://github.com/NousResearch/hermes-agent/blob/a428f5344f777ccafe389c79d5b09384abef1437/tui_gateway/contracts/canonical.py) and [session replay](https://github.com/NousResearch/hermes-agent/blob/a428f5344f777ccafe389c79d5b09384abef1437/tui_gateway/contracts/canonical_sessions.py). Require manual disconnect at admission, mid-stream and after completion. Compare native receipts, side-effect count and the rendered snapshot independently.

## Activity and delegation
*Normalize observable work and distinguish board creation from a running worker.*

Normalize ActivityV1 with source, scope, session, operation, parent, admission, execution generation, tool or run ID, event ID/sequence, time, kind, phase, safe label, progress numerator/denominator if known, error code and outcome. Keep independent input, output, connection, turn, approvals and run states. Only trusted device events set listening or speaking. Map tool identifiers through an allowlist to searching, creating a skill or generic tool use. Processing needs admission. Expose waiting, failed, cancelled, completed and disconnected explicitly. Keep timestamps and IDs in history. Exclude private reasoning, raw arguments and outputs.

Use `delegate_task` for bounded session children. [Kanban](https://hermesagent.com/docs/user-guide/features/kanban) supports durable independent work. Check dispatcher health, board namespace, assignee, dependencies and worktree before authorizing a ready task. A ready assigned card may be claimed promptly. Keep previews outside the executable queue. Observe task creation → claim/run → gateway admission → managed worker binding → heartbeat/result → board disposition. Read structured events and `kanban show <id> --json` where supported. Show blocked, review, stale heartbeat and retry attempts separately. Optional terminal view is sanitized read-only output, never implicit terminal authority.

The [task lookup](https://github.com/NousResearch/hermes-agent/blob/a428f5344f777ccafe389c79d5b09384abef1437/hermes_cli/kanban_db.py#L1225-L1234) excludes archived tasks and runs before the write transaction. Concurrent creates can duplicate. [Run admission](https://github.com/NousResearch/hermes-agent/blob/a428f5344f777ccafe389c79d5b09384abef1437/gateway/session_kanban.py) correlates a particular attempt. Keep board, task, run and local request IDs separately. Disable automatic resubmission when coordination with competing writers is uncertain. Finite workers must block and escalate actions needing interaction. Prove this with a denied fixture before granting real work.

Praxis may later supply work through a versioned capabilities/start/status/events/cancel adapter with the same identity and approval checks. Choose exactly one dispatch owner per operation. Absence or outage preserves native work and never redirects a pending request.
