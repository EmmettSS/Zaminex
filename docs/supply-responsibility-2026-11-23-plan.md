# Supply responsibility implementation plan

Goal: separate appraisal responsibility from operation-specific supply assignment.
Spec: docs/supply-responsibility-2026-11-23.fa.md
Constraints: reuse RangeRoute; no browser, no main DB writes or permission grants, no service restart, preserve unrelated work; Persian RTL shared UI primitives.

- [x] Task 1 server: centralized geographic manager property scope and assigned supply scope; use helpers in access.py, supply_workflow.py, serializers and legacy APIs. Draft created by manager with listing.create; no inherited appraiser; only active routed assignee or matching manager may edit with grant. Tests first for denial/allowed/revocation and isolated backend verification. Save source baseline and report backend-report.md.
- [x] Task 2 UI: consume server capabilities for create/edit; manager draft/route guidance, remove responsible defaults from appraiser; assigned agent edit only, preserve error/input and canonical controls. Runtime access tests.
- [x] Task 3 integration: run focused regressions, lint/build, fresh review, correct access gaps, save logs/manifests and append exact handoff/status.

Review focus: legacy no-route records; cross-range sale/rent access; unrelated appraiser still seeing completed property; stale/revoked membership; nested serializers leaking other supply/activities.

Final: focused verification + independent reviews + delivery build complete; full frontend had3 failures, isolated41 tests passed; PostgreSQL/browser not verified. Details in delivery report.
