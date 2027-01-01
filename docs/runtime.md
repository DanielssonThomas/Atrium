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

## Desktop lifecycle
*Attach automatically and preserve work across window closure, full exit and reconnection.*

Hermes owns execution independently of every Atrium process. The Rust broker connects as a viewer. The gateway, worker supervision, task inputs and in-flight credentials must outlive the UI. Never put them in a process group or Windows job that dies with Atrium. Stage necessary attachments under runtime ownership before dispatch. A tray process and a graceful exit callback cannot be prerequisites for continuity.

| Trigger | Required behavior |
|---|---|
| Launch or reopen | After [setup](setup.md#guided-first-run), serialize attachment per saved runtime and profile across windows and processes. Discover first. Reuse a healthy gateway. If confirmed absent and authorized to start, request one independent start through Hermes. Wait for readiness and verify identity. A timeout is insufficient evidence of absence. |
| Temporary loss or sleep | Show disconnected and last known activity. Maintain one reconnect attempt at a time with capped exponential backoff and jitter. Retry promptly on resume or a restored connection. Fence stale callbacks. Acquire a fresh ticket, recheck capabilities, resume the same session and reconcile before enabling conflicting actions. Never restart a busy or unverified gateway. |
| Close a window or exit Atrium | Drop only that viewer's subscription. For a qualified canonical local session use [`session.detach`](https://github.com/NousResearch/hermes-agent/blob/a428f5344f777ccafe389c79d5b09384abef1437/tui_gateway/contracts/canonical.py#L378-L393) without `end_reason`. Do not cancel, interrupt, reset, resolve unknown work, stop services or release inputs still needed by a run. On final exit release desktop devices, narration and billable voice transport. Leave accepted backend work running. |
| Work needs the user while away | Keep the request with its original owner. Show a pending approval or actual expiry on return. Never grant by default. UI-only requests wait for a viewer or report unavailable. Background work must not require a live card, microphone or browser to make progress. |
| Reattached | Restore pending and completed operations by ID, including work that finished while away. Apply missed events once, refresh rendered state separately and show unreported results or failures. Restore drafts without sending them. Do not reconnect paid audio without a new deliberate trigger. |

The [gateway attachment code](https://github.com/NousResearch/hermes-agent/blob/a428f5344f777ccafe389c79d5b09384abef1437/hermes_cli/gateway_runtime_attach.py#L92-L114) distinguishes discovery from startup and recovery. The [startup path](https://github.com/NousResearch/hermes-agent/blob/a428f5344f777ccafe389c79d5b09384abef1437/hermes_cli/gateway_runtime.py#L426-L445) can replace an older owner. Never use unconditional recovery on connection loss. On incompatible versions, conflicting supervision, an explicit stop or uncertain ownership, preserve work and explain the blocker. Allow automatic start only when the qualified path excludes disruptive replacement.

**Qualification boundary.** Closing Atrium must cause zero cancellations and zero new dispatches. A failed runtime, external shutdown, revoked permission or expired approval can independently stop progress. Report the observed outcome or unknown. Do not promise uninterrupted execution through a machine shutdown. Verify live on a disposable profile with the last window closed, full desktop exit, abrupt desktop process loss, simultaneous reopen and sleep/resume. Compare native IDs and actual side effects before and after each case, including a result completed entirely while away.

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

### Windows layout tools

Run a trusted local MCP client with the built `atrium.exe` as its stdio server and arguments `["--workspace-mcp", "atrium"]`. The final argument is the profile ID. This opens a dedicated desktop window over the client's inherited stdin/stdout pipes. There is no network listener, reconnect to a previous process or automatic MCP registration. Ordinary GUI conversations retain their safe mode and empty toolsets.

In the matching profile, return to the canvas and choose **Allow layout tools** only for a client you started and trust. The two-minute grant covers one layout interaction. The active renderer, profile, connection phase, session and turn constrain it. Revoke explicitly or let it expire. Switching profiles, changing the session or turn, losing the connection or closing the stream ends access. Keep the stream private. An approved client can read card geometry and display untrusted plain text.

1. Call `tools/list` for the input schemas from `src/libs/workspace/surfaces/contract.ts`. Call `workspace.snapshot` with `{"version":1,"profile":"atrium"}`. The snapshot reports measured card bounds in viewport CSS pixels, focus, occlusion, readiness, content versions and the safe area. It omits card text, transcripts and credentials.
2. Call `workspace.apply` with those two fields plus the returned `epoch` and `revision`, a unique `operation` ID and a `mutations` array. Use a single batch to position a group. For example, open a card with `{"action":"open","id":"plan","content":{"kind":"note","title":"Plan","body":"Review results","source":"Local test"},"bounds":{"x":60,"y":150,"width":320,"height":180}}`. Drag its title or use arrows to move it. Drag the corner or use Shift and arrows to resize it.
3. For `workspace.events` pass the profile, version, epoch and the last sequence as `after`. On a gap or conflict get a fresh snapshot. A hidden panel, unavailable renderer or timeout can leave an unknown outcome. Recheck before taking further action. A view reload can restore validated card content and geometry from the window's profile-scoped session storage. It never restores consent or replays work.

A `browser` card reserves an anchored region. Focus expands it and returns measured bounds for displaced neighbors. The reservation remains explicitly unready for browser content until the native browser integration in [issue 16](https://github.com/DanielssonThomas/Atrium/issues/16). This adapter cannot navigate, execute scripts, read files, manage runs or query statistics.

## Execution and recovery
*Recover the original operation through retries, interruption and process loss.*

1. Validate actor, permissions, route, attachment digests and approval scope. Bind any decision to immutable operation, target, payload digest, expiry, prompt and generation. Require direct user action in trusted UI. Recheck on dispatch. Reject stale, changed, repeated and cross-profile approvals. Refusal and expiry stop the action.
2. Persist an intent under a unique (logical owner, profile, operation ID) key before crossing the process boundary. Keep that key across process epochs, reconnects and owner replacement. A new gateway cannot admit an unresolved operation as new work. Serialize writers. Store digest, session, generation, parent, route, native IDs, status, timestamps and last receipt. Keep the exact retry envelope protected only for the recovery window. Same key and payload returns the prior receipt or pending state. Different payload conflicts.
3. For `session.create` retain `request_id`. For `prompt.submit` persist `submission_id` and returned `admission_id`. Stream `message.delta`, tool start/progress/complete, subagent, approval and clarification events. Only a terminal owner result proves completion. `prompt.cancel` or `session.interrupt` requests an outcome. Preserve late success, partial effects and cancel rejection.
4. Recovery is read-only with respect to dispatch. Resume the original session, replay `session.events.since` by epoch and sequence, discard duplicates and refresh the snapshot on gaps or owner change. Query `prompt.receipt` with the session and admission IDs. For a lost admission acknowledgment, correlate the original submission against authoritative records where supported. If identity cannot be established, keep it unknown and block resend. Never submit to probe status. Recover decisions and background runs before enabling conflicting actions. `prompt.resolve_unknown` cannot prove success. Retain minimal tombstones beyond replay.
5. Example failure case — the worker launched and the app crashed before recording the response. Find the existing board/task and attempt, read current state, attach its receipt, then recreate the surface. If matching yields zero or multiple plausible attempts, leave it unresolved. The user must see the ambiguity before making a new request.

See [canonical methods](https://github.com/NousResearch/hermes-agent/blob/a428f5344f777ccafe389c79d5b09384abef1437/tui_gateway/contracts/canonical.py) and [session replay](https://github.com/NousResearch/hermes-agent/blob/a428f5344f777ccafe389c79d5b09384abef1437/tui_gateway/contracts/canonical_sessions.py). Require manual disconnect at admission, mid-stream and after completion. Compare native receipts, side-effect count and the rendered snapshot independently.

## Activity and delegation
*Normalize observable work and distinguish board creation from a running worker.*

Normalize ActivityV1 with source, scope, session, operation, parent, admission, execution generation, tool or run ID, event ID/sequence, time, kind, phase, safe label, progress numerator/denominator if known, error code and outcome. Keep independent input, output, connection, turn, approvals and run states. Only trusted device events set listening or speaking. Map tool identifiers through an allowlist to searching, creating a skill or generic tool use. Processing needs admission. Expose waiting, failed, cancelled, completed and disconnected explicitly. Keep timestamps and IDs in history. Exclude private reasoning, raw arguments and outputs.

Use `delegate_task` for bounded session children. [Kanban](https://hermesagent.com/docs/user-guide/features/kanban) supports durable independent work. Check dispatcher health, board namespace, assignee, dependencies and worktree before authorizing a ready task. A ready assigned card may be claimed promptly. Keep previews outside the executable queue. Observe task creation → claim/run → gateway admission → managed worker binding → heartbeat/result → board disposition. Read structured events and `kanban show <id> --json` where supported. Show blocked, review, stale heartbeat and retry attempts separately. Optional terminal view is sanitized read-only output, never implicit terminal authority.

### Local Kanban continuity check

Open **Activity** or `/activity` and select **Preview check**. Only **Approve check** starts a task. This first non-coding worker is restricted to checking its own board. It never accepts a prompt, project, executable, arbitrary path or tool request. A connected Hermes installation supplies the verified interpreter and native Kanban API. Each Atrium profile has its own `check-board/kanban.db`, outside the general dispatcher. The worker claims a scratch card, adopts its own PID, checks SQLite integrity six times over 15 seconds and stores one completion in Hermes. No inference or gateway model admission is involved.

The window can exit after the first heartbeat. Reopen Activity to read the latest operation ID, task, attempt, worker PID, sample count and terminal time. A new approval must reference the last completed or cancelled operation. Activity checks the current claim and worker binding before reporting work, treats a 12-second heartbeat gap as stale and requires matching board, run and receipt evidence for completion. **Cancel check** parks only the named attempt using a native block. The worker can no longer heartbeat or settle that attempt. A check with missing authority or a changed task is blocked. Never requeue unknown work automatically.

Set `ATRIUM_KANBAN_SMOKE=1` with an installed local Hermes before running the [Windows checks](delivery.md#delivery-practice) to exercise a disposable board, cancellation and reconnection. General assistant dispatch, coding and remote actions remain unavailable on this path.

The [task lookup](https://github.com/NousResearch/hermes-agent/blob/a428f5344f777ccafe389c79d5b09384abef1437/hermes_cli/kanban_db.py#L1225-L1234) excludes archived tasks and runs before the write transaction. Concurrent creates can duplicate. [Run admission](https://github.com/NousResearch/hermes-agent/blob/a428f5344f777ccafe389c79d5b09384abef1437/gateway/session_kanban.py) correlates a particular attempt. Keep board, task, run and local request IDs separately. Disable automatic resubmission when coordination with competing writers is uncertain. Finite workers must block and escalate actions needing interaction. Prove this with a denied fixture before granting real work.

For coding, enforce [Axiom worker verification](reuse.md#worker-verification) in the independent execution host before the first task request or workspace access. Keep the task outside any automatically executable queue until that path is qualified. Separate initialization, verification, blocked and working states in Activity. A board claim alone grants no coding authority. Use a harmless non-coding fixture for the initial lifecycle demonstration.

Praxis may later supply work through a versioned capabilities/start/status/events/cancel adapter with the same identity, approval and worker checks. Choose exactly one dispatch owner per operation. Absence or outage preserves native work and never redirects a pending request.
