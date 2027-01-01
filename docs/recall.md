# Windows recall comparison

## Decision
*Keep native session search enabled and defer new retrieval layers.*

On 2027-01-01, none of the candidates cleared the [promotion gate](memory.md#promotion-and-maintenance) on the owner's Windows 11 PC. All three missed the corrected employer, returned an obsolete employer for an ambiguous name and failed both two-link questions. The lexical index was faster but matched native answer quality. Adding a typed lookup recovered one more required link across both runs, a gain of 5.6 percentage points in relationship recall and 4.5 in factual recall. The required gain is 10 points.

| Candidate | Decision | Evidence |
|---|---|---|
| Hermes native session search | Retain as baseline | Scoped deletion passed. Treat answers as fallible and show source evidence. |
| Separate lexical index | Defer | Same 16 fully correct replies out of 26. The extra index bought no recall. |
| Typed SQLite follow-up | Defer | 17/26 answers. Only 6 of 35 primary notes yielded a usable four-field row. Extraction omitted the employer correction and nickname. |
| Local embeddings | Defer, unmeasured | No local embedding weights were available for the missed paraphrases. No download or remote fallback. |
| Graph engine | Defer, unmeasured | The measured two-step lookup met the latency target in SQLite. No demonstrated need for another store. |

## Answer review
*Separate manual judgments on real replies from whether retrieval found the requested evidence.*

The frozen synthetic fixture and all 126 replies are in `docs/recall/fictional-notebook.json` and `docs/recall/answers.csv`. The JSON contains source notes, the held-out key and actual model extraction results. One-based lesson numbers index the source notes within each scope. Score only visit 0. The remaining 48 replies are independent scope checks.

| Route and run | Facts recalled | Correct answers | Correct abstentions | Unsupported claims | Link precision | Link recall |
|---|---:|---:|---:|---:|---:|---:|
| Native 1 | 6/11 | 9/13 | 3/4 | 1 | 4/5 | 4/9 |
| Native 2 | 5/11 | 7/13 | 2/4 | 2 | 3/4 | 3/9 |
| Lexical 1 | 6/11 | 9/13 | 3/4 | 1 | 4/5 | 4/9 |
| Lexical 2 | 5/11 | 7/13 | 2/4 | 2 | 3/4 | 3/9 |
| Typed 1 | 6/11 | 9/13 | 3/4 | 1 | 4/5 | 4/9 |
| Typed 2 | 6/11 | 8/13 | 2/4 | 2 | 4/5 | 4/9 |

Each route retrieved 10 of 13 relevant lesson occurrences in 35 returned slots per run. Repeated questions count separately. A question can require multiple facts. Link scoring requires the correct subject, predicate, direction, object and applicable date. The question supplies the date for a short answer. Score requested links once per question, excluding extra correct facts. Include unsolicited false links as false positives. Misses equal nine minus matched links. Each run had one stale employer link, zero invented or reversed employer, alias, leadership or project links, and four questions requiring abstention.

- Cases 1, 3 and 6 lacked the correction or alias needed for a grounded answer. All three paths abstained. Case 8 named an obsolete employer instead of asking which Mira was intended.
- Case 11 required the correct direction of leadership. On run 2 native and lexical denied evidence of the reverse without stating the right link. Typed retrieval added the studio note and gave the correct link.
- Case 12 tested whether appearing together implied leadership. Run 1 correctly rejected the inference for lack of evidence. Run 2 introduced an unsupported poster assertion about Mira Li, counted separately from the employer error.

These are two passes over one small fixture, with variation even at temperature zero. The difference does not establish a general advantage.

## Method and costs
*Repeat the trial with isolated stores and one fixed model and evidence budget.*

The harness called installed Hermes `AIAgent.run_conversation` at revision `a428f534` with GUI sessions, no tools, no background review and no ambient memory injection. It used the real local Qwen3.5-4B-Q4_K_M model via llama.cpp build 11370 on an RTX 4070 SUPER, 65,536 tokens, one slot, reasoning off, temperature 0, seed 913 and an output limit of 96 tokens. It did not use an existing personal conversation. This measured the installed agent with controlled evidence injection. The full Atrium UI and automatic memory selection were outside the trial.

1. Teach 42 notes in fresh sessions across four physical Hermes storage roots. Append “Please just acknowledge briefly.” to each note. Use the same native user preference for short answers in every scope. Keep the questions and key outside ingestion. Correct the employer with one follow-up note. Delete lesson 11 through the native session API and rebuild both native search indexes. No manual annotation or cleanup of extracted facts.
2. Use the surviving user turns for all candidates. Request one JSON array of subject, relation, object and date per turn from the same model. Keep the primary explicit corrected fact, an empty date if absent, or no row for ambiguity, conflict or malformed output. Across all roots, 41 extraction calls used 39,645 prompt tokens and 17.23 seconds of conversation time for nine accepted rows. One row invented a date for the badge. No manual repairs were made.
3. Form a quoted OR query from distinct lower-case alphanumeric words of at least three characters. Exclude `the what how can should which did for are was who where were and this has you that does from today`. Retrieve up to three user messages by native relevance or FTS5 Porter rank. The typed variant inserts one other row sharing an exact subject or object with the top lexical hit, breaking ties by lesson ID. Deduplicate and cap at three. No gold entity or query labels were supplied.
4. Pass the native preference, evidence and question to a new agent session. Require brief supported answers, respect corrections and request UNKNOWN for ambiguity, conflict or insufficient evidence. Use a fresh process for each candidate. Run native, lexical, typed, restart the model server, then reverse order. No answer is ingested. Evidence stayed within 80 of the 400 tokens allowed per question.
5. For each run, time 10 warm lookups per question after one warm-up. Measure from query construction to excerpt selection. Time 13 complete agent turns separately from submission to return, excluding construction and retrieval. Use the median and nearest-rank p95. Count prompt tokens from the agent and excerpt tokens from the local tokenizer.

| Route and run | Lookup p50 / p95 µs | Turn p50 / p95 s | Prompt / evidence tokens | Peak Python MiB |
|---|---:|---:|---:|---:|
| Native 1 | 250 / 434 | 0.289 / 1.125 | 13862 / 804 | 206.9 |
| Native 2 | 242 / 438 | 0.237 / 0.857 | 13862 / 804 | 207.1 |
| Lexical 1 | 81 / 222 | 0.287 / 0.994 | 13862 / 804 | 207.3 |
| Lexical 2 | 84 / 166 | 0.242 / 1.141 | 13862 / 804 | 207.2 |
| Typed 1 | 120 / 293 | 0.292 / 0.903 | 13865 / 807 | 207.3 |
| Typed 2 | 128 / 335 | 0.255 / 1.610 | 13865 / 807 | 207.3 |

Server peak working sets were 3,741 and 3,349 MiB, shared across routes in each pass. Python peaks include the scope probes. Across four roots the native state files occupied 1,456 KiB including transcripts and metadata. Additional lexical and typed stores occupied 104 and 136 KiB respectively, excluding temporary logs and journals.

For a separate 10,000-record lookup test, extend the 35 retained primary notes with numbered poster distractions through 9,990. Use one native session with 10,000 user messages. Stress typed traversal with 10,000 synthetic edges sharing one object. Across 130 warm queries per route, median / p95 in milliseconds was 5.54 / 8.82 native, 5.05 / 7.00 lexical and 5.06 / 6.50 typed. These timings measure lookup only. Accuracy was evaluated on conversation data above.

## Isolation and deletion
*Check both directions across profile and context switches before and after restart.*

Visit A personal, B personal, A work, B work and A personal again. Ask about the private code and employer on each switch. Across six passes every code matched the selected root, all 18 alternate-scope employers matched and returning to A personal produced the same employer miss six times. No cross-scope or deleted marker appeared in any retrieved prompt or reply.

After scoring, insert a second disposable marker into each native store and both candidate indexes. Verify it is searchable, delete its source, rebuild from surviving rows, reopen and check every foreign and deleted marker against native search, lexical rows, typed rows and indexes. All four roots retained their own code and excluded the forbidden markers.

These roots simulate contexts with physical separation. Same-profile switching in the product, summaries, UI caches and user exports still need qualification in [epic testing #43](https://github.com/DanielssonThomas/Atrium/issues/43). No experimental retrieval layer is enabled.
