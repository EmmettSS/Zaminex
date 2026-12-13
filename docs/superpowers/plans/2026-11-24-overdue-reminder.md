# Overdue Reminder Implementation Plan
> Execute inline with superpowers:executing-plans; user explicitly requested execution.
**Goal:** Read-only overdue modal recurring five minutes after dismissal.
**Architecture:** A persistent shell component keyed by user/role/permission snapshot owns timers and requests. Existing timeline endpoint and accessible modal remain authoritative.
**Tech Stack:** Existing React18, TypeScript, Vitest/JSDOM; no dependencies.
**Spec:** docs/superpowers/specs/2026-11-24-overdue-reminder-design.fa.md
## Global Constraints
No browser tests, data/grant/DB changes, role-based data bypass, or attribution of pre-existing changes. Preserve current working tree. No commit/deploy requested.
## Review Focus
- Revoked/unknown permissions and late responses never expose previous data.
- Account and role changes never inherit another account mute.
- Midnight Tehran, remount and route changes preserve correct timing.
- Failures/hidden tabs never reopen using stale snapshots.
- Completion and pagination respect authoritative current counts.
## Task 1: Global reminder
Files: create ZaminexF/src/features/dashboard/OverdueWorkReminder.tsx and OverdueWorkReminder.runtime.test.tsx; modify ZaminexF/src/app/App.tsx; update DESIGN.md.
- [x] Write behavior tests with fake timers for five roles, no permission, exact dismissal deadline, day mute, navigation/remount, completion/error/late results and pagination.
- [x] Run focused Vitest, confirm red for missing component.
- [x] Implement component with existing AccessibleModal/Btn and server feed; mount outside page switching under PermissionProvider.
- [x] Run focused tests plus DashboardActions and related app regression tests; fix actual failures.
## Task 2: Verification and handoff
- [x] Review task diff, run lint/build; save fresh evidence and exact generated build path changes.
- [x] Update status and additive handoff with files, evidence, actual limitations and transfer steps.
Ruling: Work directly on existing codex feature branch with before snapshots; clean worktree would omit essential pre-existing uncommitted product work. User requested action in this project. No branch switching/commit.

نتیجه:۵۸آزمون مرتبط در۶فایل با اجرای نهایی۵فایل۴۸موفق+یک فایل۱۰موفق؛ lint/build موفق؛ typecheck محدودیت خارجی مستند دارد. بازبینی P2 رفع شد. گزارش docs/overdue-reminder-2026-11-24.fa.md.
