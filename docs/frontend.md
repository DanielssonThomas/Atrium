# Svelte frontend guide

## Component ownership
*Find a component by feature, then identify its responsibility by its name.*

Use Svelte 5 and strict TypeScript. Keep the atomic hierarchy from Stellar and the feature folders and public interfaces from [Praxis](https://github.com/DanielssonThomas/Praxis/blob/4d3c78e347b1e56e611062cffe17ca085117b027/docs/desktop/README.md). Select the upstream [Axiom Atomic UI profile](https://github.com/DanielssonThomas/Axiom/blob/d15781e31eddd539d9e4401082613640931a6444/profiles/ui-atomic/PROFILE.md) for UI work. That profile owns the design principles. This guide maps them to Atrium. Review upstream changes when updating the pin.

| Example | Owns | Can compose |
|---|---|---|
| `ButtonAtom.svelte` | One accessible native button, focus, disabled state and styling | Native markup only |
| `AttachmentMolecule.svelte` | One attachment preview and remove action | Atoms |
| `ComposerOrganism.svelte` | Coordinated editing, suggestions, previews and submit intent | Molecules and atoms |
| `WorkspaceTemplate.svelte` | Placement of canvas, emblem, composer and safe areas | Organisms and lower layers |
| `WorkspacePage.svelte` | Wire the selected session to the template and handle navigation | Public feature APIs and UI layers |

UI composition points strictly down, even within a feature or through a re-export. Skip unused levels. Pages sit outside the atomic hierarchy. Keep a decorative divider inline. Before adding a component, find the nearest existing one and check its variants, keyboard behavior and loading state. Extend it only if the responsibility stays the same.

Proposed paths are examples for the first approved slice. Create folders as the need appears.

```text
src/
  app/pages/WorkspacePage.svelte
  libs/
    ui/button/               ButtonAtom.svelte, index.ts
    ui/theme/                tokens.css
    composer/                index.ts, ComposerOrganism.svelte
      attachments/           AttachmentMolecule.svelte, validateAttachment.ts
      suggestions/           matchCommands.ts, matchCommands.test.ts
    workspace/               index.ts, WorkspaceTemplate.svelte
      layout/                fitSurface.ts, fitSurface.test.ts
    runtime/                 index.ts, session.svelte.ts
  native/                    desktopClient.ts
  generated/                 generated host contracts
```

Keep the first use inside its feature. Move a component into `libs/ui/<capability>` when another domain needs the same semantics, or when it is a deliberate design-system primitive. Export the minimum supported surface through each domain or shared capability's `index.ts`. Keep internal imports local. Avoid importing the domain's own entry point internally. No deep imports across boundaries or global barrel file. Keep feature styles scoped and draw spacing, type, color, focus and motion from semantic tokens.

## Svelte for Angular developers
*Translate familiar Angular patterns into small Svelte components.*

| Familiar Angular concept | Svelte 5 practice in Atrium |
|---|---|
| Component class, HTML and CSS | One `.svelte` file with a typed script, markup and scoped styles. Keep only the presentation and interactions that change together. |
| Inputs and outputs | Use typed [`$props()`](https://svelte.dev/docs/svelte/$props) for data and callback props such as `onRemove(id)` for intent. The owner changes the value. |
| Signal and computed | [`$state`](https://svelte.dev/docs/svelte/$state) holds local state such as the active suggestion. [`$derived`](https://svelte.dev/docs/svelte/$derived) computes matches from the draft and command list. Never store a second synchronized copy. |
| Scoped service | Create one feature controller per session or workspace. Pass explicit dependencies. Use [typed context](https://svelte.dev/docs/svelte/context) only for shared descendants when passing through several layers adds no value. |
| Content projection | Use typed [snippets](https://svelte.dev/docs/svelte/snippet) for caller-supplied content in a common frame. Keep the same layer rules for the composed result. |
| Lifecycle and subscriptions | Use [`$effect`](https://svelte.dev/docs/svelte/$effect) for external synchronization such as a resize observer. Return cleanup on rerun or unmount. User commands go through explicit handlers. |

Use plain `.ts` for pure rules, layout, validation and transformations. Use [`.svelte.ts`](https://svelte.dev/docs/svelte/svelte-js-files) only where shared behavior needs Svelte reactivity. Create state per instance. Never define a mutable active profile, draft or session at module scope. Dispose listeners on scope changes, fence late callbacks by session and keep durable work with its [runtime owner](runtime.md#ownership).

## One change at a time
*Keep the change local when a feature grows.*

Consider adding image paste to the composer. The page already provides a submit callback. The composer turns the paste into the same staged input used by drop and file selection. A pure validator checks the proposed draft against the capability snapshot. The attachment molecule displays the result and offers removal through the existing button. Only an explicit submit asks the session controller to send it. The native adapter owns IPC and the broker revalidates the request. Re-rendering a preview can never submit it.

| Change requested | Edit first | Leave alone |
|---|---|---|
| Adjust command ranking | `matchCommands.ts` and its unit test | Composer markup, gateway |
| Add a chart surface | Chart renderer, typed payload owner and registration point | Placement algorithm and speech transport |
| Stop narration from covering controls | Layout bounds and focus restoration | Every individual card |
| Change petal easing | Emblem motion module | Listening, worker and microphone state |

Keep the desktop client behind a typed interface injected at the application boundary. UI components never call native or provider APIs directly. Derive wire types from the broker schema. UI-only models live with the feature. Key repeated surfaces by stable instance ID. Keep per-frame work inside the renderer so a rotating ring cannot invalidate the entire workspace.

## Review and checks
*Enforce approved file sizes and dependencies while reviewing the purpose of each boundary.*

These are Atrium's approved frontend thresholds. The [Atomic UI profile](#component-ownership) governs design and reuse. Count physical lines after formatting in each handwritten Svelte, TypeScript and CSS file, including tests. Count a Svelte file once across script, markup and styles. Include comments and blank lines. Exclude generated bindings.

| Formatted lines | Required action |
|---|---|
| Up to 150 | Preferred target. Keep the responsibility focused. |
| 151–199 | Acceptable. No size warning. |
| 200–300 | Flag for mandatory architectural review. Record the responsible module, what changes together and why the reviewer accepted keeping or splitting it. |
| 301 and above | Fail the build unless an independently reviewed exception names the exact file, rationale and condition for revisiting it. All dependency checks still apply. |

**Review at every size.** Before extracting anything, identify the existing capability considered, the distinct responsibility a new module would own and a change that could be made there independently. Keep one owner for each rule, state transition and resource lifetime. Use a name and location that make that owner easy to find. Reject numbered fragments, forwarding wrappers, duplicated state or a move of markup and styles whose only benefit is a lower count.

For example, a 225-line attachment preview can stay together after review if keyboard handling, accessible feedback and styles change with the same interaction. A 90-line preview that also validates file types and starts a native upload already mixes responsibilities. Reuse the feature validator and typed desktop client. Keep the preview focused on display and user intent.

## Automated enforcement
*Make the same frontend checks available locally and in Windows CI.*

In [issue 3](https://github.com/DanielssonThomas/Atrium/issues/3), run the fast file and dependency checks alongside strict [`svelte-check`](https://svelte.dev/docs/svelte/typescript), TypeScript checks, lint, focused unit tests and the production build. Apply them to the first application page and composer, including code retained from the Windows experiment. Report the file, count or offending dependency path and the expected boundary.

- Resolve Svelte and TypeScript imports through aliases and re-exports. Reject cycles, same-level or upward UI composition, private cross-feature imports and direct Tauri access from presentation components. Check public exports and layer suffixes. Flag unresolved dynamic composition for review.
- Use small fixtures at 150/151, 199/200 and 300/301 lines. Check a combined Svelte file, a handwritten test, generated bindings and a reviewed exception that cannot cover a sibling or waive a dependency failure. Accept organism → molecule → atom. Reject an aliased same-level import, a private re-export, an upward edge, a cycle and a direct native call.
- Use [Vitest](https://svelte.dev/docs/svelte/testing) for focused pure and component units with doubles and a simulated DOM as needed. Check an invalid attachment stays visible and unsent, removal emits once and unmount releases the observer. Manually check keyboard, reduced motion, narrow layout, focus return and real host behavior on the tested build. No automated browser suite.

Static results establish measured sizes and resolved dependencies. Reviewers assess cohesion, reuse and the reason for each new boundary. Record both findings and any missing evidence in the PR. The issue 2 lab runs Svelte diagnostics, lint and unit tests. Dependency and size enforcement starts in issue 3.
