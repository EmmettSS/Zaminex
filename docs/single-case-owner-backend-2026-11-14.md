# Backend single responsible person — 2026-11-14

## Exact files changed in this subtask
- `ZaminexB/apps/crm/services/supply_workflow.py`: validates one responsible identifier (accepting `case_owner` or legacy `assigned_to`, rejecting conflict/invalid IDs); create normalizes the selected responsible person before automatic/manual assignment; synchronizes case owner, active appraisal cycle and owner audit history on explicit assignments; reassignment changes both columns; owner change delegates full task/deadline/version reassignment under existing owner permission; reopen accepts a single person and preserves prior cycles/history; new property and completion consultant uses operational `assigned_to` on historical mismatches.
- `ZaminexB/apps/crm/services/__init__.py`: initial assignment validates conflicting payload and always synchronizes both responsibility columns, active cycle and owner history instead of only filling an absent owner. Inquiry behavior remains independent.
- `ZaminexB/apps/crm/views.py`: property lead acceptance and assign endpoint accept canonical owner-only input or legacy assignee input and reject conflicting payloads. Existing change-appraiser endpoint remains compatible alias: underlying service now changes both columns, tasks and cycle together.
- `ZaminexB/apps/crm/workflow_policy.py`: automatic assignment reads the shared single-person validator. Policy values/defaults were not changed. File already existed as untracked work before this subtask.
- `ZaminexB/apps/crm/tests/test_single_case_owner.py`: new 7 no-DB contract tests for canonical/legacy/equal/conflicting/invalid IDs.
- `ZaminexB/apps/crm/tests/test_supply_lifecycle.py`: adjusts superseded independent-owner expectations and adds single-owner integration checks for initial assignment, owner change/task cancellation/cycle sync, owner-only manager creation, conflict rollback, legacy endpoint alias, legacy mismatch property writes, overdue explicit renewal and consultant automatic/manual reception policy.

No shared documentation edited by subagent. Existing extensive source changes were preserved and are not attributed to this subtask. No migration/schema/config/dependency or real application database change. No browser, commit, push, service restart or deployment. Existing isolated PostgreSQL fixture `/tmp/zaminex-supply-utf8-pg`, port 40520, was started for test-only use; sandbox socket access required and received auto-review approval. Test settings `/tmp/zaminex_supply_test_settings.py` target Django test DB `test_supply_case` on this isolated fixture; this is not the product DB.

## Behavior and historical compatibility
- New explicit assignment/create/change/reopen keeps `case_owner == assigned_to`; old raw columns and historical cycles are not migrated on reads.
- For a legacy mismatch, `assigned_to` remains the operational authorized person; new property and completion use this same person. Raw historical `case_owner` remains serialized unchanged; frontend must display operational `assigned_to`.
- Owner change uses provided `due_at`, or preserves a valid current due. Expired due requires an explicit future date, with validation error and no silent extension. Existing owner permission and eligible appraiser/range checks both apply.
- Legacy change-appraiser remains alias for unified reassignment; conflicting fields receive validation error, without writes.
- Consultant-created cases follow existing `auto_accept_property_leads`: True accepts and assigns self, no reception task/event/SMS; False stays pending with reception workflow. No policy default or actual DB setting changed.
- Existing self-notification suppression preserved and tested. No historical notifications removed.

## Actual verification
1. TDD helper RED: 7 tests errored before helper existed; GREEN all 7 passed with direct unittest + django.setup, no DB.
2. Initial isolated PostgreSQL lifecycle + helper + self-notification run: 40/40 passed.
3. Expanded focused final run: **61/61 passed**, 5.203s, five files: `test_single_case_owner`, `test_assignment_notifications`, `test_supply_lifecycle`, `test_direct_assignment_policy`, `test_general_manager_assignment`. Log `/tmp/single-owner-backend-focused.log`.
4. Legacy property-write regression RED: two real-DB tests failed because stale owner was assigned consultant; changed property-write preference to operational assignee; both now pass in final 61. RED log `/tmp/single-owner-legacy-red.log`.
5. Wider assignment run: 66 tests, 9 failures in older mandatory-assignment/deadline API expectations. Separate `/tmp/zaminex-single-owner-baseline-check` copy restored pre-change service/view/policy entry points; the same 9 failures reproduce against the same isolated fixture (9 test methods, 9 reported failures including two subtests). Logs `/tmp/single-owner-backend-tests.log` and `/tmp/single-owner-baseline-regression.log`. These unrelated expectations were not changed.
6. Adjacent dynamic supply/hold/reassignment run: 23 tests, 16 pass, 7 `test_supply_hold` failures due to inherited inquiry creation 403. Exact same 7 failures reproduce on pre-change baseline copy. Logs `/tmp/single-owner-backend-extra.log` and `/tmp/single-owner-baseline-extra.log`. All dynamic supply and the reassignment regression pass.
7. Python compileall for all six changed files: exit 0. Scoped git diff --check: exit 0. This is not whole-backend-suite success.

Test system-check warnings: existing test fixture pg_trgm Persian-tokenization fallback, and frontend build stale while concurrent frontend work was in progress. Neither warning is hidden or claimed fixed by backend.

## Handoff
Transfer coordinated frontend/backend source and newly built frontend together. No migration needed. Normal backend reload is required through project deployment process, not performed here. Manual browser verification remains with user unless explicitly authorized later. Root must add exact file list/results to WORK-STATUS and DEVELOPER-HANDOFF. No full backend suite run; wider baseline failures remain known and documented.

Latest user wording: role-facing errors in supply workflow and property-only shared view/service paths now say مسئول پرونده. کارشناسی task/activity labels and inquiry-only expert copy are retained. Compileall and scoped diff --check passed after text-only change.
