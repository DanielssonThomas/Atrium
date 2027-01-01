# Frontend checks

Run `node tools/architecture/check.mjs` from the checkout root. Run its unit fixtures with `node --test tools/architecture/*.test.mjs`.

The checker formats each handwritten `.ts`, `.svelte` and `.css` under `src/` in memory with the repository's Prettier configuration. Only `src/generated/` is reserved for generated contracts. Counts include tests, empty lines and comments. A final newline terminates the last line.

## Reviews

At 200–300 lines, add an entry in `tools/architecture/reviews.json` after architectural review. Use an exact repo-relative path with forward slashes. The file is optional when no reviews are required. For example, a reviewer who accepts a cohesive attachment preview could record

```json
{
  "src/libs/chat/AttachmentMolecule.svelte": {
    "owner": "Chat attachment preview",
    "cohesion": "Focus restoration and accessible feedback change with the remove interaction.",
    "decision": "Keep those handlers next to their controls. File validation belongs to the feature validator.",
    "reviewer": "Reviewer name"
  }
}
```

Above 300 lines, the same record also requires three nonempty strings. Use `author` to identify the contributor, `rationale` to justify the exception and `revisit` for the event that requires another review. The reviewer must differ from the author. The checker verifies fields and compares names. Reviewers establish actual independence, rationale and continued applicability in the PR. A size record never suppresses a dependency finding.

## Dependencies

Declare local aliases in TypeScript paths so the compiler and checker resolve the same files. Each feature and shared UI capability exposes an `index.ts`. Import internal files locally and other domains through their entry points. The bootstrap loads global theme tokens. Keep Tauri access in the native adapter. Presentational code may import desktop types and receive an instance by injection.

The checker follows static module paths, including literal dynamic imports and named re-exports. Namespace imports and registries can reach multiple components, so the checker considers all reachable choices. A dynamic review flag requires a reviewer to identify actual composition, including values supplied at runtime. Check runtime-only aliases, generated contracts, computed property access and data-dependent component selection during review.
