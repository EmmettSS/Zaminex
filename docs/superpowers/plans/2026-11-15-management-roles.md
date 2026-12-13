# Management roles implementation plan

> **For agentic workers:** Use superpowers:executing-plans for inline execution. User approved the design and requested continued implementation.

**Goal:** Separate system, general and internal managers with enforced permissions.
**Architecture:** Keep ADMIN identity, rename its legacy group safely; add two built-in roles. Separate global data scope from system administration. Use central permission guards plus endpoint guards for mixed reports.
**Tech Stack:** Django/DRF, PostgreSQL, React/TypeScript.
**Spec:** docs/superpowers/specs/2026-11-15-management-roles-design.fa.md

## Global Constraints
- No browser testing; no loss of existing users, groups or custom permission choices.
- Only system manager assigns roles or edits permission matrix.
- Preserve unrelated concurrent work; no automatic commit, push or restart.

## Review Focus
- Existing GENERAL_MANAGER membership remains system administrator after migration.
- Additional groups cannot bypass manager restrictions.
- Non-system staff editors cannot assign roles or take over privileged accounts.
- Mixed reports do not expose forbidden finance/contract information.
- post_migrate cannot regrant permissions deliberately revoked later.

### Task 1: Role catalog and migration
Files: accounts/models.py, permissions.py, permission_catalog.py, signals.py, scoping.py; new migration and test_management_roles.py.
- [x] Write and run failing tests for manager allow/deny matrix and group identity.
- [x] Add separate global-scope helper; retain system-only bypass; add catalog entries.
- [x] Migrate old group and seed new roles once; verify repeat provisioning and preserved users.

### Task 2: API permissions and protected staff
Files: accounts/views.py, serializers.py, scoping.py; crm/views.py, services/pipeline_board.py; notification API owning files identified by search.
- [x] Test forbidden API access, role escalation and mixed reports.
- [x] Connect new workflow, template, notification and role permissions to actual guards.
- [x] Enforce scope and forbidden data independent of additional groups.

### Task 3: Frontend role routing
Files: shared/types, lib/permissions.tsx, navigation.ts, auth/session mapping, staff role selector; new managementRoles.test.ts.
- [x] Failing role navigation tests, then add labels and role mapping.
- [x] Apply explicit permissions to routes and operational controls.
- [x] Run targeted tests and lint/build; preserve concurrent page changes.

### Task 4: Verification and handoff
- [x] Run PostgreSQL tests in isolated database, check migration plan, snapshot and activate local migration.
- [x] Review diff and run meaningful regression checks; record actual results and remaining limitations.
- [x] Update WORK-STATUS and DEVELOPER-HANDOFF with every changed source and build manifest.

Execution ledger: implemented inline with a delegated frontend slice, independent backend review and separate history investigation; user approved design. No commits or browser tests. Full-suite failures are recorded, not suppressed. See docs/management-roles-implementation-2026-11-15.fa.md.
