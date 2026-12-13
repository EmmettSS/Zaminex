# Introduction follow-up and public-interest notification — 2026-11-14

Scope authorized by parent: automatically create a result follow-up for every new introduction and notify the actual introducing staff member when the customer selects INTERESTED on the public offers page. No browser or real database mutations.

Read-only findings:
- inquiry_workflow.introduce_listing is the sole business creation command; endpoint transaction + inquiry lock serialize introductions. Existing OPEN introduction returns before side effects. A closed introduction allows a fresh cycle.
- Existing creation only makes a two-day VIEWING coordination Task for a different seller consultant, never a FollowUp for the introducer. Manual follow-up is optional in IntroductionActions; introductionId only validates context, no stored FK.
- FollowUp completion already requires nonempty outcome and completes linked task; ordinary follow-up list and inquiry timeline display these records.
- Public offer_feedback changes state and writes ActivityLog but no notification. Its existing inquiry/intro locks and version guard permit deduplication on actual state change.

Minimal implementation plan:
1. Red tests for automatic two-day CALL FollowUp assigned to introduced_by, linked inquiry/property/contact and workflow Task; no self-notification; repeated OPEN command no duplicate; closed-to-new cycle gets new follow-up; existing outcome-required completion works.
2. Create FollowUp and linked Task directly within existing introduction transaction. No new permission beyond successful introduction and no schema/config change. Notes carry introduction ID; normal inquiry/property links remain structured. Keep distinct seller coordination task.
3. On actual public transition to INTERESTED, notify active intro.introduced_by only, with INTRODUCTION metadata and intro/version event key. Do not substitute current inquiry assignee. Public capability actor is anonymous for workflow purposes, even if a staff browser session exists.
4. Focused isolated PostgreSQL tests use test_introduction_followup, separate from concurrent SMS fixture database. No browser, live SMS, or actual user-data updates.

Implementation/test results: pending.

Implemented files (only own changes):
- ZaminexB/apps/crm/services/inquiry_workflow.py: add transaction.atomic on introduce_listing itself; after a genuinely new Introduction, persist a CALL FollowUp for introducing user, current applicant contact, actual property and inquiry; deadline now+2days; notes include exact introduction ID; attach normal workflow FOLLOW_UP Task with same assignee/deadline. Retain seller's separate viewing-coordination task. Existing early return means repeated commands never create another automatic follow-up. No self-notification is emitted.
- ZaminexB/apps/crm/offer_views.py: within existing actual state-change block, after INTERESTED save, call existing workflow notifier for active intro.introduced_by only. Title «علاقه‌مندی متقاضی به ملک», actual listing/inquiry in message; INTRODUCTION subject metadata links existing frontend notification routing; stable per-intro/version event key protects duplicates. Repeated same choice sends nothing; a later genuine return to interested is a new event. No fallback to current assignee for missing/inactive introducer. Unchanged public capability scope/version/CSRF and private-data behavior.
- ZaminexB/apps/crm/tests/test_introduction_followup.py (new): seven scenarios for 2daydeadline/assignee/contact/property/task/no selfnotification, repeat command/new cycle, required result+task completion, manager introduction tracked to actual actor +seller coordination, transactional rollback, public interest original-introducer recipient/dedup/genuine new transition, inactive introducer no recipient fallback.

No new schema, migration, dependency, settings, frontend source, or build output. No historical backfill: only new successful introduction cycles get automatic follow-up. The relation to exact introduction remains the existing note ID, while inquiry/property/contact are FK references; no automatic inference or deletion of historical manual follow-ups. Completing introduction feedback itself does not fabricate a follow-up outcome; staff records the real result through existing FollowUp completion.

Verification evidence so far:
- Initial 4-test red: 2 failures +2errors, all matching missing followup/notification; 5.042s.
- Same4 after implementation: 4/4 green,3.718s.
- Broader43: 40success,1newtest fixtureerror (auth helper reset to advisor;fixed),2existing share fixtureerrors before modified workflow path: test_new_introductions_need_a_new_link_and_unavailable_files_disappear creates second ACTIVE listing without required sale_price; test_other_inquiry_progress_is_locked_in_panel_and_hidden_in_public_and_media creates rent ACTIVE listing without required deposit/monthly_rent. Full backend is not green; baseline rerun not claimed.
- py_compile and scoped CRLF-aware git diff --check passed.
- Final focused run: 23/23 tests green in26.965s: all7newtests +existing IntroductionAndViewingTests/FollowUpCommandTests; log /tmp/introduction-final.log. Isolated DB emits pg_trgm locale warning and uses Python fuzzy fallback; does not affect these non-search assertions.

Operational: backend sources need normal deployment/reload. No live DB updates, no browser tests, no actual SMS/provider calls, no commits/push/restart performed. After SMS documentation completed, WORK-STATUS and DEVELOPER-HANDOFF were appended for this subtask, and this report copied to docs/introduction-followup-interest-2026-11-14.fa.md.
