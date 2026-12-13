# Inline district frontend — 2026-11-14

Changed source paths (only the scoped delta belongs to this task; the files also contain prior changes):
- `/home/sajjad/Projects/Zaminex/ZaminexF/src/shared/components/ui/LocationSelect.tsx`: optional async `onDistrictCreate`, always-visible creation action for nonblank query even with similar/exact matches; busy/error/query retention; synchronous duplicate request guard; keyboard Enter prevention and creation action navigation; parent-key remount/unmount guard to reject old city/province selection. `useLocationTree.resolveDistrict` POSTs with existing csrf apiFetch, validates response parent and merges returned district into the actual tree (id deduplication).
- `/home/sajjad/Projects/Zaminex/ZaminexF/src/features/crm/pages/PropertyRegisterPage.tsx`: opt in current wizard only, create with selected city/province, use returned label immediately to avoid stale tree closure, persist id/name through existing draft update. Initial draft restore now watches locationLoading rather than all tree changes so merging a created district cannot reset active form fields. Subsequent names/path derive from merged tree.
- `/home/sajjad/Projects/Zaminex/ZaminexF/src/shared/components/ui/LocationSelect.runtime.test.tsx` (new): six tests for معلم beside معلم نو; exact existing id resolution; retained query/error/retry and no double-submit; pending city switch ignores result; other consumers have no creation action; csrf request and real parent tree path/name merge.
- `/home/sajjad/Projects/Zaminex/ZaminexF/src/features/crm/PropertyRegisterPage.runtime.test.tsx`: actual wizard integration verifies created district id/name and parent ids saved, existing address survives merge, selected label exists, existing district remains selectable. Existing end-to-end mocked upload/review assertions retained.

Verification actually executed:
- New LocationSelect tests RED: 5 failed/1 passed from missing action/resolve method; initial missing resolve produced an unhandled exception, then implementing API/action fixed it.
- New LocationSelect tests GREEN: 6/6.
- LocationSelect + PropertyRegisterPage + Assignment + Lead focused regression: 58/58 in 4 files, 8.88s.
- After extending actual wizard integration, PropertyRegisterPage: 6/6, exit 0.
- Targeted ESLint all four changed sources: exit 0. Targeted git diff --check: exit 0.
- Full Vitest suite: 181 files; 179 passed/2 failed, 1158 passed/2 failed tests, 119.13s. Both failures outside changed paths: settingsTabs.runtime.test.tsx line141 expected heading انواع معامله vs actual تنظیمات معاملات; themeSurfaces.test.ts line105 flagged features/crm/pages/PropertyCasesPage.tsx text-emerald-600 lacking dark counterpart. No unrelated repair attempted; full suite is not green.
- Static reviewer inline_district_review found no actionable issue in pending/remount, keyboard/form, merge/restore, or opt-in behavior.
- No browser, build, commit, source deployment, dependency or database changes by this agent.
- First npm invocation from root unexpectedly invoked Django and failed missing django; actual frontend commands used local vitest with --root ZaminexF or cwd ZaminexF. One initial lint invocation from repo root lacked config; rerun from ZaminexF passed. Two edit script invocations from frontend cwd used root-relative path and failed without modifying a file; corrected paths succeeded.


Final root verification: focused four-file suite 58/58 passed in7.26s. Production build incl ESLint passed, Vite32.00s with existing chunk warning. Scoped whitespace check passed. Strict UI audit87 existing findings, zero new signatures; not whole-project green.
