# AI controls Implementation Plan

> Execute inline with superpowers:executing-plans; user approved implementation. No repeated approval, browser, commit, push or deployment.

**Goal:** permission-controlled AI settings per property/staff analysis.
**Architecture:** CompanySettings stores per-entity switches, shared service gates cache and generation; dedicated settings API owns switches and existing WorkflowSettings interval. Shared UI wrapper reads safe availability, then mounts analysis only when enabled and permitted.
**Tech Stack:** existing Django/DRF, PostgreSQL, React/TypeScript.
**Spec:** docs/superpowers/specs/2026-12-01-ai-controls-design.fa.md (approved by user).

## Global Constraints
No credentials in payload or evidence; preserve existing dirty checkout and cached records; defaults preserve existing behavior. ai.manage has no automatic staff grants; system manager uses existing effective-permission policy. Use current checkout to preserve uncommitted dependencies. No browser per user.

## Review Focus
Revocation: deny API before data access and abort UI on permission removal. Disabled cached analysis: reject before cache reads. Independent switches: staff aliases normalize identically. Settings failures: fail closed and allow retry. Concurrent settings: lock singleton and update changed fields only.

### Task 1: Settings, permissions, service gates
- [x] Write and run failing PostgreSQL tests in apps/common/tests/test_ai_controls.py covering independent flags, safe settings/availability, permission grants/revocation, workflow bypass denial, invalid input and disabled cache/generation.
- [x] Add CompanySettings ai_property_enabled/ai_staff_enabled (default True), common migration 0025, accounts permission migration 0047 and catalog ai.manage (default system only).
- [x] Add common/ai_settings.py APIView classes and serializer for GET/PATCH ai-settings/ and safe GET ai-availability/; consume shared service is_ai_enabled(entity). Preserve central API credentials.
- [x] Gate ai_service cached/peek/generate before any cached read or generation, recheck after locks; AIInsightView rejects disabled before materializing report data. Guard old workflow staff interval field with ai.manage.
- [x] Run new PostgreSQL tests and relevant analytics/common regressions, report unrelated failures explicitly.

### Task 2: UI and routes
- [x] Write failing runtime tests for AISettings, settings tab, AIAnalysis gating, retry, stale responses and revocation.
- [x] Add settings-ai page, /app/settings/ai/, navigation, permission/request mapping, App registry. AISettings uses sibling NumberingSettings pattern: loading/error/retry, native labeled controls, explicit save and preserved edits on error.
- [x] Add shared AIAnalysis component wrapping existing AIDescription and use it in PropertyAISummary and ConsultantsPage; safe availability fetched before POST, refresh on focus and local saved-settings event.
- [x] Remove staff interval control from CrmSettingsPage and its submitted payload; move test coverage to new settings UI; add DESIGN.md additive entry.
- [x] Run relevant runtime tests, lint/build and static audit.

### Task 3: Review and handoff
- [x] Inspect independent patch and migration dry run; final review with a fresh reviewer per execution skill, no writes by reviewer.
- [x] Record all source/test/build paths, results, DB/migration and deployment steps in report and append WORK-STATUS/DEVELOPER-HANDOFF. Stop isolated PostgreSQL after tests.


## Execution ledger — 2026-12-01
Completed inline on existing codex/range-routing-continue-20261123 checkout; preserved pre-existing uncommitted dependencies, no commit/push/worktree relocation. User approval explicitly authorized implementation, so no redundant plan approval requested.
Task1 → Task2 interface: ai.manage, /common/api/ai-settings/, /common/api/ai-availability/, two independent booleans and staff_ai_refresh_hours; matched.
Ruling: gate full staff permission set before policy lookup, reuse existing backend _full_staff_analysis_allowed and matching UI checks; no new use-data grant.
Ruling: field-only company/admin saves added after independent P2 review to preserve policy under stale unrelated edits. Observed failing regression before fix; final test passed. Admin regression uses controlled changed_data; existing real form tests also ran.
Task 1 complete: backend-verified-final.log, 114 passed. Extended suite backend-expanded-final.log, 125 tests with 12 legacy subtest/assertion failures reproduced by names AND assertions in matching-old-schema baseline-compatible.log; no skipped assertions or product fixes for those legacy findings.
Task 2 complete: frontend-final.log 96 passed; build-final.log lint/build passed (7.21s/chunk warning). Scoped strict UI audit has28 existing neighbor/fixture findings, zero for two new components; full audit traversal terminated and full UI compliance not claimed. No browser per user.
Task 3 complete: independent follow-up review resolved P2, no further blocker. Main local migration plan had exactly own2 migrations; applied and safe GET status200 + no non-system grants verified, manage.py check clear. Temporary test DB dropped, baseline DB destroyed and isolated PostgreSQL stopped. Report, manifests, status and handoff recorded.
