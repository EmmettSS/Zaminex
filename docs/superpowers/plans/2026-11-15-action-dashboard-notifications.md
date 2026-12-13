# Action Dashboard and Notifications Implementation Plan

> **For agentic workers:** Use superpowers:subagent-driven-development for independent server and dashboard units; root implements live notifications and integration.

**Goal:** Surface actionable work before charts and new notifications across the app.
**Architecture:** A scoped server action feed shared by dashboard roles; existing notification API and Toast infrastructure with controlled fast polling.
**Tech Stack:** Django/DRF, React/TypeScript, Vitest.
**Spec:** docs/superpowers/specs/2026-11-15-action-dashboard-notifications-design.fa.md (approved by user: «درست کن»).

## Global Constraints
No browser; preserve unrelated work and real data; no new dependencies; honor server permissions; log exact changes in handoff. No commit/deploy required.

## Review Focus
- No records outside user scope, especially financial records for internal manager.
- Closed/cancelled/archived work and duplicate introduction actions excluded.
- Initial notification fetch, polling errors and remount do not replay old alerts.
- Incoming alerts preserve drafts and focus; navigation uses existing guard.
- Tehran date boundaries and changed/cancelled viewing times do not produce wrong reminders.

### Task 1: Scoped action feed
Files: create crm/services/dashboard_actions.py and tests/test_dashboard_actions.py; modify crm/views.py DashboardViewSet action.
Interface: GET /crm/api/dashboard/actions/ => {items:[{id,title,reason,group,dueAt,subject_type,subject_id}], counts:{}, total}; role-scoped, read-only, bounded output, no finance.
- [x] Add failing server tests for personal/team scope, tasks/followups, interested introductions and today viewings.
- [x] Implement query service reusing existing scoping and permissions, due ordering and completed exclusion.
- [x] Run focused tests on isolated PostgreSQL; report actual result.

### Task 2: Shared dashboard action section
Files: create dashboard/DashboardActions.tsx and runtime test; modify AdminDashboard.tsx and pages/ConsultantDashboard.tsx.
Interface: consume Task1 feed and existing notificationTarget helpers; action section first after heading; refresh on focus/internal event/periodic; loading/error/empty explicit.
- [x] Failing tests for action section before charts and states/navigation.
- [x] Implement clear grouped/count display, actionable buttons and retry, replace old preview without duplicated lists.
- [x] Run dashboard runtime tests and ensure supported roles use section.

### Task 3: Global new-notification alerts
Files: create shared/lib/useLiveNotifications.ts and runtime test; modify app/App.tsx and notifications/services.py as necessary; notification tests.
Interface: mounted once per authenticated session; delivers list and unread count through callback and fresh bounded toasts via existing action navigation. First fetch baselines; new ids only; 5s active polls, focus refresh, hidden pause, no overlap, error backoff and cleanup. Use API cache invalidation on creation. Actor id carried when known and suppressed for self alerts. Reminders use scoped action feed and dedup by subject+due time.
- [x] Tests first for baseline/new/dedup/error/focus/cleanup, actor suppression, reminders.
- [x] Implement hook and replace shell notification interval; keep ticket polling independent.
- [x] Run focused notification and toast/navigation tests.

### Task 4: Integration and delivery
- [x] Review combined diff, check server scope and route permissions, fix findings.
- [x] Run related suites and lint/build; preserve output manifest with hashes.
- [x] Update DESIGN, WORK-STATUS and DEVELOPER-HANDOFF with exact sources/output and unresolved limits.


Execution ruling: existing SSE implementation landed independently before execution. Reuse startInboxRealtime rather than replace it; fallback5s+focus/visibility is changed here. Root alerts tracker is notificationAlerts.ts and reminders in appointmentReminders.ts. Per-group server12/UI3 avoids starvation. Exact generated provenance limits followup dedup. No browser/commits/deployment.

Final verification completed: frontend76/76; feature server8/8+actor5/5; mixed backend58/59 with one existing public finalized-deal fixture expectation pending separate follow-up, no assertion removed. Browser deliberately not run. Delivery report and manifest linked from handoff.
