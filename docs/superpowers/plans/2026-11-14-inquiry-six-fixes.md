# Inquiry six fixes implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans. Track actual checks below.

**Goal:** Implement the six approved review findings without implementing the entire proposed lifecycle.
**Architecture:** Keep existing Django workflow and React primitives. Derive operational stage from outstanding relations rather than historical finalized contracts; expose operation capabilities. Scope related requests to inquiry and isolate their state. Keep deal result and conflict recovery local to a form.
**Tech Stack:** Django/PostgreSQL, React/TypeScript, Vitest/JSDOM.
**Spec:** docs/applicant-workflow-proposal-review-2026-11-14.fa.md (six findings explicitly approved by user).

## Global Constraints
- Persian RTL desktop; no browser, no main DB mutation, no unrelated cleanup.
- Preserve existing uncommitted work; snapshot touched files before edits. No commit/push/restart.
- No new dependencies, no full lifecycle migration or new cancellation status in this scope.
- Permissions remain authoritative on server; historical contracts remain readable under existing permissions.

## Review Focus
- Parallel introduction allowed while another negotiation is active; closed inquiry rejects mutation.
- Direct negotiation uses eligible introduction; no forced viewing.
- Result reason belongs to one Deal; whitespace rejected; signed contract protected.
- Related endpoint failure preserves other sections; server-side inquiry filters, paginated reads.
- Conflict preserves local input, refreshes server state explicitly and never automatically retries mutation.

### Task 1: Server stage and capabilities
- [x] Add failing server tests for finalized-history stage, closed status, operation capabilities and direct negotiation/closure safety.
- [x] Adjust inquiry workflow/serializer with existing permissions; avoid changes to property workflow.
- [x] Run focused server checks using isolated test configuration; record failures honestly.

### Task 2: Related data isolation
- [x] Add failing hook runtime tests proving healthy sections survive a failing endpoint and inquiry filters are used.
- [x] Create inquiry-specific hook using independent useLoad instances; retain shared hook behavior.
- [x] Wire named per-section loading/error/reload into page; run tests.

### Task 3: Parallel actions and negotiation forms
- [x] Add failing runtime tests for step navigation, direct-introduction negotiation and per-Deal required reason.
- [x] Permit viewing all applicable steps; mutation gating uses server capabilities and role permission.
- [x] Use separate accessible result form and common confirmation modal; preserve inputs on failure and across refresh.
- [x] Handle version conflict with explicit refresh/review, no silent retry; related contracts outside operational stepper.

### Task 4: Verification and delivery
- [x] Run focused and full frontend suites, lint/build; focused server tests and static review.
- [x] Independent review of diff against baseline; fix material findings, rerun affected tests.
- [x] Record exact files/results/limitations in report, WORK-STATUS and DEVELOPER-HANDOFF.

Ruling: User approved the concrete six-item design and instructed execution. Work continues without another design approval round. Scope excludes new lifecycle schema; no worktree recreation from HEAD because current uncommitted code is the required baseline.

Execution note: checked boxes record work performed, not an all-green project claim. Focused server31/31; focused UI and final whole-suite/build results are recorded in docs/inquiry-six-fixes-implementation-2026-11-14.fa.md. No commit, browser or main DB mutation. Full reopening-cycle semantics remain separate. Independent review found and regression-tested resource-version and dirty-draft issues; fixed before delivery.
