# Task 2 scoped re-review — 2026-11-14

Scope: previous three findings and the newly introduced navigation guard with actual App/notification integration. Frozen current source inspected. No browser, tests rerun, product edits, or agents. Targeted test/lint passes were reported by the owning agent; broad frontend/build execution was ongoing.

## Verdicts

Spec compliance: **changes required** for the new history-position integration issue below. Original unit/inactive-definition findings are resolved. Main app navigation, notification navigation, and the ordinary one-step indexed Back path now ask the page-owned discard modal before abandoning input, closing the original silent-unmount gap on those paths.

Quality: **changes required** for one concrete history-state invariant violation. Canonical requestAppNavigation with a page-owned dialog is a sensible minimal boundary, but indexed Back restoration must account for every existing application history writer.

## Original findings resolved

- Units are now readonly for both central selections and newly added local rows, with an explicit instruction to create an independent field for a different unit. Definition creation still provides unit input before adding. This prevents top-level unit/new_definition mismatch and unsupported central-unit overrides.
- Local CentralTermFieldForm hides the active checkbox and explicitly emits is_active=true; standalone catalog management keeps its active control.
- DealTypes registers a navigation blocker while builder/local input or behavior changes are dirty. App.navigate and notificationTarget.openWorkPath call requestAppNavigation before mutations. The page owns continue-editing vs discard. createGuardedPopState restores the accepted indexed entry while asking and replays after discard; the provided tests exercise local page transitions, one-step Back, and notifications with inline input.

## P2 — Existing history writers violate the new position/distance invariant

Location: `ZaminexF/src/shared/lib/appNavigationGuard.ts`, target.position - accepted.position and history.go(-delta).

The new guard assumes each physical history entry increments __zaminexNavigationPosition by exactly one, and replaceState preserves it. Existing application callers still violate this:

- shared/lib/pageQuery.ts:17 pushes a new physical entry by copying window.history.state unchanged, duplicating its position.
- PropertyCasesPage.tsx:81, PropertyRegisterPage.tsx:176 and PublicPropertyFilesPage.tsx:70 replace state with {}, erasing its position.
- App.tsx add-property canonicalization also replaces state without retaining the position.

Concrete supported sequence: a list produces multiple query-history entries with the same position through usePageQuery, then navigation to DealTypes uses pushAppHistory and the user edits. Selecting an earlier list entry through browser history traversal/back-menu crosses several physical slots but the calculated delta is only one. Cancellation calls history.go(1), restores an intermediate list URL instead of the dirty editor URL, and swallows that popstate as if restoration succeeded. The rendered dirty editor and address/history now disagree; confirmed replay can also target the wrong slot. Reset positions from replaceState produce the same incorrect-distance problem.

Route all app-owned history pushes through an incrementing helper; route state replacement through a helper that preserves position, and ensure accepted route snapshots remain coherent. Add a regression with duplicate-query-entry history / multi-entry traversal before a dirty editor, asserting cancel restores the exact editor URL and confirm replays the exact intended target. Existing tests use exclusively pushAppHistory-created entries and cannot catch this integration issue.

No other new actionable finding identified in the reviewed fixes. This is not a broader UI or backend audit.
