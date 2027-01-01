# Windows preview

## Offline maintenance
*Manage one trusted Windows x64 preview and one previous package under the current account.*

Use Windows PowerShell 5.1 or PowerShell 7 with WebView2 already available. Run from the checkout. The preview copies files locally and creates a per-user Start shortcut. It does not install WebView2, provision Hermes, update Axiom or contact an update service. Verify the source independently before using it. Keep the unpacked package for offline repair.

Supply the release `Atrium.exe`, runtime DLLs, model folders and third-party notices together. Keep the matching ONNX Runtime and sherpa-onnx DLLs beside the executable. Include `models/ggml-tiny.en.bin`, `models/ggml-base.en.bin` and the English detector's encoder, decoder, joiner, tokens and BPE model under `models/wake`. Additional model files stay in the package. Source hashes detect changed files during staging. The local receipt detects later differences and cannot establish publisher identity or model compatibility.

Close Atrium before maintenance. Check pending work separately in Hermes. These commands illustrate independent actions. Replace the sample package path with the trusted local folder for that action.

```powershell
$package = 'D:\Packages\Atrium'
.\tools\windows\install.ps1 -Source $package
.\tools\windows\install.ps1 -Action Verify
.\tools\windows\install.ps1 -Action Upgrade -Source $package
.\tools\windows\install.ps1 -Action Repair -Source $package
.\tools\windows\install.ps1 -Action Rollback
.\tools\windows\install.ps1 -Action Uninstall
```

| Action | Effect |
|---|---|
| Install | Refuse an existing installation, previous package or shortcut. Check the staged copy before activating it at `%LOCALAPPDATA%\Programs\Atrium`. |
| Verify | Check the current package, any rollback package and shortcut target. Record the executable SHA-256 and whether a previous version exists. |
| Upgrade | Supply a different trusted package. Keep the active version in `Atrium.previous` and retire the older rollback copy. |
| Repair | Supply the exact original package. Restore missing files or a missing shortcut without rotating the rollback copy. |
| Rollback | Exchange the current and previous packages. A second rollback exchanges them again. Check profile compatibility before reopening. |
| Uninstall | Remove both managed packages and the shortcut. Keep profiles, journals, drafts, WebView data and independent Hermes services. |

Unexpected files, modified payloads, redirected package folders, foreign shortcut targets and missing receipts require manual review. Preserve those files and keep a separate profile backup. For an older preview with no receipt, close it, move the whole old package and its shortcut aside, and perform a fresh install. Never move or delete the journal to repair an application package. Activation failures unwind completed renames. After a power interruption, keep any temporary sibling folders until you identify the last intact package.

## Candidate review
*Keep release decisions tied to the exact installed executable and the enabled feature set.*

The Windows preview targets x64 with WebView2. Check [setup](setup.md#guided-first-run) and the [delivery requirements](delivery.md#delivery-practice) for prerequisites. The current preview remains unapproved for distribution. Signed update verification, clean installation with runtime provisioning, owner review and the [performance gate](delivery.md#measurement-plan) remain open. No Mac result follows from these checks.

Use [the release testing issue](https://github.com/DanielssonThomas/Atrium/issues/51) for redacted results. Start a new record whenever the executable, packaging, policy or enabled capabilities change.

1. Record the source commit, executable and package hashes, OS edition, architecture, WebView2 version, Hermes and model versions, enabled features and disabled paths. Include the results of `./tools/verify.ps1` and unresolved failures.
2. On a clean standard-user account, check installation and denied access. Repeat offline repair, upgrade, rollback and uninstall with a disposable profile, journal entry and draft. Compare their contents after each step.
3. Exercise project evidence, day planning and interruption with real receipts. Check keyboard navigation, focus restoration, screen reader announcements, scale and reduced motion.
4. Repeat [desktop lifecycle](runtime.md#desktop-lifecycle) checks during a turn, an independent worker and a pending decision. Reconcile admissions, cancellations and effects outside the viewer. Require no lost work, duplicate dispatches or unintended approvals.
5. For each enabled coding route, verify the [loaded release in every worker](reuse.md#worker-verification). Show a valid parent and mismatched child. The child must be denied before a model request, tool use or workspace access. Keep routes without that evidence disabled.
6. Record outstanding retests, excluded capabilities and the owner's decision. A passing fixture or local trial cannot authorize publication.
