# Unranged appraisal supply Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Manager-selected supply types completed once by an appraiser without transferring supply ownership, solely for new unranged appraisals.

**Architecture:** Add an explicit per-case unranged instruction and protected version requirements. Creation pins active published versions; a single atomic multipart workspace submission saves property/appraisal/media and all supply drafts for the instruction's manager, then seals the instruction. Existing ranged and historical cases have no instruction and use the unchanged path. Server guards cover alternative edit/complete paths and exposed capabilities.

**Tech Stack:** Django/DRF/PostgreSQL and existing React/TypeScript forms.

- [x] Backend red tests: new unranged manager instruction, ranged payload rejection, rollback on missing terms, manager ownership, one-shot locking and permission/scope revocation.
- [x] Backend models/migration and service `unranged_appraisal.py`; hook creation/workspace/capabilities/alternative property writes and version usage. Read API field `unranged_appraisal`: {owner_id, owner_name, submitted_at, requirements:[{deal_type_id,deal_type_name,deal_type_version_id,terms_schema,ranges:[{id,name}]}]}. Create payload `appraisal_deal_type_ids`. Workspace `appraisal_supplies:[{deal_type_id,sales_range_id,terms,description}]`. Multipart `workspace` JSON with `images`/`videos` files. Approved supply drafts remain for manager; publishing retains existing manager workflow.
- [x] Frontend red tests and controls only on manager's no-range creation; unified terms fields for mandated types, single submit/multipart, clear first-save lock and no draft button for instruction. Preserve ranged requests/forms exactly.
- [x] Integration PostgreSQL tests, permission/alternative-route/atomicity checks; frontend focused tests, lint/build and static collection. Review source delta separately from existing changes.
- [x] Private validated backup, additive migration/local activation, read-only smoke. No browser, deletion or data backfill. Record exact paths/tests and remaining limitations in both handoff/status.

Ruling: Each supply still needs its own valid commercial range, even though the appraisal has no range. Offer only ranges available to the responsible manager; validate type/geography/current grants again on submission. A single option is automatic, multiple options explicit. The appraiser receives a one-shot completion ability, no permanent listing permission or responsibility.

Validation: backend-final.log92/92 PostgreSQL including real concurrent submissions; frontend-idempotency-tests.log74/74 with lint/build. Activation0057 applied with validated private backup, preserving110 existing tables, no backfill or permission changes. Final idempotency live artifact checks recorded in delivery report.
