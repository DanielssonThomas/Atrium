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
*Catch misplaced dependencies and growing files during the first implementation slice.*

Proposed review thresholds apply to handwritten Svelte, TypeScript and CSS, including tests. Count complete physical files after formatting, including markup, styles, comments and blank lines. Exclude generated bindings. These are planning defaults for review, pending approval with the first slice.

- Aim for about 150 lines or fewer for a focused component. At 200 lines, flag the file and record its responsibilities and split decision in the PR. Above 300 lines, propose a failing check unless a reviewed, file-specific exception documents why the code remains cohesive and when to revisit it.
- Split sooner if the file mixes unrelated changes. Extract pure logic, the owner of a resource lifetime or an independently meaningful interaction. Keep decorative markup local. Avoid numbered fragments, generic helper buckets and one-line wrappers. Apply the same review to controllers and tests.
- During the first slice add strict [`svelte-check`](https://svelte.dev/docs/svelte/typescript), lint and a production build. Check the actual Svelte and TypeScript import graph, including aliases and re-exports. Reject cycles, same-level or upward composition, cross-feature private imports and direct host imports in components. Check public exports and layer suffixes. Flag unresolved dynamic composition for review.
- Verify the checker on small positive and negative fixtures. Accept organism → molecule → atom. Reject a molecule importing another molecule through an alias and a component reaching into a sibling feature. Verify the 199/200 and 300/301 boundaries. Static checks cannot establish whether a component is useful, accessible or well factored.
- Use [Vitest](https://svelte.dev/docs/svelte/testing) for focused pure and component units with doubles and a simulated DOM as needed. Check an invalid attachment stays visible and unsent, removal emits once and unmount releases the observer. Manually check keyboard, reduced motion, narrow layout, focus return and real host behavior on the tested build. Record the observed result and remaining gaps. No automated browser suite.

Only documentation checks exist during planning. The first implementation PR should demonstrate one working vertical slice and identify which existing components it reused, which new boundaries it needed and which checks actually ran.
