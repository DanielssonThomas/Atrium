# Delivery and qualification

## Stack choice
*Use Rust and Tauri 2 for the desktop host and Svelte 5 for the interface.*

Svelte 5 with TypeScript is approved for the frontend. Follow the [frontend guide](frontend.md#component-ownership) for component boundaries and review. Angular remains a reference for design practice. No second frontend implementation is planned.

| Candidate | Strengths | Costs and qualification |
|---|---|---|
| Rust / Tauri 2 / Svelte 5 | Narrow native boundary, [system webviews](https://v2.tauri.app/reference/webview-versions/), compiler-driven components, [accessibility diagnostics](https://svelte.dev/docs/svelte/compiler-warnings) and [Vitest support](https://svelte.dev/docs/svelte/testing). | Approved stack. Requires Rust expertise. Browser behavior varies across OS releases. |
| Rust / Tauri 2 / Angular | Existing team patterns, typed components and services, familiar tooling and [new CLI Vitest default](https://angular.dev/guide/testing). Same native integration. | Considered and declined. Svelte offers direct component composition with fewer framework conventions. Both share the same host risk. |
| Electron / Svelte 5 | Bundled Chromium, consistent engine and native WebContentsView controls. | Considered and declined. Reopening the host decision requires owner review, a measured reason and a fresh [security assessment](https://www.electronjs.org/docs/latest/tutorial/security). |

The [Windows lab](../README.md#run-the-layout-lab) uses Tauri [WebviewBuilder](https://docs.rs/tauri/latest/tauri/webview/struct.WebviewBuilder.html) with the unstable feature. Keep child webview creation, native bounds, focus and disposal in one platform adapter. Qualify each OS independently.

Use a small token set, accessible atoms, composed controls and typed surface renderers. Keep layout, cues and content separate. Use transform and opacity for cards and evaluate WebGL instanced petals against CSS 3D registered planes for depth, alpha and frame cost. Keep a static fallback on graphics loss. Stop hidden animation and [suspend eligible WebView2 content](https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/performance). Preserve active media, pending forms and user-selected exceptions.

Use [capabilities](https://v2.tauri.app/security/capabilities/) for trusted windows only. No native IPC for remote origins. Restrict navigation, redirects, downloads, popups and device access, isolate cookies by profile and apply a restrictive application CSP. Require scoped grants for local files and separate approval for OS actions. Refuse untrusted content as authority. Keep secrets in native stores and out of renderer state, logs and support exports.

## Early Windows check
*Use anchored browsers for implementation and complete performance qualification before milestone sign-off.*

After implementation approval, [issue 2](https://github.com/DanielssonThomas/Atrium/issues/2) is the first Windows task. Use a minimal release build without Hermes, model inference or paid services. Exercise real WebView2 children manually with two controlled, unprivileged pages containing a text field and a scroll target, plus ordinary Svelte cards and trusted controls. Record build, OS, WebView2 version, viewport, DPI and observations.

1. **Try live overlap first.** Partially overlap both browsers and move a local card across their shared edge. Reverse stacking and verify visible pixels, clipping, click target, wheel, Tab, text input and focus agree. Test resize, display scaling, zoom, keyboard navigation, screen reader, hide/restore and full-canvas return. Confirm Stop and approvals stay reachable and web content has no privileged IPC.
2. **Qualify [anchored expansion](canvas.md#browser-placement).** Reuse the same pages and interaction sequence. Grow one browser during narration, interrupt halfway, shrink it and restore the workspace. Repeat at a narrow width. Verify zero browser collisions, preserved input and scroll state, correct focus and intact user edits. Record which native workarounds this avoids.
3. **Measure immediately.** Use the [measurement plan](#measurement-plan) for the applicable subset. Compare an empty shell, two visible browsers, repeated focus and resize, then hidden and minimized views. Record cold and warm frame intervals, stalls, CPU, private memory, GPU and a matched background game run. Report the two-view increment separately from the empty-shell budget. Repeat for each candidate exercised. Defer only scenarios requiring features that do not exist yet.
4. **Record the decision.** The owner chose anchored expansion after native overlap obscured the local card. Keep overlap as a lab comparison. Qualification still requires the safety, timing, resource and gaming checks. The owner deferred sustained and gaming benchmarks to a quiet test window. Continue implementation with short checks and leave the limits unchanged. Do not change host or relax isolation. Repeat with product surfaces in issue 16 and the full process tree in issue 35.

## Measurement plan
*Approved initial performance budgets for the owner's Windows PC.*

Build equivalent release-mode scenes on the same PC. Record OS, CPU/GPU, RAM, display/DPI, driver, runtime, power mode and build ID. Repeat three cold launches and three warm runs, stabilize 60 s and sample 10 minutes per steady state. Compare app closed, prepared runtime alone, idle visible, minimized, wake-only, music, six cards, seven cards, two webviews, local STT/TTS and local model execution. Repeat the same game scene with and without Atrium. Include first assembly after startup, resize and device loss plus 30 reversals.

Capture system-wide process activity, including short-lived helpers and services outside the desktop process tree. Identify each process by PID and start time. Count the shell, WebView2 processes, Hermes gateway, workers, connectors, audio services, detector and local inference servers once each. Show shared services separately with their before and after deltas. Reconcile attributed use to machine totals. Report unrelated background load and unexplained changes separately. Keep raw traces, process names from unrelated apps and machine identifiers private.

Use Windows Performance Recorder, GPU engine counters and present timing where available. Report private working set, dedicated and shared GPU memory, CPU time divided by wall time in core equivalents, busiest GPU engine, frame intervals, wake latency and game 1% lows. Record sampling gaps and run variance. Apply component limits to the stated component and the gaming limit to the combined configuration. Disconnect interactive inspection before steady-state sampling and repeat a control with it attached. Record foreground and visibility changes. For transitions, distinguish animation callbacks, native geometry updates and displayed frames. Report swapchain continuity, drops and attribution gaps.

| Scenario | Initial gate |
|---|---|
| Minimized shell, detector off | ≤0.01 CPU core average, ≤180 MiB private working set, no continuous render loop or paid connection |
| Visible idle canvas alone | ≤0.05 core average, ≤300 MiB private working set and ≤3% busiest GPU engine on the reference host |
| Local detector increment | ≤0.03 core, ≤150 MiB private memory, no persistent GPU model |
| Music increment | ≤0.02 core active, no analysis callbacks when off |
| 60 Hz transition | p95 frame interval ≤20 ms, no first-use stall over 50 ms, restored state on interruption |
| Game with background assistant | ≤3% reduction in median repeated 1% low FPS versus matched baseline, include uncertainty and repeat if within noise |

## Windows process sampling
*Compare CPU and memory on the same timeline before interpreting frame or game results.*

Use PowerShell 7 on the test PC. In a separate shell, pass the verified live PIDs for this run to `tools/gaming/sample.ps1`. Replace the example numbers. Leave the installer, application and game outside the sampler process tree.

```powershell
$roots = @{ desktop = 1234; gateway = 3456; worker = @(4567, 5678); shared = 6789 }
./tools/gaming/sample.ps1 -Roots $roots -Seconds 10 -Intervals 3 -Gpu
```

This example is a short check. For a closed baseline omit `-Roots`. Add independent `connector`, `audio`, `detector` and `inference` roots as applicable. Tag shared services as `shared` and compare their deltas separately. Use the same switches, interval count and sampling period in both conditions. Collect multiple runs and compare their spread. The pause between snapshots excludes collection time, so use reported elapsed seconds. GPU collection adds measurable overhead. Keep hardware, enabled features, scene, inspection state and process evidence with the private run record.

The `tools/gaming/attribution.mjs` reducer binds each initial root by PID and creation time, tracks descendants, and places children of a nested root under that role only. It splits WebView2 out of the desktop. `ownedCores` summarizes observed CPU seconds per second for assigned components, with a duration-weighted mean and interval range. Count each role once. Keep `shared` and `sampler` separate. `other` includes all unmatched processes, possibly missing helpers. `residualCores` is system busy time less all observed roles, including those three. Signed differences can reflect counter skew and short lifetimes.

Memory and GPU values are endpoint samples. Compare private working sets and observed dedicated and shared GPU bytes separately. The busiest engine is the highest combined utilization percentage across observed processes on one physical engine. Check per-role process counts against each counter's coverage. A null result is unavailable. CPU and GPU subtotals can be partial. Check missing identities, unassigned roles, root loss, arrivals, departures and counter gaps before drawing conclusions. A single processor group is required for system totals. Polling misses processes born and retired between samples. Confirm with private system traces and keep unresolved attribution inconclusive. The sampler does not measure displayed frames or qualify a release.

## Gaming benchmarks
*Measure the whole assistant beside a game as soon as each feature runs.*

Use a repeatable demanding game scene on the owner's actual PC. Fix the game build, save or replay, resolution, quality, frame cap, display, driver, power settings and measurement tools. Hold unrelated background activity steady. Warm the scene before timing. Use the same input sequence for each comparison. Measure cold-start spikes separately.

| First check | Comparison |
|---|---|
| Milestone 1 · Issue 2 | Before signing off the first milestone, compare game alone, minimized shell, visible shell, two active webviews and hidden views. Repeat for each layout tested. |
| Milestone 1 · Issues 3 and 5 | Add the independent runtime alone, then the attached desktop, a local turn, cold lotus assembly and idle animation. Measure again after fully exiting the desktop while work continues. |
| Milestone 2 · Issues 13 and 40 | Compare voice off, wake alone and the [speech matrix](voice.md#speech-benchmark) with the actual microphone. Record isolated model and detector costs, then measure all six combined settings before selecting defaults. |
| Milestone 5 · Issue 35 | Repeat on the release candidate with the selected engines, real surfaces, workers and other enabled background features. Compare against both a fresh game-only baseline and the earlier results. |

Use at least three matched pairs per configuration, alternating which condition runs first. Obtain a clean game-only baseline before starting assistant services. A closed window with Hermes still running is a separate condition. Never stop active user work to create a baseline. If a clean comparison is unavailable, record the gap and defer the verdict.

For each run, calculate 1% low FPS as 1,000 divided by the mean duration in milliseconds of the slowest 1% of game frames. Use the same capture method throughout. Report each pair, the median for each condition, spread, p95/p99 frame times and stutters. Compute percentage loss as 100 × (1 − median with assistant / median game alone). Evaluate the 3% limit separately for each configuration. Repeat borderline or noisy comparisons and report unresolved results as inconclusive.

Keep the process breakdown alongside each result. A passing shell measurement cannot qualify a combined setup. Investigate failures, optimize and retest the same workload before enabling the affected configuration. Changing an approved limit requires owner review.

For private PresentMon captures use `--v1_metrics` and select the game process by PID. Check the main swapchain and confirm coverage of short-lived processes independently. Keep a separate JSON manifest outside the checkout for each layout and condition. Run `node tools/gaming/score.mjs path/to/rounds.json`. The top-level `pairs` array needs at least three entries in alternating order. Each entry has this shape.

```json
{
  "order": ["baseline", "condition"],
  "baseline": { "file": "alone.csv", "processId": 1234, "swapchain": "0xab" },
  "condition": { "file": "visible.csv", "processId": 5678, "swapchain": "0xcd" }
}
```

Use distinct captures for every run. The scorer excludes the first interval and requires 600 seconds of contiguous data. Treat its half-point margin around 3% as a screening aid. Repeat any uncertain or noisy result. The operator verifies the scene, order, independence, system load and actual process identities.

## Delivery practice
*Keep changes isolated, checks fast and release evidence tied to the shipped build.*

After approval, use a clean issue branch or separate worktree from a recorded base. Define owned files and shared-contract owner. Read the relevant index sections first. Keep unrelated work untouched. Submit a scoped PR with observed checks, meaningful manual results, limitations and docs changes. Remove temporary fixtures, stop owned processes and remove only clean task worktrees after integration. Keep progress in issues. Forecasts are low-confidence estimates of total input plus output. Count distinct receipts including retries, preserving missing or partial usage.

Initial application tests are unit tests only. Run [frontend enforcement](frontend.md#automated-enforcement) alongside native Rust tests. Resolve every [size review](frontend.md#review-and-checks) before merge and review new boundaries even when files are short. Use small fixtures, fake clocks and fake adapters. Exercise replay and ordering, stale permissions, unsupported media, interrupted focus, session rollback, billing deduplication and missing values. Add a focused regression before a repair. No provider, network, browser, desktop, screenshot, integration or end-to-end automation. Investigate flakes without retries. Manual qualification remains separate.

Use one [standard hosted Actions](https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax) workflow for locked installs and the same verification as the Windows lab. Cache by OS, toolchain and lock digest. Cancel superseded PR runs. Use read-only permissions, no secrets, paid runners or routine artifact uploads. Windows first. Add macOS only when actively targeted.

Prefer shared Node or Rust tooling. A developer preflight reports missing Rust, Windows build tools, WebView2, selected JS toolchain or Apple SDK with fixes. Ordinary users get a [Windows installer](https://v2.tauri.app/distribute/windows-installer/) with checked WebView2 provisioning, explicit offline path and signed update verification. On a clean standard-user account test install, denied permissions, offline repair, upgrade, rollback and uninstall preserving user data. Check keyboard, screen reader, reduced motion, scale, wake, real receipts and resource gates. Later repeat on actual Mac hardware with WKWebView, microphone and audio consent, Keychain, architecture-specific dependencies, [signing and notarization](https://v2.tauri.app/distribute/sign/macos/), VoiceOver and Instruments.

## Documentation lifecycle
*Keep stable guidance close to its owner and line references reproducible.*

Start at [INDEX](INDEX.md). Retrieve the indicated inclusive lines with `sed -n 'START,ENDp' docs/topic.md` or an editor. Keep one subject per file. Use a short unique level-two heading of letters, digits and spaces followed by one italic summary line. Keep heading text stable. A new folder earns its own index when readers would routinely skip the group.

Run `node tools/docs.mjs` after edits and `node tools/docs.mjs --check` before review. Optional pre-commit hooks can run that same check. CI verifies generated ranges and local Markdown links in this layout. A reviewer must still verify claims, external sources, behavior, migration instructions and release notes. Consolidate obsolete guidance in the same PR. Keep transient progress, private logs and account evidence out of these files.
