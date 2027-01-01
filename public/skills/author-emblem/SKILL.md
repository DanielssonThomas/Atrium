---
name: author-emblem
description: Prepare a data-only local emblem in Atrium from an authorized static PNG or an approved design. Guide the owner through reviewing the exact digest and reverting the switch.
---

# Prepare an Atrium emblem

1. Confirm ownership or permission and ask which details must remain intact. For a design request, obtain an approved original static raster first. Do not fetch artwork, reconstruct hidden pixels or import private legacy projects automatically.
2. Keep the original unchanged. Export a transparent PNG without metadata, at most 4 MiB and 2048 pixels per edge. Use a short descriptive filename and credit. The working tier fits inside 384 × 384. For legacy art use only a flattened authorized copy. Never execute the old package.
3. In Settings → Appearance → Emblem library, choose the PNG, credit and permission. Select Fixed to preserve the original palette, Profile to shade the face and rim from the active assistant or Satin for an explicitly limited material. Approve only the preview step.
4. Inspect the piece map. Automatic extraction preserves disconnected islands up to the piece limit. A dominant shape gets a protected center and radial cuts. This is a geometric suggestion. If a seam crosses a protected feature, decline, refine the boundaries locally and review again. Never label inferred parts as recovered source layers.
5. Export the candidate if precise masking is required. Edit only the label bytes described below and increment the version. Reimport the JSON and recheck all visible pixels against the tier. Do not add code, external paths or live resources.
6. Compare Assembled and Exploded. Try all five motion samples at the configured center and corner sizes. Reverse a transition, inspect silhouette, overlap, alignment and gaps, and confirm the selected material. No device or model call is needed.
7. Give the owner the credit, version, SHA-256 digest and any fallback before they choose Approve and activate. A changed digest requires fresh review. Never activate on the owner's behalf. Check that the previous version can be restored using Revert or Restore lotus.

## Local package contract

One compact UTF-8 JSON object, up to 1,000,000 bytes. Use the export as the template. The format is `atrium-emblem/1.0`, renderer `scatter/1`, inherit `all`, rights `authorized`. All states and transitions come from the platform. Name and credit are trimmed strings of 1–80 characters. Version is a positive integer. Material is `fixed`, `profile` or `satin`. The latter two share the assistant's face and rim colors. Unmodified Atrium uses pearl and silver.

Width and height are integers of 2–384. Pixels are standard base64 RGBA8 bytes in top-left row order. Labels are standard base64, one unsigned byte per pixel in the same order. Only fully transparent pixels use zero. Every other pixel belongs to exactly one ID from 1 through pieces, with every ID present. Use 2–23 pieces. Their bounding boxes define the pivots. The renderer owns center and corner framing, poses, depth, timing and audio bands. There are no separate asset references or executable extensions.
