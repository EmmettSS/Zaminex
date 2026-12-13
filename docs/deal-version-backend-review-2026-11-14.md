# Task 1 independent review — 2026-11-14

Scope: supplied backend diff, plan/spec, and current referenced source; read-only review of repository. No browser, tests, product edits, or agents. Reported 21 PostgreSQL passes are upstream evidence, not independently rerun. Backend was adding race tests concurrently; current source already includes consumed-model no-op correction absent from the supplied diff.

## Verdict

Spec compliance: **changes required**. Core same-ID unused editing, explicit atomic clone, inline definition rollback, retained usage latch, usage/stale 409 distinction, manager authorization, old-version ordering, and clone configuration handling follow the design. Shared lock ordering remains incomplete and breaks the explicit race/deadlock contract.

Quality: **changes required**, because two concrete integration regressions remain. Implementation is otherwise compact and reuses central serializers/validators. PostgreSQL statement triggers are a reasonable durable latch mechanism, but expanding them to every UPDATE requires auditing all existing transaction entry points, not just version-consuming operations.

## Findings

### P1 — New trigger lock order deadlocks existing meeting/viewing operations

Location: `ZaminexB/apps/basics/migrations/0015_dealtypeversion_has_been_used.py:32` (BEFORE STATEMENT advisory lock on all source-table UPDATEs).

`schedule_deal_meeting` (`inquiry_workflow.py:954`) takes a Deal row lock before `deal.save()`. The new UPDATE trigger then acquires the global advisory lock. In parallel, `succeed_deal` or `create_contract` acquires the advisory lock before trying to lock that same Deal. Interleaving meeting=row lock; success=advisory lock then row wait; meeting=UPDATE then advisory wait yields a deadlock and aborts a valid user action. `complete_viewing` similarly locks inquiry/Introduction via `_locked_viewing_action` before updating Introduction, while `update_introduction` now takes advisory first and then those locks.

Acquire the shared advisory lock before row locks in every transaction that can update a triggered source (including helper-driven workflows), or redesign trigger scope/protocol while preserving durable latch coverage. Add a controlled two-connection test for meeting versus success and viewing completion versus introduction update. Merely testing editor versus first consumer does not cover this inversion.

### P2 — Contract configuration timestamp update leaves cached version token stale

Location: `ZaminexB/apps/crm/views.py:2653-2655`.

The configuration action changes the source version `updated_at` through bare `django.db.models.QuerySet`, bypassing both DefinitionQuerySet's revision bump and DealTypeVersion post_save invalidation. ContractVersionConfiguration has no equivalent cache-invalidating signal. If `get_public_catalog()` was cached before a configuration save, the versions list continues returning the old timestamp (cache lifetime 3600 seconds) while fresh usage and save_form use the new timestamp. A user returning to form editing receives version_stale repeatedly even after reloading, or a strict freshness gate refuses editing, until another definition mutation invalidates cache.

Call transactional `bump_revision()` after this timestamp mutation (or a dedicated safe timestamp-bump helper). Test by warming public catalog, saving configuration, then asserting a fresh catalog carries the updated timestamp and can supply a successful save token. Existing configuration-token test only proves the old token is rejected.

## Other checked boundaries / limitations

- Trigger coverage includes FK sources plus both JSON reference keys in PropertyFileVersion and Introduction; latch survives deletion/reference switching. Install backfills matching current references; uninstall removes triggers/functions before field reversal. Reverse migration necessarily discards the new latch metadata, not business records.
- Ordinary model saves and DefinitionQuerySet mutation guards preserve used-version immutability; a deliberately constructed bare QuerySet/raw SQL can still overwrite version/latch data. The implementation itself uses this bypass for timestamp updates. This is an application invariant, not a database-level immutability constraint; do not describe it as protection against arbitrary SQL writers.
- Inline field creation, schema validation, target creation, and configuration clone are inside one transaction; late validation exceptions roll them back.
- No independent migration reverse/backfill execution, comprehensive writer inventory proof, or performance measurement was performed in this review. Usage endpoint currently issues five-plus count queries per version; consider aggregate queries if version counts become material, but this is not a blocker without measured scale.
