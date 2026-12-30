# Release plan

## Owner decisions
*Approved choices and open questions for the next slice.*

The frontend and desktop host are approved. Approval of a design decision does not start implementation. Public planning creates no authority to install software, connect accounts, spend, migrate data, ship art or publish binaries.

| Record | Decision or recommendation | Rationale and limits |
|---|---|---|
| A1a · Frontend · Approved | Svelte 5 with TypeScript, atomic composition and small, focused modules. | Keep the established Angular design discipline with Svelte conventions. [Frontend guide](frontend.md#component-ownership) |
| A1b · Desktop host · Approved | Rust and Tauri 2 with one first-party canvas. | [Test live overlap and performance first](delivery.md#early-windows-check). Anchored webviews that expand and reflow cards are an accepted fallback if simpler or more reliable. |
| A2 · Runtime | Attach to a version-qualified native Windows Hermes owner. Use a narrow local broker and isolated default profile. | Rich events justify a version boundary. Fail closed on missing receipts or authority. Qualify WSL separately. [Contract](runtime.md#ownership) |
| A3 · Creative | Original three-dimensional lotus, charcoal and a muted warm accent as a review palette. Calm canvas, clean cards, restrained temporary focus. | Approve idle silhouette, material, transition and voice samples separately before adoption. [Experience](canvas.md#everyday-use) |
| A4 · Voice | Local push-to-talk first, opt-in local keyword detection after trials. GPT-Live client delegation as an optional front end. | One work owner outweighs managed delegation convenience. No cloud default. Approve capture, limits and each paid trial separately. [Voice](voice.md#cloud-dialogue) |
| A5 · Memory | Hermes essentials and history first. Optional scoped local assertions, then measured retrieval improvements. | Opt-in maintenance generates cost and correction risk. No automatic knowledge edits by default. [Evaluation](memory.md#retrieval-trial) |
| A6 · Extensions | Neutral reference profile, optional named modes and independent route overrides. Offer upstream Axiom to qualified profiles. | Approve the migration preview, worker policy/version and any imported package separately. [Boundaries](setup.md#identity-packages) |

## Usable slices
*User-visible exits and the critical path to Windows and Mac.*

| Milestone | What a person can do at exit | Entry and release gate |
|---|---|---|
| 1 · First conversation | On a prepared PC, open the lotus, type a request, read a real streamed reply, watch activity, stop and reconnect. | Approve A2, A3 and the native-memory and neutral-profile portions of A5–A6 first. Start with the Windows webview and performance check. Then prove one safe local route, receipt recovery, baseline memory isolation, initial usage capture and cold animation. |
| 2 · Daily conversation | Start on a clean Windows PC, choose a model, attach an image, use a skill, inspect context, renew or clear, talk locally. | Build on 1 after approval of local A4. Manual activation ships first. Offer always-on wake only for qualified phrases. |
| 3 · Evidence and work | Ask for a daily or project briefing, manipulate real surfaces, inspect one real worker and authorize a connector. | Requires the broker, setup and consent. Browser and worker paths must pass independent gates. |
| 4 · Personalization | Follow narrated media, switch an approved package, optionally use Live or enhanced recall. | Independent increments after their own dependencies. A blocked enhancement stays off and cannot hold up the base release. |
| 5 · Windows release | Inspect usage and failures, install, upgrade, recover and run alongside a game. | Statistics can start from 1. Release requires 1–3, dashboard, qualified default wake or explicit owner deferral, and manual qualification of every enabled path. Publish only after review. |
| 6 · Mac follow-up | Install a signed build on a real Mac and repeat supported workflows. | Follow Windows acceptance. Document gaps or disable unqualified features. |

Start with the smallest vertical path through gateway, journal and renderer. Investigate native browser composition before promising unrestricted overlap. A capability can be preview-only if explicitly labeled and approved. Do not silently drop a scoped requirement. The [tracker](https://github.com/DanielssonThomas/Atrium/milestones) owns tasks, dependencies, progress and forecasts.

## Review scenarios
*Functional demonstrations that distinguish useful work from simulation.*

1. **Project review.** From an authorized repository, show an issue and test result with revision and time. Bring forward a linked in-game screenshot, a new animal asset and a playable sample. Present the unresolved decision. Missing artifacts get a source-specific unavailable state. A planning card alone launches nothing. After explicit approval, track the actual run to settlement.
2. **Today.** Use the selected calendar account and local date zone. Show time blocks and the conflicting item. Speak the conflict and a short suggested action. Ask before changing a meeting. With no connection, show the connection route and no invented day.
3. **Interrupted work.** During narration, move one card manually, interrupt speech and reconnect. Retain the move and original worker ID. Show the real outstanding approval. A late failure supersedes speaking status. Inspect the same failure once in Statistics.
