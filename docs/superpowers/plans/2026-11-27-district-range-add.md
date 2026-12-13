# District range add implementation plan

**Goal:** Attach a newly created district to only the ranges selected for that submission.
**Architecture:** Optional write-only rangeIds on district creation; scoped minimal range_options action; atomic validation and M2M additions. No persisted default and no city-wide expansion.
**Tech Stack:** Existing Django/DRF/PostgreSQL and React/Vitest.
**Spec:** docs/superpowers/specs/2026-11-27-district-range-add-design.fa.md

## Constraints and rulings
- Execute inline in the existing dirty project branch to preserve the running local source and unrelated work; no commit/push, no new dependencies or browser tests.
- User approved the concrete behavior and requested no repeated approval; proceed without asking for another plan approval.
- Permission operation and data scope are separate. basics.manage and scope.edit required; no scope.view needed for minimal operation-specific choices.

## Review focus
Unauthorized role, foreign/inactive range, permission revoked after choices load, failure preserving draft, next submission without inherited selection.

## Task 1: Atomic server contract
- [x] Add tests in ZaminexB/apps/basics/tests/test_district_range_add.py for selected-only attachment, normal create, invalid/foreign/inactive mixed IDs with zero partial writes, revoked edit permission, scoped options and create-only field.
- [x] Run tests on dedicated PostgreSQL; verify missing feature fails before implementation.
- [x] Add basics/district_ranges.py for shared scoped editable choices and validation; update DistrictSerializer and DistrictViewSet for rangeIds, options and atomic create.
- [x] Re-run new tests and existing geography/range tests. Keep evidence under docs/data/district-range-add-2026-11-27/.

## Task 2: Per-submission UI
- [x] Add runtime tests under features/districts for opt-in, multiple selections, next submission reset, ordinary create, request failure/retry, missing/revoked permission and pending state.
- [x] Verify red before product edits.
- [x] Update DistrictsPage using PermissionProvider, native labeled checkbox controls, search, error/loading/empty and retry; add request preflight classification for range_options.
- [x] Run runtime tests and permission regressions; build existing frontend.

## Task 3: Review and handoff
- [x] Review source delta against the pre-turn snapshots, permission/scope and atomicity tests; run check and migration check without mutating live data.
- [x] Record exact files, outcomes and limitations in WORK-STATUS and DEVELOPER-HANDOFF; update DESIGN.md behavior rule and implementation evidence.
- [x] Activate local assets/backend only after verification; no external deploy or live district creation.
