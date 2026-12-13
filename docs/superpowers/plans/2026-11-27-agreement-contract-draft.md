# Agreement draft implementation plan

Goal: atomically create one draft on agreement, finish automatic negotiation work and avoid new CONTRACT_PREP work.
Spec: docs/superpowers/specs/2026-11-27-agreement-contract-draft-design.fa.md
Execution: inline in current dirty branch; no commit/push or browser.

- [x] Database RED: new auto draft, no prep work, linked followup completion/manual preservation, idempotency, rollback, permissions/scope/revoke and result-only.
- [x] Backend: atomic succeed_deal using create_contract; narrow negotiation completion helper; scoped contract_id and request-aware response.
- [x] Runtime RED then frontend: agreement label, independent creation permission, navigation to returned draft and preserving error input.
- [x] Run focused server/UI regressions, lint/build, check/migrationcheck and independent source delta review.
- [x] Activate local source/assets without mutating live business records; document actual results and exact paths in status/handoff.
