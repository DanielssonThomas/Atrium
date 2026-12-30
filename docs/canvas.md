# Workspace and motion

## Everyday use
*Open Memory, Settings or Statistics from the workspace in one navigation action.*

Start on a spacious, matte canvas with a large suspended lotus. A faint menu and settings affordance plus reachable microphone, composer and transcript toggles are enough. Keep model identity discreet. No standing chat pane, title, recommendations, footer, terminal grid or oversized toolbar. Show live captions, keyboard input and expanded conversation independently on demand. A short floating caption follows the spoken phrase. Announce real listening and cloud capture even when captions are hidden.

[Memory](memory.md#memory-view), Settings and Statistics have dedicated navigable views with Back restoring canvas focus and layout. Support direct user navigation and authorized assistant opening. No preference editing from a remote page. Keep visible focus, meaningful names, contrast, keyboard shortcuts with discoverable alternatives, Escape, screen-reader status and motion reduction. Never hide Stop or an outstanding decision behind clean mode.

**Design evidence.** In the [interactive prototype](https://atrium-workspace-prototype.thomasdanielsson03.chatgpt.site/) at 1920 × 911, translucent scattered petals converged and the anchor moved to the upper left during Live research. Three sources entered together, redistributed into seven surfaces and yielded to a highlighted comparison and synthesis. Focused synthesis expanded from about 693 to 859 CSS pixels wide, then restored. Surrounding content softened. Live project review moved the anchor right, opened plan, scope and history, added waiting work and a checklist, then finished with a sixth surface showing no results. The enlarged plan touched the speaking strip. Preserve the staged arrivals and focus return. Reserve control, caption and decision space before computing zoom. These were simulated states and sampled frames. No native smoothness or real dispatch was demonstrated.

## Surfaces and narration
*Independent content, durable layout and reversible attention.*

- The scene controller owns normalized bounds, z-order, anchor, focus, pinning and per-window overrides. Each instance has its own ID even for the same URL. Open, position, overlap, resize, focus, minimize, restore, replace or dismiss one or a batch. Fit floating and full-canvas views within safe insets and restore previous bounds on exit. Clamp on DPI/display changes. Keep user moves and avoid covering actionable content. Offer a reset layout command independent of conversation reset.
- Clean by default. Titles and manual actions are separate switches with global defaults and per-card overrides. When enabled reveal actions on hover, focus within or equivalent touch action. Provide a keyboard surface chooser and accessible move/resize. Preserve user input focus during narration. Expose browser origin and sensitive decisions even on clean cards.
- Render typed payloads through reusable primitives. Media supports galleries, stills, GIF/video with pause, accessible descriptions and audio transport. Data covers comparisons, charts with tables, progress with denominators only when known, calendars and timelines. Documents, browser views, run status, optional read-only log and explicit decision cards complete the set. Require source, freshness, content version and loading/error state. Never turn untrusted markup into application controls.
- Bind a cue to utterance ID, segment, surface ID and base layout revision. On actual playback start, stage the group, raise the subject and enlarge within bounds with a fine outline. On end, interruption or error restore only unchanged revisions. Manual move, close or pin wins. Cancel obsolete cues on seek, correction or new turn. With uncertain timing use a static reference. Wait for applied state before saying something is visible. Narrate the implication and show the evidence.

## Browser placement
*Keep ordinary cards free to move even if live browsers need reserved space.*

Prefer live overlap where the [Windows check](delivery.md#early-windows-check) supports it. The permitted alternative anchors each live browser to a non-overlapping region. The anchor constrains placement, not browser interaction. Keep scrolling, typing, navigation, resizing and full-canvas viewing available. Ordinary cards may still overlap one another outside those regions.

When narration focuses a browser, expand it from its anchor and move or resize neighboring cards into the remaining space. Keep the second browser clear. Preserve minimum readable sizes, pinned cards and the control strip. If space runs out, limit expansion and offer full-canvas focus with a clear way back. Never hide an approval or silently close content.

On cue end, interruption or exit, restore untouched bounds. Preserve changes made by the user during narration. Keep the same live instances and keyboard focus unless the user moves focus. Respect reduced motion. The scene controller chooses bounds and the native adapter confirms them. A browser page never positions its neighbors.

## Lotus and activity
*Motion follows real input, work and output independently.*

Atrium's approved visual direction pairs softly luminous pearl white petal faces with satin silver rims and a thin polished silver working ring against deep matte charcoal. Soft directional lighting, restrained reflections and diffused shadows separate the petals. Use translucent graphite surfaces, soft white text and silver secondary text. Check contrast over changing content. Read colors and materials from the [active profile](setup.md#profile-appearance).

Idle petals occupy distinct XYZ poses with individual phases, real perspective, parallax, depth ordering and an oblique camera about 45° above and to one side. Disperse until the flower is hard to recognize. On activation move camera and pieces together to a registered frontal lotus in about one second. Reverse from the currently rendered pose. Keep container motion independent so the lotus travels between center and free corners without restarting assembly. Precompute endpoints, decode the chosen tier and prepare transforms before first use. Check settled registration before swapping originals. Never hide first-use lag behind a fake wake.

| Evidence | Display |
|---|---|
| Microphone open or speech output playing | Distinct listening contour or soft speaking pulse with text. Keep a separate cloud badge. |
| Accepted active computation, search, tool or skill creation | Slightly shrink and dim the assembled lotus. Fade in a slowly rotating ring. Expand and fade the ring on work exit, easing back to normal scale. Same behavior in the corner. |
| Waiting on worker or decision | Stationary segmented arc or distinct approval marker and reachable action. |
| Terminal receipt or lost link | Brief completion, persistent failure with recovery, or disconnected with last known time. Never imply success from silence. |

Use a line below center or beside the compact emblem. Prioritize unconfirmed connection and failures, then decisions, active work, waiting and conversational cues. Keep unresolved counts accessible together. Summarize parallel work by verified counts, with an expandable activity history. Text and static state glyphs replace motion when requested. Music yields to all of these states.

## Artwork review
*Give the owner a direct comparison of both poses before choosing the final lotus.*

1. **Concept selection.** Use more petals than the initial studies, layered in distinct tiers. Compare the exploded idle pose on the left and assembled front view on the right. Also show full desktop views at rest, listening and presenting content with the lotus in a corner. Record feedback on the density and silhouette of both poses. The precise petal count remains open. Selecting a study authorizes refinement only.
2. **Final review.** Present the actual candidate using the same registered 3D pieces in both poses. Show the oblique idle view, mid-assembly, frontal lotus, reversal, working ring and 64 px corner state under the approved lighting. Check depth, seams and petal correspondence. The scattered pose should conceal the flower. At 64 px the outer silhouette and separate inner tiers should remain readable beside content. A still concept cannot establish motion or registration.
3. **Adoption.** Record explicit owner approval against the reviewed artwork revision and motion before adopting it as the default. Keep unapproved concepts private. Return material changes to geometry, finish or motion for review.

## Emblem packages
*Versioned creative assets, optional authoring and safe activation.*

Proposed v1 is data only. Manifest fields include format major/minor, minimum renderer, package ID/version, attribution and rights, source dimensions, units, origin, scale, center/dock anchors, camera poses and preview hashes. Each unique piece declares asset digest and local path, resolution tiers or bounded mesh, pivot, material slot, group, paint order, assembled and exploded position/rotation/scale, depth, timing and optional band/gain. Provide semantic state mappings including working and transitions or explicitly inherit the platform fallback. No arbitrary shaders, scripts, remote loads or external SVG resources.

An emblem defines stable material slots, their editable parameters and safe defaults. For example, several petals can share a face slot while their rims use another. A [profile](setup.md#profile-appearance) supplies overrides without modifying geometry or source assets. Mark fixed artwork explicitly and disable unsupported controls. Preview and activation must use the same resolved materials. Changing a finish must not require regenerating or duplicating the emblem.

Start with proposed limits of 128 pieces, 2048 pixels per raster edge, 32 MiB unpacked files and 128 MiB decoded active textures. Bound mesh complexity to 100k triangles total. Reject path escapes, links, duplicate IDs, missing assets, nonfinite transforms, cycles, unknown major versions and budget violations before activation. Crop registered fragments or lower tiers when needed. Compare assembly against the original at full and dock scale, check holes, seams, occlusion, silhouette, reversal, first wake and resize on hardware. Approve visual changes explicitly.

Package an authoring skill and constrained tools separately. Given an authorized image or description, propose semantic seams and protected elements, distinguish extraction from redraw, prepare registered pieces, preview both poses and motion, validate and request approval of the exact digest. Install side by side in Settings. Switch live after preparation, preserve profile and previous version, revert atomically on failure or user request.

Optional music uses one local tap, downmix and windowed FFT shared across pieces. Smooth band energy with attack/release, clamp displacement, glow and scale, prohibit high-contrast flashes. Opt in with source and intensity, suspend on mute, permission loss, reduced motion or hidden canvas. Never replay, store or upload captured music. Evaluate shared-mode [WASAPI loopback](https://learn.microsoft.com/en-us/windows/win32/coreaudio/loopback-recording) for a selected output and [Core Audio taps](https://developer.apple.com/documentation/coreaudio/capturing-system-audio-with-core-audio-taps) with usage description and system consent on supported Macs. Disclose mixed system audio, prefer app-specific capture where supported, and exclude assistant audio or pause during speech. Denial or protected content leaves normal motion. Measure off, silent and active deltas separately.
