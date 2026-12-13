# Single responsible person frontend report

Changed paths in this subtask (existing dirty changes preserved; no git commit):
- ZaminexF/src/features/crm/pages/PropertyRegisterPage.tsx — one responsible picker for creation/reception; coherent case_owner + assigned_to payload; valid future selected-owner due; no distinct expert person; completed summary one effective responsible person; grouped rounded bordered footer for portal/fallback and appraisal primary/draft actions.
- ZaminexF/src/features/crm/pages/PropertyCasesPage.tsx — one effective person (historical assigned_to first), assignment only at assignment stage, removes separate change-appraiser action, one reopen picker/payload, owner change modal editable existing deadline + future validation + coherent both IDs; draft responsibility default ref; no separate expert summary.
- ZaminexF/src/features/crm/lib/supplyDomain.ts — reception stage/help names use responsible person; appraisal task/report unchanged.
- ZaminexF/src/features/crm/components/AppraisalDetails.tsx — recorded person label/help use responsible person.
- ZaminexF/src/features/crm/components/PropertyAppraiserPicker.tsx — optional personLabel defaults existing generic wording; supply caller passes responsible person so picker/dialog/search/create copy consistent; account creation remains.
- ZaminexF/src/shared/components/ui/ConsultantCombobox.tsx — optional personLabel defaults existing wording, supply caller responsible person; other consumers unaffected.
- ZaminexF/src/features/crm/supplyLifecycle.runtime.test.tsx — tests coherent reopen/owner change and absent duplicate person/actions; historical effective assignment.
- ZaminexF/src/features/crm/PropertyRegisterAssignment.runtime.test.tsx — new labels/modal assertions and remove old distinct appraiser expectations, preserve role/scenario coverage.

Verification:
- Red before implementation: supplyLifecycle 2 failures (assigned_to 4 vs expected owner 2; duplicate expert summary).
- Intermediate focused 3 files 22/22 passed before later footer/deadline updates.
- Latest 7-file run: 78/79 tests passed, 6 files passed, one failure in PropertyRegisterAssignment; exact failure below. All tests in PropertyRegisterLead, PropertyAppraiserPicker, supplyLifecycle, supplyDomain, PropertyRegisterListing, PropertyRegisterPage passed. Log /tmp/frontend-final.log.
- Latest assignment-only: 31/32. Log /tmp/frontend-assignment.log.
- ESLint targeted product paths passed from ZaminexF directory (earlier invocation at repository root failed missing ESLint config and was corrected). Last lint before final cleanup debug instrumentation; no debug console remains.
- git diff --check targeted paths passed after removing own whitespace line.
- No browser, build, backend, DB, docs, dependencies, restart, commit or deployment in this subtask.

UNRESOLVED REAL ISSUE: PropertyRegisterAssignment test `preselects the responsible person and allows replacing them with myself` opens owner modal + ConsultantCombobox, self option selection (and search+Enter) does not call onChange; old responsible remains. Suspect AccessibleModal focus/inert handling with Radix portaled popover. Temporary debug console removed. Root notified; final green status must wait for resolution. Test currently still asserts replacement; no skipped/deleted assertion.

No PropertyCaseCard file exists. Source search selected supply pages/domain/AppraisalDetails has no standalone expert person wording. Generic reusable controls retain default labels for unrelated consumers. Technical API assigned_to/case_owner fields retained per compatibility design.


## Final root/reviewer resolution
The earlier replacement test failure was a synchronization race: AccessibleModal schedules initial autofocus; opening the Radix popup before it fires detaches the search input. Reviewer kept the assertion and waits for initial modal focus before interacting. Full assignment file32/32 passes. No product workaround or skipped assertion. Final root combined10files98/98 passes in10.13s, including14UTM cases and deadline regression. Temporary diagnostic logs removed. This note supersedes unresolved wording above; historical sequence retained.
