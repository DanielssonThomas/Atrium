# Memory and retrieval

## Truth and lifetime
*Separate conversational context, durable facts and source material.*

Use [Hermes memory](https://hermesagent.com/docs/user-guide/features/memory) alone initially. In safe mode, Hermes skips automatic recall. Memory offers a per-profile switch, off by default, to include current USER.md entries as quoted data in each new Hermes Local or verified local Ollama message and its saved history. Exclude MEMORY.md and cloud routes. Recheck the binding and read the file for each turn. Turning sharing off stops future inclusion and preserves prior conversations. Session search retrieves older conversation. Keep the neutral assistant conservative about persisting sensitive or inferred details. Expose inspect, correct, forget and pause. Current prompt, historical evidence and enduring preference have different lifetimes. Clearing a chat cannot erase the last two.

After [qualification](#recall-benchmark), offer one local SQLite store per profile and context for enhanced facts only. Keep baseline preferences in Hermes, with explicit promotion or migration that removes competing authority. [Obsidian links](https://help.obsidian.md/links) make Markdown useful for portable inspection and export. Use stable IDs and versioned front matter. Reimport as a reviewed diff. Avoid two writable masters. Treat source notes, transcripts and documents as evidence only, never executable instructions.

An assertion has stable ID, subject, typed predicate, object ID or literal, source span and revision, author, observed time, valid interval, stated/inferred flag, confidence, scope and supersession status. People, organizations, projects, events, preferences and decisions are entities. Keep display names and aliases separate. Resolve exact known IDs first, offer disambiguation when aliases collide and require confirmation before merging. Distinguish asked about, works at, likes and knows. A shared event cannot establish friendship. Surface conflicts with both sources, never silently pick the newest.

Bind all reads and writes to the authenticated [profile](setup.md#identity-packages) and selected context before indexing, retrieval, traversal, aggregation or rendering. Never join assistant profiles. Separate personal and work scopes. Modes of one assistant share its memory. Require scoped consent for embeddings or cloud processing. Verify distinct storage roots and indexes. Reject missing or mismatched bindings. On switch, clear the view and all cached selections, discard stale replies and recheck access before showing anything, including counts.

A correction supersedes and invalidates derived entries. A deletion immediately suppresses recall and clears affected caches, embeddings, exports under app control and stale summaries. Prevent resurrection on restore with content-free deletion markers. Explain original sources and backup expiry separately.

## Memory view
*See what the active assistant remembers, where it came from and what changed over time.*

Open **Memory** from the workspace. Always show the active assistant and context. Use the same authorized records as recall. This view has no separate knowledge store. Opening, filtering and exploring it makes no model calls. Offer a keyboard-accessible list with the same evidence as the map.

| View | With native Hermes alone | After a structured layer qualifies |
|---|---|---|
| Layers | Show current conversation, durable preferences and searchable history separately. Indicate where each lives, whether it is enabled and what can be inspected. | Show the optional local fact store and active retrieval methods. Derived indexes never count as additional memories. |
| Growth | Plot dated counts by layer. Compare two dates and inspect added, corrected and removed entries. Show coverage start and gaps. | Count active entities and confirmed relationships separately. Highlight additions and corrections in the selected interval. |
| Connections | Open a memory and its available source references. Do not infer semantic links from co-occurrence. | Start with one selected person, project, organization or event. Expand one step at a time with stable positions, labeled directions and filters for type and date. Show disputed or inferred links separately and off by default. |

Select an entry or connection to see its source excerpt, date, last correction and uncertainty. Offer inspect, correct, split and forget where supported through the owning layer. Updates must refresh the view and retrieval together. Keep the same subject selected across dates when it exists. Restore the workspace on Back.

Build the timeline from authorized revisions or content-free change counts from first observation. Label imports and first observation separately from when a fact became true. Show unknown when native history lacks evidence. A correction replaces a fact without inflating growth. A forgotten item leaves no accessible label, edge or excerpt, even at an earlier date. Retain only permitted anonymous totals. Growth measures volume, never recall quality.

**Native inspection.** Use Refresh after editing the active Hermes home. Each source shows 50 entries at a time and search covers every page. Back closes the view. A session, store or profile change discards the previous request and search. Export interval as CSV includes only observed UTC dates and anonymous counts. Gaps remain unobserved, missing layers stay unknown and a same-day refresh replaces the day's counts. With no native revision log, equal totals cannot distinguish a correction from no change. Inspect current text at its source. The [recall evaluation](recall.md) leaves relationship traversal and linked-note export disabled.

**Manual check.** Add a preference, correct it, then forget it. Compare each date and verify counts against the owner. Switch profiles while loading a detail and use Back. Check that the old selection, totals and late results stay absent. Repeat with enhanced memory off. When enabled, inspect a sourced link, ambiguous names and a disputed link. Bound visible nodes, pause hidden rendering and measure the large view on the target PC.

## Retrieval trial
*Synthetic Windows measurements test evidence selection, not generated answers.*

On 2026-12-30 a local, offline scratch run used [Hermes session search storage](https://github.com/NousResearch/hermes-agent/blob/a428f5344f777ccafe389c79d5b09384abef1437/hermes_state.py#L477-L495) and [SQLite FTS5](https://www.sqlite.org/fts5.html). No assistant, inference, real profile or network was involved. Times cover warm lookup and ID projection, 30 rounds × 12 queries per route after one warm-up. Tokens count only selected text joined by newlines with o200k_base, summed over 12 queries. The wrapper used for the experiment is deprecated. Do not build on it.

| Selection | Exact evidence sets / 12 | Relevant rows / 8 | Extra rows | Tokens | Median / p95 µs |
|---|---:|---:|---:|---:|---:|
| Native message search, top 3 | 2 | 6 | 14 | 97 | 223 / 405 |
| Plain FTS5, top 3 | 5 | 6 | 8 | 68 | 46 / 57 |
| Typed current direct facts | 10 | 6 | 0 | 29 | 31 / 38 |
| Same plus one follow-up edge | 12 | 8 | 0 | 40 | 32 / 65 |

**Fixture.** Use subject, predicate, object strings in this order. Rae Chen employer Vale → Maple, Rae Li employer Harbor, their respective skills ceramics and rowing, Maple project Juniper, Harbor project Beacon, Juniper lead Nia, Nia alias Bee, Nia food mint (deleted), Beacon date May and June (both disputed), Bee owns Juniper (inferred), Juniper color red → blue, Rae Chen hobby chess and Nia assignment Orchid (work). Append 25 distractions named Maple 0 through Maple 24 with note “Rae Chen Juniper poster”. Exclude deleted and work content from searchable text. Store current, old, disputed and inferred status separately. The scratch databases occupied 348 KiB for the Hermes state file and 28 KiB for the combined comparison file. Their schemas and overhead differ.

**Queries.** Retrieve Chen's employer, Li's skill, Juniper color, Beacon date, Nia food, Nia assignment, Bee ownership, ambiguous Rae skill, Li and Chen employer→project chains, Bee assignment and Chen hobby. Use full subject names except the ambiguity case. Text query is quoted subject AND first predicate. Typed lookup requires one current exact match per step. Score both links for chains and expect abstention for unresolved, forbidden and missing facts. Extra candidates are opportunities for mistakes, not fabricated relationships by a model.

The typed routes got hand-labeled status and query structure. The result isolates their value under perfect labeling. It does not measure extraction, real corrections, natural language recall, native memory injection, embedding quality or full response latency. Do not replace native memory on this evidence.

## Recall benchmark
*Measure answers and relationship accuracy in real assistant conversations before promoting each layer.*

The [Windows recall comparison](recall.md#decision) retained native search. The lexical and typed candidates missed the promotion threshold.

1. **Establish the baseline.** On the target Windows PC, use the running assistant with native memory and session search. Teach fictional facts through normal conversations in two disposable profiles with separate personal and work contexts. Use matching names and conflicting facts across profiles. Correct and delete some facts, start fresh sessions and repeat after restart. Never load an actual personal history.
2. **Hold out questions.** Freeze an answer key with expected facts, dated directed relationships, evidence and required abstentions. Keep the key and test prompts out of ingestion and tuning. Include paraphrases, aliases, similar names, ambiguity, outdated claims, shared events, indirect links, deliberate distractions and forbidden facts. Give each candidate identical source conversations, permissions, model, effort and context budget. Include extraction errors. No manually supplied query structure or answer labels.
3. **Score the actual replies.** Manually compare answers with the key. Report correctly recalled required facts over all required facts, fully correct answers, unsupported claims and correct abstentions. Score relationship precision and recall separately. Require both endpoints, direction, relationship type and applicable date to match. Record invented, missed, reversed and stale links. Report raw counts by case and run, variability and unknown denominators. Score top-k evidence retrieval separately.
4. **Compare costs.** Report prompt token change, retrieval and complete response p50/p95, storage, peak RAM and correction effort. Check canaries in both directions across answers, search, summaries, indexes, views and exports after profile changes and rebuilds. Any disclosure or deleted content returning blocks release of the affected path.

## Promotion and maintenance
*Add complexity only for measured gains on held-out requests.*

Compare one change at a time in a disposable trial. Start with scoped lexical search, then typed SQLite relationships where the baseline misses connections. Try local embeddings only for missed paraphrases. Limit evidence to three excerpts or 400 tokens and traversal to two steps. Consider a graph engine only if measured scale or traversal cost warrants it. The visual map does not require one.

Proposed gate against the simplest eligible baseline is a gain of at least 10 percentage points in factual or relationship recall, no regression in either recall measure, relationship precision or answer accuracy, no added false links, zero privacy failures and p95 retrieval under 100 ms at 10,000 records. Defer on insufficient evidence. Record the decision before enabling each additional layer. Keep native memory and its view usable independently.

Scheduled review is off by default. Choose scope, model, effort, local-only policy, frequency, time and token ceiling. Read a bounded changed-record set from a checkpoint. Mark stale or contradictory assertions and suggest links. Require review for semantic edits. Only explicitly allowed mechanical corrections may auto-apply under a version check. Log start/end, skipped or failed reason, evidence and before/after diff with undo. Respect deletion and protection. Show last actual run even if nothing changed. Maintenance inference belongs in its own usage category.

**Current availability.** Native Hermes has no approved enhanced store. Memory displays the reason, makes no scheduled calls and offers no edit or scheduling control. The [recall decision](recall.md) must change before a production scheduler can attach. Opening Memory only reads its existing sources.

**Review contract.** The isolated maintenance module in `src/libs/memory/maintenance` accepts one owner-bound profile and context, an approved store, a consented daily or weekly UTC schedule and a matching local route. It reserves a slot before dispatch, selects at most 32 changed versions after the checkpoint, omits protected text and screens input bytes against the chosen ceiling (1–8,192 tokens). The adapter must independently enforce the total token limit including prompt overhead and output. Unknown usage stays unknown. A failed or stale review does not advance the checkpoint. A later skip preserves the last actual run.

Suggestions reference current records by version. Resolve sources through the owning scope for review. Only owner-confirmed replacements may change text. The change log references the run for usage attribution, so multiple edits never count as additional inference. Undo checks the live version. Forgetting removes affected proposals and audit text. No content is copied to analytics.

**Before activation.** Qualify durable, serialized store transactions for reservations, records, checkpoint, audit and deletion together. Test crash recovery with an interrupted reservation, recheck route and consent after restart, and demonstrate hard token enforcement and maintenance metering with a real local model. The disposable adapter tests establish decision logic only.
