# Map ambiguity fix — 2026-11-14

Changed this task (preexisting changes in these files preserved; do not attribute entire git diff):
- ZaminexB/apps/common/geocode.py: optional bounded result limit 1..5, default existing GEOCODE_LIMIT (normally 1); limit included in cache key; upstream addressdetails=1; response cap.
- ZaminexB/apps/common/views.py: GeocodeView validates explicit query limit strictly 1..5, otherwise HTTP400 before upstream; forwards optional limit. Other existing views.py changes are not this task.
- ZaminexB/apps/common/tests/test_geocode.py: added GeocodeCandidateTests, validates limit forwarding, separate cache, addressdetails and invalid limits.
- ZaminexF/src/shared/lib/iranLocations.ts: existing province/city and coordinate resolver API preserved; shared response parsing retains multiple valid hits and displayName with validated string address fields. New searchPlaceCandidates sends exactly one query qualified by selected city/province with limit5 and bounded province viewbox; no broadening to bare district name. Selected province and city must each be verifiable in provider metadata and match normalized names (including استان/شهر prefix handling); missing scope metadata rejected per root decision. With no selected scope, nameless results may honestly use coordinates; names never invented.
- ZaminexF/src/shared/lib/iranLocations.test.ts: four new tests for ambiguous full addresses/filtering/limit, coordinate-label fallback, no broadening, strict missing-scope rejection. Existing resolver tests preserved.
- ZaminexF/src/shared/components/ui/PropertyMapPicker.tsx: district change and free text search show all candidate buttons with full provider address; no automatic first match pan or save. Explicit address choice pans only; existing position confirmation persists onChange. Stale-request token invalidated on context/query changes. Enter prevents surrounding form submission. showUtmEntry and UTM behavior preserved.
- NEW ZaminexF/src/shared/components/ui/PropertyMapPicker.runtime.test.tsx: three tests for explicit district choice then confirmation, free text no automatic candidate pan/submit and stale city-switch result discard.

Checks actually run:
- Resolver red observed: 1 new test failed missing searchPlaceCandidates; old38 passed.
- Backend new tests red observed: both failed before implementation (limit ignored and same cache).
- Backend full geocode suite: 43/43 passed, 2.256sec against isolated PostgreSQL /tmp settings using keepdb. Upstream requests mocked; no real geocode external request. Sandbox socket blocked initial unprivileged run; approved escalated isolated test execution passed. Existing pg_trgm locale warning and stale frontend build warning shown; no DB/config modifications made.
- Final frontend targeted tests: 47/47 passed, 3files, 2.21sec: iranLocations.test.ts, PropertyMapPicker.runtime.test.tsx, UtmCoordinateInput.runtime.test.tsx (JSDOM, not browser).
- Targeted ESLint on four changed TS/TSX sources/tests passed.
- CRLF-aware git diff --check on seven task files passed.

Not run: browser, production DB operations, full suites, build, commit/push/deployment, dependency changes. No product DB schema/migration/settings/dependency changes. Root handles docs and final build if desired. Candidate suggestions depend on provider coverage; missing verifiable city/province now returns no match instead of offering an unverified location. Exact property point always requires existing confirmation.


Root final: combined86/86 frontend5files6.29s; build inclESLint/Vite10.67s success with chunk warning. Test fixture form gained noValidate for validation ownership;3/3 picker tests rerun2.31s. Strict audit87existing findings/zero new signatures, not project-wide green.
