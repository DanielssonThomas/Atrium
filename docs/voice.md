# Voice and wake reliability

## Local audio path
*Keep the always-on path small, private and independently controllable.*

Default to text and manual activation. Offer push-to-talk, a clickable emblem and a visible mute. After opt-in, use one local capture stream with selected device ID, level test, echo suppression, bounded RAM pre-roll and lightweight CPU keyword spotting. VAD identifies speech regions and endpoints with padding for quiet starts. Voice activity alone cannot wake the assistant. Flush buffers on mute, loss, logout and profile switch. No retained audio by default. If unplugged, stop and show device lost. Resume only on the chosen device under user policy. Never switch silently to another microphone.

| Candidate | Reason to test | Failure to watch |
|---|---|---|
| [sherpa-onnx KWS](https://k2-fsa.github.io/sherpa/onnx/kws/index.html) with phrase-specific tokens and phonetic alternatives | Configurable score and threshold, CPU streaming, adaptable names. Start here. | A short name can be acoustically indistinguishable from ordinary speech. Compare individual models before adding an ensemble. |
| [openWakeWord](https://github.com/dscripka/openWakeWord) or calibrated second-stage verification | Independent acoustic score may reduce false triggers. Windows ONNX path. | Needs appropriate training data. Bundled pretrained models carry noncommercial terms. Review code, weights and training rights separately. |
| VAD then limited recognition, or [Parakeet](https://huggingface.co/nvidia/parakeet-tdt-0.6b-v3) transcript gate | Compare confusion and latency against prior transcription and alias handling. Evaluate short ambiguous clips only. | Punctuation, letters and recognition normalization can create false matches. Avoid constant full ASR, GPU or cloud sessions. |

For a difficult name prefer a distinctive two-word phrase. Offer short guided calibration with five examples plus near misses kept outside the test set. Preview the selected phrase and let the user reset it. Never authorize work from a wake. Preserve manual activation even when detection is disabled.

After activation compare local CPU Parakeet with quantized [whisper.cpp](https://github.com/ggml-org/whisper.cpp) for command accuracy, proper names, language, startup and game impact. Compare [Kokoro](https://huggingface.co/hexgrad/Kokoro-82M) with installed OS speech for intelligibility, latency and eligible voice distribution. Lazy-load, bound the warm interval and release resources. Keep text and captions usable during failures. Optional Vox can advertise synthesis, generated voices, independently controlled pitch, prosody and supported expression cues. Do not infer private emotions or intent. Voice selection and narration remain in Atrium.

## Wake qualification
*Reproducible manual trials with proposed go or no-go thresholds.*

Use the same speaker, gain, device placement, phrase order seed and replay levels for each candidate. Test Atrium, a short two-syllable profile name and a user-defined phrase separately. Preserve failures, device, model revision, threshold and power mode in the private record. Do not upload recordings.

- For each phrase, run two microphones × two distances (0.4 and 2 m) × quiet, background conversation and music × five deliveries (ordinary, soft, fast, changed stress, embedded in a request). That is 60 intended wakes per phrase. Add ten repeated pairs inside a single active turn and ten after rearming.
- Per phrase test 100 negative clips split equally across similar words, initials or numbers, the name in incidental conversation, assistant playback and unrelated requests. Include atria, stadium, vitamin and spelled letters where relevant. Include two hours of ordinary mixed use per candidate for screening and require an extended 24-hour private soak on the chosen route. Record exact exposure. Zero observed is no guarantee.
- Count misses out of all intended trials and false wakes per negative hour plus clip counts. Report p50/p95 phrase-end to visible listening, missing samples, clipped commands, duplicate turns, CPU as fraction of one core, private memory, GPU and battery impact. Proposed gate per phrase is at least 57/60 correct, no duplicate dispatch, no near-miss activation in the scripted set, at most one false wake in 24 h and p95 ≤ 500 ms on detections. Report worst stratum separately. A failed phrase stays manual.
- Exercise hardware mute, unplug and return, default-device changes, sleep, interruption, correction and cloud loss. Require no buffered upload after mute, no stray wake on resume and zero unauthorized actions. Apply [resource targets](delivery.md#measurement-plan).

## Cloud dialogue
*Natural interruption with one conversation and one work owner.*

[GPT-Live](https://developers.openai.com/api/docs/guides/live) can listen while speaking. [Managed Responses delegation](https://developers.openai.com/api/docs/guides/live-delegation) passes context to a supported Responses backend, useful for a managed workflow. It introduces another decision path for this product. Recommend client delegation to the same Hermes profile, including a local backend when supported. Keep the front voice/model, language and supported eagerness separate from backend provider/model/effort. Changing delegation mode requires a new Live session. Never silently replace the backend.

1. With consent and a valid deliberate local trigger, open only the selected audio route. Use an ephemeral client credential where supported with long-lived authority outside the renderer. Show microphone, destination and timer. Disable video. Keep voice personality aligned with the selected profile.
2. Stream provisional captions, align confirmed utterances with offsets and let the user correct ambiguous names before dispatch. `session.delegation.created` carries metadata and ID without task text. Bind that ID, session and transcript revision to one local operation. Acknowledge pending work with the documented empty `session.thinking.append` protocol event. Supply only necessary confirmed context to Hermes. Keep an ordered turn map and persist final conversational content once. Suppress duplicate transcript echoes.
3. Allow follow-up dialogue while work continues. Distinguish progress from final receipts. Return verified speakable updates via `session.commentary.append` for that ID, with short factual background updates where appropriate. Never treat a spoken paraphrase as the record. Barge-in stops playback and cues and preserves the heard boundary. Explicit cancellation goes to the work owner. Corrections after dispatch require reconciliation.
4. Close transport and capture on Stop, mute, disconnect, idle deadline or budget. Check settlement, display remaining work locally and recover using the journal. Never redial or reissue a paid request merely to restore a card. Require a deliberate new trigger to reopen.

[Realtime](https://developers.openai.com/api/docs/guides/realtime) is the alternative for event-driven speech, turn detection and application tool handling. [Transcription](https://developers.openai.com/api/docs/guides/speech-to-text) with local or [API synthesis](https://developers.openai.com/api/docs/guides/text-to-speech) enables text review and independent stages at additional turn latency. Discover supported built-in voices per selected model. Custom voices require eligibility, matching sample and authorized consent recording. Disclose generated speech. No voice enrollment during planning.

## Spend boundary
*Prevent idle billing and keep paid routes opt-in.*

Eligible [subscription benefits](https://help.openai.com/en/articles/20001626-api-credits-benefit-for-eligible-chatgpt-subscriptions) fund a linked API organization. Check actual grant, expiry, project access and model limits independently. This does not extend signed-in Codex allowance. Purchased credits may be consumed after promotional credit. Never represent a shared balance as an Atrium budget.

Proposed limits pending approval — disabled by default, close after 15 seconds without dialogue, five-minute session limit and a user-set positive daily currency ceiling required to enable. Waiting for a worker does not reset idle time. Use monotonic time and reserve worst-case next interval including backend and tools before admission. [Live session duration](https://developers.openai.com/api/docs/pricing#live-session-duration) can incur cost even without useful speech. Apply versioned pricing and conservative cutoffs. If costs cannot be bounded, offer local only under a hard cap. Reconcile receipts, expose uncertainty and never assume the app controls other clients’ spend.
