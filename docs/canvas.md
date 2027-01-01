# Workspace and motion

## Everyday use
*Open Memory, Settings or Statistics from the workspace in one navigation action.*

Start on a spacious, matte canvas with a suspended lotus sized to the available space. Use small, quiet menu and settings icons and a compact voice control strip. Preserve generous input targets, keyboard focus and clear active microphone states as the visible controls shrink. Keep model identity discreet. No standing chat pane, title, recommendations, footer, terminal grid or oversized toolbar. Show live captions, keyboard input and expanded conversation independently on demand. A short floating caption follows the spoken phrase. Announce real listening and cloud capture even when captions are hidden.

[Memory](memory.md#memory-view), Settings and Statistics have dedicated navigable views with Back restoring canvas focus and layout. Support direct user navigation and authorized assistant opening. No preference editing from a remote page. Keep visible focus, meaningful names, contrast, keyboard shortcuts with discoverable alternatives, Escape, screen-reader status and motion reduction. Never hide Stop or an outstanding decision behind clean mode.

**Design evidence.** In the [interactive prototype](https://atrium-workspace-prototype.thomasdanielsson03.chatgpt.site/) at 1920 × 911, translucent scattered petals converged and the anchor moved to the upper left during Live research. Three sources entered together, redistributed into seven surfaces and yielded to a highlighted comparison and synthesis. Focused synthesis expanded from about 693 to 859 CSS pixels wide, then restored. Surrounding content softened. Live project review moved the anchor right, opened plan, scope and history, added waiting work and a checklist, then finished with a sixth surface showing no results. The enlarged plan touched the speaking strip. Preserve the staged arrivals and focus return. Reserve control, caption and decision space before computing zoom. These were simulated states and sampled frames. No native smoothness or real dispatch was demonstrated.

## Surfaces and narration
*Independent content, durable layout and reversible attention.*

**Local review.** Choose **Narrate cards** with a local voice to read the visible cards in order. Speech playback drives the outline, caption and temporary enlargement. Pin a card to keep its size and position during review. Moving, resizing or changing a card ends narration. **Stop narration** leaves background work running. Pins and local file selections last only for the current view.

For `gallery`, `gif`, `audio` and `video` cards, select local files up to 64 MiB each (up to 12 images per gallery). Audio and video accept an optional local WebVTT file up to 256 KiB. Playback is manual. Narration uses supplied text, browser titles and chart summaries. It announces missing samples and does not analyze media or page contents.

- The scene controller owns normalized bounds, z-order, anchor, focus, pinning and per-window overrides. Each instance has its own ID even for the same URL. Open, position, overlap, resize, focus, minimize, restore, replace or dismiss one or a batch. Fit floating and full-canvas views within safe insets and restore previous bounds on exit. Clamp on DPI/display changes. Keep user moves and avoid covering actionable content. Offer a reset layout command independent of conversation reset.
- Clean by default. Titles and manual actions are separate switches with global defaults and per-card overrides. When enabled reveal actions on hover, focus within or equivalent touch action. Provide a keyboard surface chooser and accessible move/resize. Preserve user input focus during narration. Expose browser origin and sensitive decisions even on clean cards.
- Render typed payloads through reusable primitives. Media supports galleries, stills, GIF/video with pause, accessible descriptions and audio transport. Data covers comparisons, charts with tables, progress with denominators only when known, calendars and timelines. Documents, browser views, run status, optional read-only log and explicit decision cards complete the set. Require source, freshness, content version and loading/error state. Never turn untrusted markup into application controls.
- Bind a cue to utterance ID, segment, surface ID and base layout revision. On actual playback start, stage the group, raise the subject and enlarge within bounds with a fine outline. On end, interruption or error restore only unchanged revisions. Manual move, close or pin wins. Cancel obsolete cues on seek, correction or new turn. With uncertain timing use a static reference. Wait for applied state before saying something is visible. Narrate the implication and show the evidence.

## Browser placement
*Keep ordinary cards free to move even if live browsers need reserved space.*

Use anchored webviews on Windows. The [layout lab](delivery.md#early-windows-check) showed that overlapping native browsers could cover an ordinary card and intercept its input. Reserve a separate region for each browser. Keep scrolling, typing, navigation, resizing and full-canvas viewing available. Ordinary cards may still overlap one another outside those regions.

When narration focuses a browser, expand it from its anchor and move or resize neighboring cards into the remaining space. Keep the second browser clear. Preserve minimum readable sizes, pinned cards and the control strip. If space runs out, limit expansion and offer full-canvas focus with a clear way back. Never hide an approval or silently close content.

On cue end, interruption or exit, restore untouched bounds. Preserve changes made by the user during narration. Keep the same live instances and keyboard focus unless the user moves focus. Respect reduced motion. The scene controller chooses bounds and the native adapter confirms them. A browser page never positions its neighbors.

With `--workspace-mcp`, a browser card's `source` is an HTTPS URL with a dotted hostname and no credentials, or `atrium:sample` for the local fixture. Opening a card presents the address for review. Only a local click starts the private WebView2 instance. Changing the content requires fresh approval. Two cards can show the same address independently. Cross-origin navigation, device permissions, downloads and pop-ups are blocked. A blocked request is marked on that card. Review the source before opening a replacement.

Use `focus` to expand the anchor, `full` for the whole safe area and `restore` to return. A snapshot reports each live page's status, focus, denied requests and measured bounds without exposing its contents. A layout receipt confirms geometry separately from page readiness.

## Lotus and activity
*Motion follows real input, work and output independently.*

Atrium's approved visual direction pairs softly luminous pearl white petal faces with satin silver rims and a thin polished silver working ring against deep matte charcoal. Soft directional lighting, restrained reflections and diffused shadows separate the petals. Use translucent graphite surfaces, soft white text and silver secondary text. Check contrast over changing content. Read colors and materials from the [active profile](setup.md#profile-appearance).

Idle petals occupy distinct XYZ poses with individual phases, real perspective, parallax, depth ordering and an oblique camera about 45° above and to one side. Disperse until the flower is hard to recognize. On activation move camera and pieces together to a registered frontal lotus in about 1.2 seconds. Reverse from the currently rendered pose. Keep container motion independent so the lotus travels between center and free corners without restarting assembly. Precompute endpoints, decode the chosen tier and prepare transforms before first use. Check settled registration before swapping originals. Never hide first-use lag behind a fake wake.

| State | Evidence | Display |
|---|---|---|
| Idle | No foreground interaction | Scattered petals drift at different depths. Show passive wake, mute or device loss separately. |
| Listening | Confirmed capture of a user turn | Assemble the lotus. Show an input contour with a microphone indicator and the actual local or cloud destination. Passive wake monitoring alone never counts. |
| Thinking | Accepted active computation, search, tool or skill creation | Gently shrink and dim the assembled lotus as a thin silver ring turns. Expand and fade the ring on work exit. Show the observed activity without an invented completion percentage. |
| Audio visualizer | Opted-in local playback analysis | Apply the optional [audio visualizer](#audio-visualizer) to Idle. Keep the same scattered pose, with translucent petals, individual glints and a bass wave. Pause for conversation, work or alerts. Never treat playback as a wake or permission to listen. |
| Talking | Actual assistant speech playback | Pulse the assembled petals softly with the outgoing voice. Stop on playback end, mute or interruption. Text generation and queued audio alone do not trigger this state. |

Derive independent signals from [runtime events](runtime.md#activity-and-delegation). Preserve a visible input indicator during simultaneous listening and talking. On interruption stop speech cues and retain actual input and work status. Show a separate active-work count while talking. When speech ends, return to Thinking if computation continues. Keep waiting workers visible with a stationary arc and decisions reachable. Prioritize disconnection, failure and approvals over decorative effects. Only a terminal receipt can show completion.

Use the same meanings in center and corner placements at the [selected size](setup.md#emblem-size). Offer text and static glyphs for reduced motion. Show a status line below the center or beside the corner emblem. Keep expandable activity history accessible. Preview samples in Settings must never emit runtime events, open devices or start paid work.

## Artwork review
*Preserve the approved design and motion while checking the actual rendered result.*

1. **Approved reference.** Retain the fuller, layered lotus, spacious workspace, discreet controls and reversible assembly from the deep idle arrangement. The reviewed study used 23 petals and about 1.2 seconds to assemble. Use these as the starting reference. Idle, Listening, Thinking, Talking and the optional [audio visualizer](#audio-visualizer) are approved. Start at the [selected sizes](setup.md#emblem-size).
2. **Implementation check.** Compare the same registered 3D pieces at idle, mid-assembly, frontal rest and reversal. Check all five states at center and in a corner. Inspect depth, seams, silhouette and inner tiers at 64 px beside real content. Verify reduced motion and a resize during assembly. Preserve the active pose and keep controls reachable.
3. **Changes.** Keep studies private. Return substantial departures from the approved appearance or motion to the owner for review. Approval of the built-in design does not activate imported packages.

## Emblem packages
*Versioned creative assets, optional authoring and safe activation.*

Proposed v1 is data only. Manifest fields include format major/minor, minimum renderer, package ID/version, attribution and rights, source dimensions, units, origin, scale, center/dock anchors, camera poses and preview hashes. Each unique piece declares asset digest and local path, resolution tiers or bounded mesh, pivot, material slot, group, paint order, assembled and exploded position/rotation/scale, depth, timing and optional band/gain. Map [all five activity states](#lotus-and-activity) and their transitions or explicitly inherit the platform fallback for each missing mapping. No arbitrary shaders, scripts, remote loads or external SVG resources.

An emblem defines stable material slots, their editable parameters and safe defaults. For example, several petals can share a face slot while their rims use another. A [profile](setup.md#profile-appearance) supplies overrides without modifying geometry or source assets. Mark fixed artwork explicitly and disable unsupported controls. Preview and activation must use the same resolved materials. Changing a finish must not require regenerating or duplicating the emblem.

Start with proposed limits of 128 pieces, 2048 pixels per raster edge, 32 MiB unpacked files and 128 MiB decoded active textures. Bound mesh complexity to 100k triangles total. Reject path escapes, links, duplicate IDs, missing assets, nonfinite transforms, cycles, unknown major versions and budget violations before activation. Crop registered fragments or lower tiers when needed. Compare assembly against the original at full and dock scale, check holes, seams, occlusion, silhouette, reversal, first wake and resize on hardware. Approve visual changes explicitly.

Package an authoring skill and constrained tools separately. Given an authorized image or description, propose semantic seams and protected elements, distinguish extraction from redraw, prepare registered pieces, preview both poses and motion, validate and request approval of the exact digest. Install side by side in Settings. Switch live after preparation, preserve profile and previous version, revert atomically on failure or user request.

**Local v1 implementation.** Open Settings → Appearance → Emblem library. Download the bundled authoring skill there. Choose an authorized static PNG or a data-only JSON export. Review the color-coded cuts and credit, try Assembled and Exploded, preview all five samples, then check the corner and center. Approval binds the exact SHA-256 of the UTF-8 package shown in the preview. Each assistant keeps up to four local versions, subject to device quota. Revert swaps the last pair. Restore lotus switches to the built-in artwork. Neither action modifies the assistant package.

The initial format deliberately uses a narrower contract than the proposed general manifest. The source PNG must have 2–2048 pixels per edge and at most 4 MiB. The approved JSON holds one RGBA plane fitted within 384 × 384, a byte per pixel assigning visible pixels to 2–23 pieces, credit, rights, version and material selection. The renderer supplies anchors, crop pivots, poses, camera and the explicit inheritance of every motion state. Fixed preserves artwork colors. Profile uses the face, rim and finish of the selected assistant or mode. Satin-only requires explicit fallback consent. No external files, shaders, scripts, meshes, embedded instructions or legacy runtime packages are loaded.

Extraction follows disconnected islands. A dominant silhouette uses a protected center and radial seams. Review proposed boundaries on text or complex art and refine the exported ownership map before approval when needed. For private legacy conversion, flatten an authorized still locally, compare the new cuts and motion against the reference, and retain the original. Legacy animation, hidden layers and procedural materials cannot be recovered from a still.

## Audio visualizer
*An optional effect on Idle that leaves the assistant available.*

Under **Settings → Profiles → Appearance → Audio visualizer**, offer an off-by-default switch, playback source and intensity. Keep the idle geometry, depth and individual drift. Darken the profile material slightly and make it translucent. Let different petals briefly light up and fade with their assigned bands. Limit simultaneous highlights and avoid high-contrast flashes. In silence, let the petals drift without pulses. Turning the effect off restores the ordinary idle finish.

On each distinct bass hit, send a wave from the center outward. Nearby petals move first. More distant petals follow. Let the petals coast apart, then ease back much more slowly to their moving idle positions. A new hit during the return pushes them outward again from the current pose. Bound the total excursion at both sizes. A sustained low tone must not keep launching waves. On interaction, work or alerts, yield immediately and discard old pulses.

Use one local tap, downmix and windowed FFT shared across pieces. Smooth the bands and limit displacement, glow and scale. Suspend on mute, permission loss, reduced motion or hidden canvas. Never replay, store or upload captured music. Evaluate shared-mode [WASAPI loopback](https://learn.microsoft.com/en-us/windows/win32/coreaudio/loopback-recording) for a selected output and [Core Audio taps](https://developer.apple.com/documentation/coreaudio/capturing-system-audio-with-core-audio-taps) with usage description and system consent on supported Macs. Disclose mixed system audio, prefer app-specific capture where supported, and exclude assistant audio or pause during speech. Denial or protected content leaves normal motion. Measure off, silent and active deltas separately.

**Current scope on Windows.** In WebView2 with media capture and Web Audio, select local audio or video and enable analysis for this profile session. Atrium follows one playing local file card of that kind until it becomes ineligible. Changing kind clears consent. Re-enable after a failed tap. Player mute or zero volume, hidden windows, reduced motion and assistant activity suspend analysis. System volume and device mute are outside this player-level control. Bass motion can be switched off independently. The native Windows system mix has no start permission. Other platforms remain disabled pending qualification.

**Windows smoke measurement (#25).** A muted, isolated release WebView2 used a synthetic local audio element with the card marker. For each four-second interval, divide the renderer's DevTools TaskDuration delta by elapsed time. The effect off with a tone took 1.04%, enabled with silence 1.74% (+0.70 percentage points) and enabled with a 94 Hz tone 1.68% (+0.64 points). End-of-interval JS heap was 5.46, 4.58 and 6.11 MB respectively (−0.88 and +0.65 MB vs off). These short samples include garbage collection and scheduling noise. Repeat with actual cards, sustained workloads, process-tree and GPU measurements and visual review at both sizes in #49.

The same trial detected isolated 94, 500, 1500 and 7000 Hz tones. At analysis ticks, at most one capture track was live and no analyzer path connected to an audio destination. Player mute and reduced motion released the track. Forced track loss cleared consent. This trial did not assess speaker output, device-level capture or protected content.
