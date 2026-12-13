# Task 2 independent frontend review — 2026-11-14

Scope: supplied three-file diff, current CentralTermFieldForm, dealVersionUsage runtime tests, helper/runtime tests, and narrowly referenced app navigation/API validation needed to verify integration. No tests rerun, browser, product edits, or agents. Frontend agent's final test work was in progress.

## Verdict

Spec compliance: **changes required**. Main architecture follows the approved design: explicit view/edit/new modes; fresh detail + usage on editing entry; fail-closed timestamp matching; local definitions persisted only by one final save; preserved dirty values/frozen source; explicit first-use conflict recovery; no silent stale fork; compact version selector; source snapshot behavior; authoritative response adopted across reload failure. Three concrete gaps below remain, including approved leave-page protection.

Quality: **changes required**. Core state boundaries are sound and new tests cover useful failure paths. Dense compressed JSX makes subtle state invariants expensive to review, but that alone is not a blocker. Remaining controls should align with the actual API contract rather than accepting changes guaranteed to fail.

## Findings

### P1 — Leaving this CRM page through app navigation silently discards dirty edits

Location: `ZaminexF/src/features/crm/components/DealVersionBuilder.tsx:37` and DealTypesPage local navigate handling.

The only outward protection is beforeunload. The app's `navigate` callback (`ZaminexF/src/app/App.tsx:213-265`) performs history.pushState + setPage, and its popstate handler also changes page directly. Neither unloads the document or consults DealTypes dirty state. CrmPages renders DealTypes without a route-leaving guard. Editing a field/creating an unsaved local definition, then choosing another sidebar page or browser Back unmounts the editor and loses data without confirmation. This violates the approved explicit cancel/version-switch/leave-page protection even though local type/version/tab transitions and actual window reload are guarded.

Integrate dirty registration with the app navigation/popstate boundary, preserving pending destination and offering continue-editing vs confirmed discard. Add a runtime integration test that dirties a builder, attempts an actual app-page transition, cancels, and verifies the same inputs remain; repeat for confirmed discard and Back. Do not claim beforeunload is SPA navigation coverage.

### P2 — Editable unit control produces payloads the server always rejects

Location: DealVersionBuilder field detail unit input and updateField; fieldSelections helper.

Existing nonsemantic central fields expose editable unit. The API's build_terms_schema requires selection.unit === definition.unit, so any change is guaranteed 400, while UI gives no independent-definition instruction. Local definitions have the same problem: changing the detail unit updates BuilderField.unit but leaves BuilderField.new_definition.unit frozen. Saving then creates the old-unit central definition and submits a different-unit selection, causing rollback/400. Example: create local field with unit 'متر', add to form, change detail unit to 'سانتی‌متر', save.

Make existing central units readonly with a clear independent-definition path. For local unpersisted fields, synchronize the embedded new_definition unit when editing (or keep unit editing inside the local definition step and make details readonly). Test actual serialized local definition + selection agreement, not only callback invocation.

### P2 — Local field creation permits an inactive definition that cannot be saved into its form

Location: `ZaminexF/src/features/crm/components/CentralTermFieldForm.tsx`, unconditional 'قابل انتخاب برای نسخه‌های تازه باشد' checkbox.

The local variant inherits the active checkbox. Unchecking it and adding to form produces new_definition.is_active=false. save_form creates that inactive definition, then build_terms_schema filters definitions with is_active=True and rejects the selected field. The user is allowed to create a form row that final save can never accept, and there is no detail control to reactivate its embedded definition.

Hide the active checkbox in local variant and require is_active=true for a definition being attached to this form, or provide coherent supported semantics. Preserve the checkbox for standalone central management. Add a regression covering local creation and successful final payload.

## Additional validation notes

- `begin` guards duplicate requests with a ref, validates coherent timestamps, and refreshes authority before freezing edit source. HTTP code preservation distinguishes version_used and version_stale and retains inputs.
- Save response override/adopted state protects successful server mutations against failed general reloads. Background failure correctly removes usage permission.
- Local preview option IDs are excluded from new_definition payload; version-local label override is serialized independently.
- Source snapshot is shown until an explicit behavior revision change; unchanged behavior_revision is omitted from save, preserving historical source semantics.
- New runtime tests meaningfully cover missing metadata, edit-entry refresh, frozen source, inline cancellation, conflict recovery, and reload failure. At review time older dealTypesNavigation runtime tests still referred to removed draft/builder controls; final test agent may be updating these. This report does not assert suite pass/failure.
- No visual acceptance is claimed. No backend fixes were re-reviewed in this task.
