# Backend confirmed fixes implementation plan

Goal: repair the six findings B01–B06 of docs/backend-failure-causes-2026-11-10.fa.md, as requested by the user.

Architecture: retain role and entry-gate rules; calculate task serializer permission inputs once per serialization, prefetch videos, share the catalog key between reads and invalidation, retain a compatible district model alias, map six demo scenarios onto the four supported deal families, and preserve only the existing entry grant during forced archive logout so its message can render. Ordinary logout still revokes entry. No database migration or frontend change is intended.

- [x] Reproduce performance, cache, district, demo catalog and archived-session behavior with focused tests in an isolated PostgreSQL database.
- [x] Fix task and property list N+1 without changing response fields or access scope.
- [x] Fix catalog invalidation and district compatibility accessor.
- [x] Update demo scenarios to supported deal families; verify full command and idempotency.
- [x] Fix forced archive logout navigation while retaining expiry/revision and testing anonymous and ordinary logout gates.
- [x] Run focused regression and relevant existing tests; review the delta from the pre-turn snapshot.
- [x] Record exact file changes, results, remaining checks and deployment instructions in developer handoff.

The current workspace contains extensive prior work; this task edits only the listed owning files and tests, without attributing existing changes or committing them. Browser testing is prohibited by the user's standing instruction.

Verified: 66 focused tests pass with valid initial entry fixtures, 2 query measurement tests pass, Django check and migration check pass on isolated migrated DB. Independent review finding for linked-followup permission queries was fixed and covered. No full-suite/browser/deployment claim.
