# Voice and wake reliability

## Local audio path
*Keep the always-on path small, private and independently controllable.*

Default to text and manual activation. Offer push-to-talk, a clickable emblem and a visible mute. After opt-in, use one local capture stream with selected device ID, level test, echo suppression, bounded RAM pre-roll and lightweight CPU keyword spotting. VAD identifies speech regions and endpoints with padding for quiet starts. Voice activity alone cannot wake the assistant. Flush buffers on mute, loss, logout and profile switch. No retained audio by default. If unplugged, stop and show device lost. Resume only on the chosen device under user policy. Never switch silently to another microphone.

| Candidate | Reason to test | Failure to watch |
|---|---|---|
| [sherpa-onnx KWS](https://k2-fsa.github.io/sherpa/onnx/kws/index.html) with phrase-specific tokens and phonetic alternatives | Configurable score and threshold, CPU streaming, adaptable names. Start here. | A short name can be acoustically indistinguishable from ordinary speech. Compare individual models before adding an ensemble. |
| [openWakeWord](https://github.com/dscripka/openWakeWord) or calibrated second-stage verification | Independent acoustic score may reduce false triggers. Windows ONNX path. | Needs appropriate training data. Bundled pretrained models carry noncommercial terms. Review code, weights and training rights separately. |
| VAD then limited recognition, or [Parakeet](https://huggingface.co/nvidia/parakeet-tdt-0.6b-v3) transcript gate | Compare confusion and latency against prior transcription and alias handling. Evaluate short ambiguous clips only. | Punctuation, letters and recognition normalization can create false matches. Avoid constant full ASR, GPU or cloud sessions. |

Prefer the active assistant's standalone name. Check it acoustically on device, adding a lightweight second check for uncertain matches only if measurements justify it. Start full transcription only after activation. A wake opens visible local listening and grants no permission to dispatch work or start a paid session. Keep manual activation available at all times.

Offer optional guided calibration with five spoken examples. Let the user skip, preview, redo or delete it. Keep derived settings local to the profile and microphone, discard raw audio and clear active settings on profile or device changes. Keep calibration and tuning examples out of acceptance trials. If a standalone name fails, offer manual activation or a separately tested longer phrase such as “Hey Atrium”. Never switch phrases silently.

Local voice includes microphone selection, manual activation, speech detection, editable captions, synthesis, interruption and text fallback. Speech engine selection awaits the [speech benchmark](#speech-benchmark). Keep text and captions usable during failures. The [adapter review](reuse.md#optional-work-and-voice-adapters) defers Vox. A future adapter could advertise synthesis, generated voices, independently controlled pitch, prosody and supported expression cues. Do not infer private emotions or intent. Voice selection and narration remain in Atrium.

## Resource preferences
*Choose how long local recognition and synthesis models stay loaded between turns.*

In **Settings → Voice → Resource use**, offer the three approved preferences below. Store the choice and last valid Balanced timeout locally per device. Keep them separate from assistant personality modes and voice selection. Show the effective state of each engine, including loading, ready, in use, released or unavailable.

| Preference | When to load | When to release |
|---|---|---|
| Efficient | Load the needed engine on demand. | Release each engine as soon as its last active operation finishes. |
| Balanced (default) | Load on first use and reuse during conversation. | Release idle speech models after the configured inactivity interval. |
| Responsive | Prepare selected local engines when local voice is enabled. | Keep ready between turns until voice is disabled, the engine changes or Atrium exits. Show the measured memory cost. |

**Balanced timeout.** Accept a positive duration in seconds or minutes with validation and a reset control. Two minutes is a proposed starting value for testing. Start the monotonic timer after the last active local capture, transcription, synthesis or playback finishes. A new deliberate voice interaction cancels the pending release and starts a fresh interval after it finishes. Passive detection, ambient noise, text input and worker events never extend it. A long-running Hermes task can finish after release. Reload on demand if a spoken result is requested.

Recalculate from the last activity when the timeout changes. If already overdue, release only idle engines. Retain the setting across preference switches and restarts. Apply mode or engine changes at safe boundaries. Prevent an expired timer from unloading a new or busy instance. On resume, check elapsed inactivity before reuse. When a release fails, show the actual state and a recovery action. Never claim memory was reclaimed based on the timer alone.

Keeping weights ready grants no microphone access. In all three preferences preserve mute and device controls, keep optional wake detection independent, and prohibit continuous idle transcription, generation, GPU inference or paid connections. Release desktop-owned resources on exit without interrupting Hermes. A local timeout cannot extend a [cloud session](#spend-boundary).

**Memory shown in Settings.** The Windows preview reports the change in desktop private commit across a fresh recognizer load. Other desktop allocations can affect this number. It excludes the separate WebView2 processes and OS speech services. A cached model without a fresh measurement is marked unavailable. Confirmed release means the desktop dropped its model handle. Check process counters separately for memory reclamation.

## Speech benchmark
*Choose recognition and synthesis engines on the target Windows PC before accepting local voice.*

Run manually in milestone 2 on the owner's actual PC with a release build. Keep speech samples, raw traces and machine identifiers private. Use consented, local-only recordings or live repetitions. Never use a cloud provider for scoring. Record model revision, weights, quantization, engine build, threads, acceleration, device, model load state and sample count. Record unavailable combinations explicitly.

1. **Recognition.** Compare CPU Parakeet against a quantized Whisper model via [whisper.cpp](https://github.com/ggml-org/whisper.cpp). Start with identical audio for each engine. Use 30 labeled utterances split evenly across short commands, names and numbers, and conversational requests. Repeat under quiet and game-audio conditions. Report word error rate, exact command and name accuracy, clipped starts and time from speech end to final transcript. Verify the selected microphone live as a separate step.
2. **Synthesis.** Compare [Kokoro](https://huggingface.co/hexgrad/Kokoro-82M) with an installed offline Windows voice on the same ten short and long replies. Hold the output device and volume fixed. Measure first audible sample, generation time per second of audio, interruption delay and glitches. Record listener preference and mispronunciations separately from timing.
3. **Residency.** For every candidate exercise Efficient, Balanced and Responsive. Record cold launch, first request and repeated requests separately, including preload costs. For Balanced try 30 seconds, two minutes and five minutes. Check just before and after each expiry, pause during an active turn and resume after sleep. Observe actual unload, memory reclaimed and next-turn delay. Compare equal pauses in the other modes. Identify OS-managed caching separately.
4. **Game impact.** Apply the [gaming benchmarks](delivery.md#gaming-benchmarks) to each candidate with wake off. Measure the detector alone as soon as it runs. For each finalist pair, run Efficient, Balanced and Responsive with wake off and on, giving six configurations. Use the same microphone, utterances, local reply text and game sequence. Include passive listening, first request, sustained turns, equal idle gaps and the next request. Verify immediate release, Balanced expiry and Responsive retention from actual resource use. Record loading spikes, false wakes, time to first audio and game frame times. Keep all six results separate.
5. **Selection.** Report cold samples individually and warm median and p95 over at least 30 trials per measured latency, with failed trials listed. Eliminate routes with privacy, compatibility, licensing or resource failures. Compare accuracy and listener quality before trading memory against responsiveness. Document the selected engines, timeout recommendation and regressions for owner review. Keep Balanced the default. Do not infer a winner from another product's results.

Use deterministic unit tests with fake clocks and engine doubles for timer races and persistence. Real microphone, audio quality, resource recovery and gameplay require manual evidence on this PC.

**Windows screening decision ([#45](https://github.com/DanielssonThomas/Atrium/issues/45)).** Keep the current recognizer, offline Windows playback and two-minute Balanced default provisional. Preserve user overrides. In an isolated CPU comparison on the target PC, both Parakeet TDT 0.6B v3 int8 and Whisper Tiny English Q5_1 matched ten synthetic commands. Parakeet had lower warm latency and higher cold load cost. Keep it as a candidate for live testing. Windows speech generated ten example replies faster than Kokoro in memory. Keep listener preference and physical interruption timing open. These alternatives were tested outside the shipped engine list. The measurements and outstanding release gates are in #45.

## Wake qualification
*Reproducible manual trials with proposed go or no-go thresholds.*

In milestone 2, test Atrium, the owner's short profile name and a custom name separately. Require live speech from the owner through their everyday microphone on the target Windows PC. A second microphone provides a separate compatibility comparison. Never pool devices, names or calibration states. Keep gain, placement, background levels and randomized trial order reproducible across detectors. Record device, build, model, threshold, power mode and failures privately. Do not upload audio.

1. **Intended wakes.** Run each name uncalibrated, then with optional calibration using fresh utterances. For each run, use two distances (0.4 and 2 m) × three conditions (quiet, room noise with conversation, music through speakers) × five deliveries (ordinary, soft, fast, changed stress, embedded in a request) × two repetitions. That gives 60 attempts on the primary microphone alone. Add ten repeated pairs within a turn and ten after rearming.
2. **False wakes.** Test 100 negatives per run, 20 each for similar words, initials or numbers, incidental mentions, speaker playback and unrelated requests including inactive names. Include atria, stadium, spelled letters, game dialogue and the assistant's own voice. Distribute confusable speech across all three conditions. Count identical-sounding speech separately. An acoustic match alone cannot establish intent. Screen each candidate for two hours of mixed use and run a private 24-hour trial for each configuration proposed for use. Log exposure by condition.
3. **Results.** Report misses and false activations by condition, distance and negative category. Include false wakes per hour, p50/p95 phrase-end to visible listening, clipped commands, missing samples, duplicates, CPU as a fraction of one core, private memory, GPU and battery impact. Proposed gates per run are at least 57/60 correct, zero scripted near-miss activations, at most one false wake in 24 hours, p95 ≤ 500 ms on detections and zero duplicate dispatches. Review the worst condition separately. No passing result transfers to a failed configuration.
4. **Recovery.** Verify calibration skip, reset and deletion, profile changes, hardware mute, unplug and return, default-device changes, sleep, interruption, correction and cloud loss. Require no buffered upload after mute, no stray wake on resume and zero unauthorized actions. Apply [resource targets](delivery.md#measurement-plan).

## Cloud dialogue
*Natural interruption with one conversation and one work owner.*

**Available today.** Open Settings → Voice & wake → Local rehearsal, choose a model preference for the current profile and start explicitly. Try simulated dialogue, interrupt it or delegate the fixed sample and return to local while it completes. Statistics shows the shared example budget. The native broker reserves a fictional $0.02 per connection or task and settles one quarter on connection closure or half on task receipt. These records survive reloads and usage clearing. No microphone, account, network or real Hermes request participates in this rehearsal.

**Release gate.** The following describes the intended live route. Paid transport remains disabled pending explicit trial approval, verified pricing and enforceable precharge bounds. Test the actual audio, caption alignment, provider receipts and Hermes continuity separately before enabling it.

[GPT-Live](https://developers.openai.com/api/docs/guides/live) can listen while speaking. Use [client delegation](https://developers.openai.com/api/docs/guides/live-delegation) to the same Hermes profile. Managed Responses delegation would introduce another path for reasoning and tools. Keep [voice and reasoning controls](setup.md#routes-and-connections) independent. GPT-Live receives audio even when Hermes reasons locally. Keep cloud voice off by default and unavailable in local-only mode.

1. With consent and a valid deliberate local trigger, open only the selected audio route. Use an ephemeral client credential where supported with long-lived authority outside the renderer. Show microphone, destination and timer. Disable video. Keep voice personality aligned with the selected profile.
2. Stream provisional captions, align confirmed utterances with offsets and let the user correct ambiguous names before dispatch. `session.delegation.created` carries metadata and ID without task text. Bind the Live session and delegation ID to one local operation, tracking transcript revisions on that operation. Acknowledge promptly with the documented empty `session.thinking.append` event. Supply only necessary confirmed context to Hermes. Keep an ordered turn map and persist final conversational content once. Suppress duplicate transcript echoes.
3. Allow follow-up dialogue while work continues. Distinguish progress from final receipts. Return verified speakable updates via `session.commentary.append` for that ID, with short factual background updates where appropriate. Never treat a spoken paraphrase as the record. Barge-in stops playback and cues and preserves the heard boundary. Explicit cancellation goes to the work owner. Corrections after dispatch require reconciliation.
4. Close cloud transport and capture on Stop, mute, disconnect or a [limit](#spend-boundary). At a cutoff, automatically return to local voice. Stop and mute always take precedence over capture. Check settlement and recover work using the journal. Never redial or reissue a paid request merely to restore a card. Require a deliberate new trigger to reopen.

[Realtime](https://developers.openai.com/api/docs/guides/realtime) is the alternative for event-driven speech, turn detection and application tool handling. [Transcription](https://developers.openai.com/api/docs/guides/speech-to-text) with local or [API synthesis](https://developers.openai.com/api/docs/guides/text-to-speech) enables text review and independent stages at additional turn latency. Discover supported built-in voices per selected model. Custom voices require eligibility, matching sample and authorized consent recording. Disclose generated speech. No voice enrollment during planning.

## Switching voice
*Keep one conversation and all accepted work when the audio path changes.*

The voice selector changes input and playback only. Preserve the Hermes profile, session, conversation order, memory, draft, pending decisions and original operation IDs. A Live connection has a shorter lifetime than the conversation. Use a new audio generation on every switch so late captions, audio and delegation events cannot start a second turn. Continue reconciling backend receipts and usage from the old generation.

| Transition | Required behavior |
|---|---|
| Local to Live | Check consent, capability and budget before opening. Never send earlier microphone buffers. Restore only permitted context needed for the next reply, including relevant confirmed turns and verified task status. Use general session context for earlier work. Never reuse a previous connection's delegation ID. Keep private history, raw tool results and credentials out. If context is restricted, say what is missing and offer local continuation. |
| Live to local | Stop cloud audio transmission immediately, close the connection and check settlement. Stop old playback at the heard boundary. Keep text usable while local models load. A task finishing later updates its existing turn once, even if Live has closed. Never redial to announce a result. |
| Mid-utterance or uncertain admission | Retain unsubmitted text as an editable draft. Flag incomplete speech for clarification. Check the original receipt for any possibly submitted turn and block replay while unknown. A switch cannot grant, dismiss or renew an approval. |
| Failed switch or network loss | Show the actual state. Keep text and available local controls usable, preserve the session and offer explicit recovery. Never leave paid capture running to mask a failed switch. |

Keep confirmed dialogue in order, including exchanges handled entirely by Live. Link spoken summaries to the original result. Verify that Hermes can receive relevant conversational context without executing it as a new request. If native history cannot accept a dialogue-only exchange, retain its confirmed transcript as a scoped annotation on the same conversation and include it once as context on the next deliberate request. Never fabricate a tool receipt or insert a second assistant answer.

**Manual qualification.** In both directions, ask a follow-up that depends on a detail from before the switch. Repeat with an active run, pending approval, partial transcript, lost acknowledgment and result arriving during transition. Verify one ordered history, unchanged native IDs and approval authority, one side effect and one recorded result. Change each model independently, restart and verify the saved choices without reopening paid audio. Require separate authorization for live trials.

## Spend boundary
*Prevent idle billing and keep paid routes opt-in.*

Eligible [subscription benefits](https://help.openai.com/en/articles/20001626-api-credits-benefit-for-eligible-chatgpt-subscriptions) fund a linked API organization. Check actual grant, expiry, project access and model limits independently. This does not extend signed-in Codex allowance. Purchased credits may be consumed after promotional credit. Never represent a shared balance as an Atrium budget.

In **Settings → Voice → Cloud limits**, expose every limit and the warning threshold. Start with cloud voice off. Enabling it allows deliberate starts only. Show the microphone destination, elapsed time and remaining allowance while active. A wake alone cannot authorize paid capture. Automatic paid reconnection stays off.

| Configurable setting | Approved default | Effect |
|---|---|---|
| Inactivity timeout | 15 seconds | End Live after silence since connection or the end of actual dialogue. Background noise, worker events and waiting for results never reset it. |
| Session duration | 5 minutes | Count all connected time, including speech and standby. |
| Daily spending limit | USD 1 | Stop when today's remaining budget cannot safely cover the next charge. |
| Monthly spending limit | USD 20 | Apply concurrently with the daily limit. A new day cannot restore an exhausted monthly budget. |
| Spending warning | 80% | Warn once per budget period when either threshold is crossed. A warning alone keeps the conversation on Live. |

Validate positive durations, nonnegative amounts and a warning percentage between 0 and 100 exclusive. Zero budget blocks paid starts. Save edits across launches, support reset to defaults and recheck active use immediately. Shortening a limit below current use triggers the same cutoff. Raising limits, resetting preferences or entering a new period never starts a session or erases charges.

**Accounting.** The broker enforces one budget across windows and profiles on this installation. Count Live audio and [standby](https://developers.openai.com/api/docs/pricing#gpt-live) plus paid reasoning and tools initiated through Live. Keep category totals distinct. Use monotonic elapsed time for durations and a saved local time zone for calendar days and months. Persist reservations across restarts. Split charges at period boundaries and prevent clock changes from granting a second allowance.

Before admission, atomically reserve a conservative upper bound against both budgets, including connection shutdown time and any delegated work through completion. Keep accepted work funded after voice closes. If prices, exposure or outstanding usage cannot be bounded, stay local and explain why. Reconcile each reservation once against receipts. Show estimated, reserved and settled amounts separately in [Statistics](statistics.md#views-and-access). These controls cannot cap activity in other apps or installations.

## Automatic local return
*Keep the current turn and ongoing work intact when the first limit takes effect.*

1. Stop cloud transmission immediately and close Live once, even when limits coincide. Select local voice automatically using the saved local engines and resource preference. Show the reason, effective route and applicable reset time. Continue settlement independently. Never wait for billing confirmation before switching.
2. Follow the [voice switching contract](#switching-voice). Preserve the Hermes session, accepted model, pending approvals and task IDs. Never cancel, repeat or reroute accepted work. Continue confirmed speech locally from the last reliably heard boundary. If the boundary is uncertain, show the remaining text and offer replay. Preserve incomplete input as an unsent draft and let the user finish locally.
3. Keep text and captions usable during a cold load or device failure. Respect mute, Stop and microphone consent. Idle expiry returns to local readiness without starting a fresh recording. Never silently substitute another paid service. A local voice switch leaves the separately selected reasoning provider visible and requires its own valid authorization for new paid work.
4. Unit-test each boundary with fake clocks and receipts, including concurrent reservations, warning crossings, live edits, restart, calendar rollover and delayed settlement. After separate trial approval, manually force each cutoff with reduced limits. Check a follow-up that depends on prior dialogue, an active worker and a pending decision. Verify closed cloud audio, local response, the same native IDs, one result and no automatic redial. Repeat during speech, with local engines unloaded and while muted.
