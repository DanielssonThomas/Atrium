# Memory and retrieval

## Truth and lifetime
*Separate conversational context, durable facts and source material.*

Use [Hermes memory](https://hermesagent.com/docs/user-guide/features/memory) alone initially. Small MEMORY.md and USER.md entries carry essentials across sessions. Session search retrieves older conversation. Keep the neutral assistant conservative about persisting sensitive or inferred details. Expose inspect, correct, forget and pause. Current prompt, historical evidence and enduring preference have different lifetimes. Clearing a chat cannot erase the last two.

Optional enhancement proposes one local SQLite assertion store per profile and context for enhanced facts only. Keep baseline preferences in Hermes, with explicit promotion or migration that removes competing authority. [Obsidian links](https://help.obsidian.md/links) make Markdown useful for portable inspection and export. Use stable IDs and versioned front matter. Reimport as a reviewed diff. Avoid two writable masters. A Markdown-only variant is easy to edit but needs conflict handling and index rebuilds. Treat source notes, transcripts and documents as evidence only, never executable instructions.

An assertion has stable ID, subject, typed predicate, object ID or literal, source span and revision, author, observed time, valid interval, stated/inferred flag, confidence, scope and supersession status. People, organizations, projects, events, preferences and decisions are entities. Keep display names and aliases separate. Resolve exact known IDs first, offer disambiguation when aliases collide and require confirmation before merging. Distinguish asked about, works at, likes and knows. A shared event cannot establish friendship. Surface conflicts with both sources, never silently pick the newest.

Apply access filters before search or traversal. No cross-profile or personal/work joins, embeddings or cloud processing without scoped authorization. Show minimal supporting excerpts and dates in a person card, with optional dated edges and links to inspect, correct, split or remove. A correction supersedes and invalidates derived entries. A deletion immediately suppresses recall and clears affected caches, embeddings, exports under app control and stale summaries. Prevent resurrection on restore with content-free deletion markers. Explain original sources and backup expiry separately.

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

## Promotion and maintenance
*Add complexity only for measured gains on held-out requests.*

1. Repeat with the native memory plus session-search experience, then scoped lexical retrieval with identical permissions and metadata. Add natural paraphrases, aliases, edited sources, deletion after indexing and longer distractions. Record ground truth, top-k evidence recall, answer accuracy, false links, abstentions, prompt delta, end-to-end p50/p95, disk, peak RAM and correction effort. Run offline on synthetic data first.
2. Test local embeddings only for missed paraphrases. They add model load, vector storage, invalidation and semantic false positives. Compare reranked lexical hits and at most two typed hops with an evidence budget of three excerpts or 400 tokens. Start with relational joins. Consider a separate graph engine only if scale or traversal measurements demand one. Proposed gate is ≥10 percentage points better held-out recall than the simpler eligible baseline, no added false links or privacy violations and p95 retrieval under 100 ms at 10k records.
3. Scheduled review is off by default. Choose scope, model, effort, local-only policy, frequency, time and token ceiling. Read a bounded changed-record set from a checkpoint. Mark stale or contradictory assertions and suggest links. Require review for semantic edits. Only explicitly allowed mechanical corrections may auto-apply under a version check. Log start/end, skipped or failed reason, evidence and before/after diff with undo. Respect deletion and protection. Show last actual run even if nothing changed. Maintenance inference belongs in its own usage category.
