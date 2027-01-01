# Planning index

Start with [owner decisions](plan.md#owner-decisions). Ranges are inclusive. Run `node tools/docs.mjs` to refresh.

## Workspace and motion

| Section | Lines | Purpose |
|---|---:|---|
| [Everyday use](canvas.md#everyday-use) | 3–10 | Open Memory, Settings or Statistics from the workspace in one navigation action. |
| [Surfaces and narration](canvas.md#surfaces-and-narration) | 12–22 | Independent content, durable layout and reversible attention. |
| [Browser placement](canvas.md#browser-placement) | 24–35 | Keep ordinary cards free to move even if live browsers need reserved space. |
| [Lotus and activity](canvas.md#lotus-and-activity) | 37–54 | Motion follows real input, work and output independently. |
| [Artwork review](canvas.md#artwork-review) | 56–61 | Preserve the approved design and motion while checking the actual rendered result. |
| [Emblem packages](canvas.md#emblem-packages) | 63–78 | Versioned creative assets, optional authoring and safe activation. |
| [Audio visualizer](canvas.md#audio-visualizer) | 80–93 | An optional effect on Idle that leaves the assistant available. |

## Delivery and qualification

| Section | Lines | Purpose |
|---|---:|---|
| [Stack choice](delivery.md#stack-choice) | 3–18 | Use Rust and Tauri 2 for the desktop host and Svelte 5 for the interface. |
| [Early Windows check](delivery.md#early-windows-check) | 20–28 | Use anchored browsers for implementation and complete performance qualification before milestone sign-off. |
| [Measurement plan](delivery.md#measurement-plan) | 30–46 | Approved initial performance budgets for the owner's Windows PC. |
| [Windows process sampling](delivery.md#windows-process-sampling) | 48–62 | Compare CPU and memory on the same timeline before interpreting frame or game results. |
| [Gaming benchmarks](delivery.md#gaming-benchmarks) | 64–92 | Measure the whole assistant beside a game as soon as each feature runs. |
| [Delivery practice](delivery.md#delivery-practice) | 94–103 | Keep changes isolated, checks fast and release evidence tied to the shipped build. |
| [Documentation lifecycle](delivery.md#documentation-lifecycle) | 105–110 | Keep stable guidance close to its owner and line references reproducible. |

## Svelte frontend guide

| Section | Lines | Purpose |
|---|---:|---|
| [Component ownership](frontend.md#component-ownership) | 3–36 | Find a component by feature, then identify its responsibility by its name. |
| [Svelte for Angular developers](frontend.md#svelte-for-angular-developers) | 38–50 | Translate familiar Angular patterns into small Svelte components. |
| [One change at a time](frontend.md#one-change-at-a-time) | 52–64 | Keep the change local when a feature grows. |
| [Review and checks](frontend.md#review-and-checks) | 66–80 | Enforce approved file sizes and dependencies while reviewing the purpose of each boundary. |
| [Automated enforcement](frontend.md#automated-enforcement) | 82–91 | Make the same frontend checks available locally and in Windows CI. |

## Memory and retrieval

| Section | Lines | Purpose |
|---|---:|---|
| [Truth and lifetime](memory.md#truth-and-lifetime) | 3–14 | Separate conversational context, durable facts and source material. |
| [Memory view](memory.md#memory-view) | 16–33 | See what the active assistant remembers, where it came from and what changed over time. |
| [Retrieval trial](memory.md#retrieval-trial) | 35–51 | Synthetic Windows measurements test evidence selection, not generated answers. |
| [Recall benchmark](memory.md#recall-benchmark) | 53–61 | Measure answers and relationship accuracy in real assistant conversations before promoting each layer. |
| [Promotion and maintenance](memory.md#promotion-and-maintenance) | 63–78 | Add complexity only for measured gains on held-out requests. |

## Release plan

| Section | Lines | Purpose |
|---|---:|---|
| [Owner decisions](plan.md#owner-decisions) | 3–24 | Approved choices and the checks still needed in the running app. |
| [Usable slices](plan.md#usable-slices) | 26–38 | User-visible exits and the critical path to Windows and Mac. |
| [Review scenarios](plan.md#review-scenarios) | 40–45 | Functional demonstrations that distinguish useful work from simulation. |
| [Activity review](plan.md#activity-review) | 47–61 | Open Activity to inspect day conflicts, GitHub evidence and independent board checks for the active assistant. |

## Windows recall comparison

| Section | Lines | Purpose |
|---|---:|---|
| [Decision](recall.md#decision) | 3–14 | Keep native session search enabled and defer new retrieval layers. |
| [Answer review](recall.md#answer-review) | 16–36 | Separate manual judgments on real replies from whether retrieval found the requested evidence. |
| [Method and costs](recall.md#method-and-costs) | 38–60 | Repeat the trial with isolated stores and one fixed model and evidence budget. |
| [Isolation and deletion](recall.md#isolation-and-deletion) | 62–69 | Check both directions across profile and context switches before and after restart. |

## Selective reuse

| Section | Lines | Purpose |
|---|---:|---|
| [Design and engineering precedents](reuse.md#design-and-engineering-precedents) | 3–17 | Retain demonstrated behavior, adapt the boundary and leave product-specific assumptions behind. |
| [Axiom qualification](reuse.md#axiom-qualification) | 19–28 | Consume the upstream native plugin and verify its effective version at each execution boundary. |
| [Worker verification](reuse.md#worker-verification) | 30–36 | Require fresh evidence from the actual worker before releasing any coding task. |
| [Axiom updates](reuse.md#axiom-updates) | 38–43 | Upgrade the upstream plugin independently of the desktop application. |
| [Coding route evidence](reuse.md#coding-route-evidence) | 45–61 | No coding route qualified for release in the Windows and WSL trials. |
| [Optional work and voice adapters](reuse.md#optional-work-and-voice-adapters) | 63–79 | Keep the native dispatch owner and local playback available independently. |

## Runtime contracts

| Section | Lines | Purpose |
|---|---:|---|
| [Ownership](runtime.md#ownership) | 3–15 | One assistant authority and a separate projection of what the user sees. |
| [Desktop lifecycle](runtime.md#desktop-lifecycle) | 17–32 | Attach automatically and preserve work across window closure, full exit and reconnection. |
| [Workspace protocol](runtime.md#workspace-protocol) | 34–59 | Keep requested layout, actual rendering and execution receipts distinct. |
| [Execution and recovery](runtime.md#execution-and-recovery) | 61–70 | Recover the original operation through retries, interruption and process loss. |
| [Activity and delegation](runtime.md#activity-and-delegation) | 72–91 | Normalize observable work and distinguish board creation from a running worker. |

## Setup, profiles and sessions

| Section | Lines | Purpose |
|---|---:|---|
| [Guided first run](setup.md#guided-first-run) | 3–10 | Automate discovery, approved provisioning and attachment without requiring a terminal. |
| [Identity packages](setup.md#identity-packages) | 12–21 | Keep presentation, personality and profile authority independently replaceable. |
| [Selective migration](setup.md#selective-migration) | 23–38 | Review exactly what will move before creating a private candidate, then verify it before activation. |
| [Switching modes and profiles](setup.md#switching-modes-and-profiles) | 40–51 | Change how one assistant responds while preserving its conversation, memory and work. |
| [Profile appearance](setup.md#profile-appearance) | 53–68 | Customize colors and finishes for one assistant or mode without changing its artwork or other profiles. |
| [Emblem size](setup.md#emblem-size) | 70–75 | Preview independent center and corner sizes against the current window. |
| [Routes and connections](setup.md#routes-and-connections) | 77–100 | Discover capabilities without treating configuration as authorization. |
| [Composer and continuity](setup.md#composer-and-continuity) | 102–125 | Preserve native commands, attachments and deliberate context boundaries. |

## Statistics

| Section | Lines | Purpose |
|---|---:|---|
| [Measurement rules](statistics.md#measurement-rules) | 3–24 | Collect lightweight local facts from the first real turn without inference. |
| [Views and access](statistics.md#views-and-access) | 26–56 | People and the assistant query the same scoped aggregates. |

## Voice and wake reliability

| Section | Lines | Purpose |
|---|---:|---|
| [Local audio path](voice.md#local-audio-path) | 3–18 | Keep the always-on path small, private and independently controllable. |
| [Resource preferences](voice.md#resource-preferences) | 20–37 | Choose how long local recognition and synthesis models stay loaded between turns. |
| [Speech benchmark](voice.md#speech-benchmark) | 39–52 | Choose recognition and synthesis engines on the target Windows PC before accepting local voice. |
| [Wake qualification](voice.md#wake-qualification) | 54–62 | Reproducible manual trials with proposed go or no-go thresholds. |
| [Cloud dialogue](voice.md#cloud-dialogue) | 64–78 | Natural interruption with one conversation and one work owner. |
| [Switching voice](voice.md#switching-voice) | 80–94 | Keep one conversation and all accepted work when the audio path changes. |
| [Spend boundary](voice.md#spend-boundary) | 96–115 | Prevent idle billing and keep paid routes opt-in. |
| [Automatic local return](voice.md#automatic-local-return) | 117–123 | Keep the current turn and ongoing work intact when the first limit takes effect. |

## Windows preview

| Section | Lines | Purpose |
|---|---:|---|
| [Offline maintenance](windows.md#offline-maintenance) | 3–31 | Manage one trusted Windows x64 preview and one previous package under the current account. |
| [Candidate review](windows.md#candidate-review) | 33–45 | Keep release decisions tied to the exact installed executable and the enabled feature set. |
