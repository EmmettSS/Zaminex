# Task 1 scoped re-review — 2026-11-14

Scope: updated `/tmp/deal-version-backend-diff.patch`, listed paths, earlier two findings, and concrete referenced lock relationships. No tests rerun, browser, product edits, or agents. Reported 26 PostgreSQL tests are upstream execution evidence. Broad suite failures and representative baseline reproductions are reported separately by the owning agent; this review does not reinterpret those as passing.

## Verdicts

**Spec compliance: approve for the reviewed backend scope.** Earlier P1/P2 findings are resolved in current source. The core implementation still meets same-ID unused save, explicit atomic clone/inline definitions, durable FK/JSON use latch, status preservation, optimistic conflict, authorization, and fresh metadata boundaries examined previously.

**Quality: approve for the reviewed backend scope.** No new actionable correctness finding identified in the updated changes. This is a scoped approval, not proof that every application transaction is deadlock-free or all legacy tests pass.

## Earlier findings resolved

- P1 trigger/application lock inversion: schedule_deal_meeting now acquires `lock_identifier_graph()` before its Deal select_for_update; complete_viewing does so before `_locked_viewing_action` locks inquiry/Introduction. Early locks were also added at concrete row-locking view callers, ownership transfer operations, offer feedback, supply helpers and relevant management commands. Nested acquisition is transaction-reentrant, so paired view/service locking does not introduce a second lock order. The inspected update_introduction, succeed_deal, create_contract, ownership, and supply paths now use graph → individual rows in the previously conflicting relationships.
- P2 stale cached optimistic token after contract configuration: action now calls transactional `bump_revision()` immediately after its intentionally bare QuerySet timestamp update. The epoch change makes prior public-catalog cache entries unreachable; on-commit invalidation retains the established cache behavior. This addresses both cached old token and fresh usage/version timestamp disagreement.

## Regression test review

- Meeting regression pauses before executing the Deal row-lock query and probes the advisory lock from another connection. This directly checks the previously broken ordering rather than merely asserting a successful meeting update.
- Viewing regression similarly probes advisory ownership before the inquiry row-lock query and then verifies completion persisted.
- Catalog regression warms public catalog, saves configuration, checks the timestamp changes through catalog, and submits a successful form save using that refreshed token.
- Existing two-order editor/consumer tests cover first-use blocking and stale PropertyFile schema validation; durable references and atomic rollback cases remain present.
- Mocking only lock_identifier_graph in two existing SimpleTestCase suites is appropriate because those tests already substitute persistence and cannot execute PostgreSQL. Real lock behavior remains covered by the dedicated transactional tests; no skip/deletion of their assertions was introduced.

## Remaining limits (non-blocking in this scoped review)

Global advisory locking serializes many CRM mutations, including some read-oriented actions under their existing atomic decorators. Its production throughput has not been measured. Before adding future row-locking callers that may update triggered source tables or invoke a graph-locked workflow, developers must acquire the graph lock first; statement triggers alone cannot repair an already inverted application lock order.

Raw SQL or deliberately constructed base QuerySet can bypass DealTypeVersion application immutability guards. Current timestamp-only bypasses are explicit and now invalidate cache where needed. Do not describe this as a database-enforced immutable-version guarantee against arbitrary SQL writers.

No independent migration reverse execution, exhaustive writer inventory, or broad backend suite rerun was performed here. Existing separate baseline failures remain reported limitations, not grounds for claiming full-suite success.

## Final frozen addition

Inspected the last direct-edit configuration change after backend freeze: non-clone saves now validate persisted general_terms in addition to layout. Validation occurs inside save_form's outer atomic transaction, after target/inline definition writes; a validation error rolls both back. The added invalid_direct_config regression checks 400 and absence of the inline Attribute. This closes the identified layout-only validation gap without adding a separate write or modifying the retained configuration. Both scoped approval verdicts above remain valid. Final broader regression execution was still in progress and was not independently rerun here.
