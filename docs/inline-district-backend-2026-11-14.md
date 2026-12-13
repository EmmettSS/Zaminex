# Inline district backend — 2026-11-14

Changed exactly:
- `/home/sajjad/Projects/Zaminex/ZaminexB/apps/basics/views.py`: separate authenticated resolve API; strict text label validation, positive bounded IDs, active matching city/province; Persian/Arabic y/k + whitespace exact normalization; existing active exact match returns unchanged; inactive-only exact match rejects without duplication/reactivation; distinct similar labels create; city row locked via `select_for_update(of=("self",))` inside atomic transaction; existing internal `_unique_system_key` helper generates scoped key. Existing District post_save signal invalidates reference caches on commit (normal DefinitionRevision cache epoch update also occurs). Relevant permission any basics.manage, case.create, case.appraise and active authenticated user. Management CRUD permissions unchanged.
- `/home/sajjad/Projects/Zaminex/ZaminexB/apps/basics/urls.py`: explicit resolve route before router include; POST `/basics/api/districts/resolve/` input city/province/display_name, flat response id/name/displayName/city/province/created; 201 created, 200 existing, 400 invalid/inactive/mismatch, denial 403 or private entry gate 404.
- `/home/sajjad/Projects/Zaminex/ZaminexB/apps/basics/tests/test_inline_district.py`: 8 tests, one real independent-connection concurrency test; exact/similar/normalization/city isolation/validation/inactive/no permission/anonymous/inactive user/unchanged management CRUD and active-before-inactive legacy duplicate.

Verification:
- Final command from project root: `PYTHONPATH=/tmp:$PWD/ZaminexB DJANGO_SETTINGS_MODULE=zaminex_supply_test_settings ZaminexB/venv/bin/python ZaminexB/manage.py test apps.basics.tests.test_inline_district apps.basics.tests.test_locations --keepdb --noinput`
- Final result **55/55 successful, 11.029s**. Log `/tmp/inline-district-final.log`. Only independent PostgreSQL fixture at /tmp port 40520 used; default real database never accessed. Socket sandbox required escalation.
- Expected existing system-check warnings: pg_trgm locale fallback and frontend out-of-date during parallel frontend work.
- Targeted `git diff --check` and `py_compile` successful.
- Initial new tests were written before product code; first red404 masked missing feature with private CRM gate because initial client was raw APIClient. Corrected to established CRMAPIClient; explicit group permissions also added because reused test fixture cannot assume migrated default group permissions. Anonymous404 is private gate denial, kept intact. Reviewer active+inactive duplicate test had valid red400 expected200, then green after active-first fix.
- Independent static reviewer inspected backend and existing cache invalidation; root/reviewer found active+inactive edge, fixed and regression tested.

No migration/schema/dependency/config change, browser, real DB mutation, build, commit, push or restart. Full backend suite not run; focused 55 tests only. Parent agent owns documentation handoff/work-status integration. Other existing repository changes are not claimed.
