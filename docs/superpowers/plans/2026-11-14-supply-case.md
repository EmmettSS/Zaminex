# Supply case implementation plan

**Goal:** Implement the user-approved supply proposal, preserving data and independent responsibility.
**Architecture:** Additive Django schema and a shared authoritative appraisal guard; property-centred listing form using existing API; no browser testing.
**Tech Stack:** Django/DRF, PostgreSQL, React/TypeScript.
**Spec:** docs/superpowers/specs/2026-11-14-supply-case-design.fa.md

## Global Constraints
- User approved implementation on 14 November 2026. Preserve existing uncommitted and concurrent changes.
- No browser tests. No destructive data migration, no production migration/deploy without validated backup and restored test evidence.
- Preserve COMPLETED, five calendar days by configurable setting, manager-only reopening, no automatic re-publication.
- Record exact changes and actual verification in WORK-STATUS and DEVELOPER-HANDOFF.

## Review Focus
- Direct property/media/owner writes cannot bypass completion or deadline locks.
- Custom managerial roles require explicit permission and a valid scope.
- Retry/concurrency cannot duplicate cycles, tasks, or properties.
- Legacy ambiguous data is reported and never silently approved.
- Existing dynamic transaction versions and contract snapshots remain intact.

### Task 1: Backend lifecycle and data contract
- [x] Add failing targeted tests for finalization, independent ownership, manager-only reopening, deadlines, direct property guards, cycles/tasks and contracts.
- [x] Add nullable case_owner, completion metadata, appraisal cycles, semantic task linkage and responsibility history using new migrations only.
- [x] Implement shared lifecycle guard, transactional completion/reopening, scoped independent assignment, capabilities and aliases; preserve old APIs.
- [x] Add a read-only legacy report and explicit safe data reconciliation command with dry-run default.
- [x] Run targeted tests on independent PostgreSQL, migration checks; preserve real failures and fix relevant regressions.

### Task 2: Property-centred listing and completed UI
- [x] Add runtime tests for completed summary, independent assignment/reopening and property-centred listing.
- [x] Extract existing listing form with propertyId and reuse in property detail and old listing routes; remove embedded listing form from supply case.
- [x] Propagate completed stage across types, pipeline, counters, routes and notification targets; use server capabilities.
- [x] Run focused frontend tests and lint/build. No browser.

### Task 3: Integration, review and handoff
- [x] Review exact baseline delta and spec coverage; fix significant findings with tests.
- [x] Run backend/frontend integration regression and additive migration checks; record remaining constraints.
- [x] Update CRM docs, WORK-STATUS, DEVELOPER-HANDOFF and exact manifest. Do not claim deployment or migration not performed.

## Execution ledger
- Baseline: /tmp/zaminex-supply-20261114-baseline, source snapshots and SHA256; git HEAD includes widespread pre-existing changes.
- Ruling: work in the requested current workspace with file snapshots rather than checkout HEAD into an incomplete worktree; approved proposal depends on uncommitted source. No commits of unrelated work.
- User instruction to start implements the supplied design approval; no second design approval requested.

- Final: backend56/56; frontend90/90; lint/build pass; independent review findings fixed. Source and local additive DB migration complete; browser not run; external deployment/restart not performed. Scheduler templates validated but not enabled; historical ambiguous records remain explicit manual reconciliation in other datasets.
- Local activation evidence: docs/supply-case-local-activation-2026-11-14.json; restored data evidence: docs/supply-case-restored-validation-2026-11-14.json.
- Parent final specification checks added persisted correction hold IDs/reason and restricted reopen to COMPLETED+APPROVED; covered by two new backend tests in56.
