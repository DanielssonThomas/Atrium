# Release plan

## Owner decisions
*Approved choices and the checks still needed in the running app.*

The decisions below are approved for planning. Approval of a design decision does not start implementation. Public planning creates no authority to install software, connect accounts, spend, migrate data, ship art or publish binaries.

| Record | Decision or recommendation | Rationale and limits |
|---|---|---|
| A1a · Frontend · Approved | Svelte 5 with TypeScript, atomic composition and small, focused modules. | Keep the established Angular design discipline with Svelte conventions. [Frontend guide](frontend.md#component-ownership) |
| A1b · Desktop host · Approved | Rust and Tauri 2 with one first-party canvas and anchored live browsers. | [Qualify on Windows](delivery.md#early-windows-check) before milestone sign-off. Keep overlap in the lab for comparison. |
| A1c · Frontend checks · Approved | Enforce the [file thresholds and architecture checks](frontend.md#review-and-checks) on handwritten Svelte, TypeScript and CSS, including tests. | Review ownership and reuse at every size. Keep cohesive code together and reject splits made solely to pass a line count. |
| A2 · Runtime · Approved | Hermes runs independently of Atrium. Automate setup, attachment and reconnection through a narrow Rust broker. | Closing Atrium must never interrupt or duplicate work. Verify [desktop lifecycle](runtime.md#desktop-lifecycle) on Windows first and qualify WSL separately. |
| A3 · Design and motion · Approved | Fuller pearl white lotus, silver rims, deep exploded idle, reversible assembly and discreet controls. Keep [profile customization](setup.md#profile-appearance). | Idle, Listening, Thinking and Talking are approved. Start at [75% center and 64 px corner](setup.md#emblem-size). Verify fit on the desktop. |
| A3b · Audio visualizer · Approved | Optional [Idle effect](canvas.md#audio-visualizer) with translucent petals, selective lighting and a bass wave. | Keep the effect off by default. Verify the slow return and repeated bass hits on device at both sizes. |
| A4a · Local voice · Approved | Local transcription, synthesis, microphone selection, manual activation and text fallback. Offer Efficient, Balanced (default) and Responsive with a [configurable Balanced timeout](voice.md#resource-preferences). | Select engines and tune the starting timeout only after [on-device comparison](voice.md#speech-benchmark). |
| A4b · Wake · Approved | Prefer the active assistant's standalone name. Offer optional personalized calibration on device and keep manual activation available. | [Qualify each name](voice.md#wake-qualification) on the owner's actual microphone with background noise, music and similar-sounding speech. A wake only opens listening. |
| A4c · Cloud voice · Approved | Optional GPT-Live with client delegation to Hermes. Select voice and reasoning models independently. | Local voice is the default. [Switch either way](voice.md#switching-voice) within one conversation, preserving ongoing work and approvals. |
| A4d · Cloud controls · Approved | Cloud voice starts off. Require deliberate activation, visible capture and [configurable time and spending limits](voice.md#spend-boundary). | Automatically return to local voice at any cutoff. Keep the same conversation and accepted work. Paid trials require separate approval. |
| A5 · Memory · Approved | Isolate assistant profiles. Start with Hermes essentials and history. Show [memory growth](memory.md#memory-view) even with enhanced memory off. | [Benchmark actual recall and relationship accuracy](memory.md#recall-benchmark) before adding structured facts or more complex retrieval. Scheduled maintenance stays off by default. |
| A6a · Profiles · Approved | Atrium is the neutral built-in default. Independent [assistant profiles](setup.md#identity-packages) can define optional personality modes. | [Switch modes](setup.md#switching-modes-and-profiles) within the same memory, conversation and ongoing work. Keep different assistants isolated. |
| A6b · Selective migration · Approved | Keep the original profile and notebook untouched. [Preview selected material](setup.md#selective-migration) locally before importing into an isolated candidate. | The owner must approve the exact preview before any import and review the verified candidate before activation. |
| A6c · Axiom · Approved | Use upstream Axiom as standard governance for the built-in assistant and custom profiles. [Manage updates independently](reuse.md#axiom-updates). | [Verify each coding worker](reuse.md#worker-verification) against its approved plugin and policy before any task work. Block unverified paths while keeping conversation available. |
| A7 · Performance · Approved | Apply the [initial budgets](delivery.md#measurement-plan) on the owner's Windows PC from the first desktop build. | [Benchmark gaming impact](delivery.md#gaming-benchmarks) with all background processes, wake detection and every voice preference. Investigate misses before requesting any change to a limit. |

## Usable slices
*User-visible exits and the critical path to Windows and Mac.*

| Milestone | What a person can do at exit | Entry and release gate |
|---|---|---|
| 1 · First conversation | See the pearl white and silver lotus on a prepared PC, connect automatically, ask a question, close Atrium during the answer and reopen to the same turn. | Benchmark the Windows shell and webviews beside a game first. Repeat with Hermes, local inference and the animated canvas. Prove uninterrupted execution, automatic recovery without duplication, baseline memory isolation and initial usage capture. |
| 2 · Daily conversation | On a clean Windows PC, let Atrium set up Hermes, choose a model, attach an image, use a skill, inspect context, renew or clear, talk locally and adjust voice resource use. | Benchmark speech engines on the target PC. Compare each preference with wake off and on during gameplay before accepting the combined configuration. Manual activation ships first. Offer opt-in wake only for qualified phrases. |
| 3 · Evidence and work | Ask for a daily or project briefing, manipulate real surfaces, inspect one real worker and authorize a connector. | Demonstrate a harmless non-coding worker first. Require [Axiom verification](reuse.md#worker-verification) before any delegated coding, including retries and nested workers. Qualify browser paths separately. |
| 4 · Personalization | Adjust emblem sizes, enable the local audio visualizer, explore memory over time, follow narrated media, preview a migration, switch assistants and change modes during a task. Optionally switch between local voice and GPT-Live. | Verify all five emblem states. Prove migration rollback, mode continuity and isolation between assistants. Deliver native memory inspection even if enhanced recall is deferred. Add relationship exploration only for qualified data. Verify continuity in both directions before offering Live. |
| 5 · Windows release | Inspect usage and failures, install, upgrade, recover and run alongside a game. | Statistics can start from 1. Release requires 1–3, dashboard, qualified default wake or explicit owner deferral, and manual qualification of every enabled path. Publish only after review. |
| 6 · Mac follow-up | Install a signed build on a real Mac and repeat supported workflows. | Follow Windows acceptance. Document gaps or disable unqualified features. |

Start with the smallest vertical path through gateway, journal and renderer. Investigate native browser composition before promising unrestricted overlap. A capability can be preview-only if explicitly labeled and approved. Do not silently drop a scoped requirement. The [tracker](https://github.com/DanielssonThomas/Atrium/milestones) owns tasks, dependencies, progress and forecasts.

## Review scenarios
*Functional demonstrations that distinguish useful work from simulation.*

1. **Project review.** From an authorized repository, show an issue and test result with revision and time. Bring forward a linked in-game screenshot, a new animal asset and a playable sample. Present the unresolved decision. Missing artifacts get a source-specific unavailable state. A planning card alone launches nothing. After explicit approval, track the actual run to settlement.
2. **Today.** Use the selected calendar account and local date zone. Show time blocks and the conflicting item. Speak the conflict and a short suggested action. Ask before changing a meeting. With no connection, show the connection route and no invented day.
3. **Close and return.** During narration, move a card and fully exit Atrium with one worker running and another operation awaiting approval. Observe the worker advance independently. Reopen without manual connection steps. Verify the moved card, original worker ID, any missed outcome and the pending decision. Account for expired decisions explicitly. Confirm no second dispatch and count each result once in Statistics.

## Activity review
*Open Activity to inspect day conflicts, GitHub evidence and independent board checks for the active assistant.*

**Today.** Use a profile with an existing Google Workspace grant limited to `calendar.readonly`. Choose **Check calendar account** to verify the primary calendar ID with Google, then **Read today** to request titles and times. The request covers local midnight to the next local midnight. The local view compares occupied blocks, skips cancelled events and marks truncated results. A separate button reads the first overlap and a suggestion through a selected local voice. No meeting changes are available. The snapshot clears after a minute, at midnight or on leaving Activity. Check the [calendar metadata](https://developers.google.com/workspace/calendar/api/v3/reference/calendars/get) and [event list](https://developers.google.com/workspace/calendar/api/v3/reference/events/list) contracts when changing this adapter.

**Project export.** From an authorized GitHub CLI session in PowerShell, substitute the owner, repository and PR below. Review the destination before saving a private export. Use a fresh file.

```powershell
$query = 'query($owner:String!,$repo:String!,$pr:Int!){  repository(owner:$owner,name:$repo) {   nameWithOwner   pullRequest(number:$pr){    number title updatedAt state headRefOid    closingIssuesReferences(first:12){totalCount nodes{number title state updatedAt repository{nameWithOwner}}}    commits(last:1){nodes{commit{oid statusCheckRollup{contexts(first:24){     totalCount nodes{__typename ... on CheckRun{name status conclusion completedAt startedAt}}    }}}}}   }  } }'
gh api graphql -f query=$query -f owner=OWNER -f repo=REPOSITORY -F pr=123 | Out-File -Encoding utf8 -NoClobber review.json
```

Open that JSON in Activity. The local snapshot must fit 128 KiB. Only the matching head commit supplies check runs, including their recorded times. Up to 12 linked issues and 24 check contexts are requested. Other context types or extra rows mean partial coverage. Treat the file as unverified, possibly stale evidence. No markup, commands, credentials or links are executed. Clearing or leaving the view drops the import.

**Decision and run.** Preview the fixed local Kanban continuity check. Dismissal launches nothing. Approval records an operation, time and optional head SHA in the profile’s check-board approval ledger. Only the board integrity check runs. The SHA is a reference and grants no project access. Reopen Activity for the latest run and its matching decision. Clean view keeps failures, approvals and cancellation visible. Inspect native pending conversation decisions in Hermes.
