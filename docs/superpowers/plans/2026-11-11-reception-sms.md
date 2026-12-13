# Reception SMS implementation plan

Goal: notify the active reception managers when new property or applicant leads enter their reception queue.

Extend the existing durable SMS outbox with a reception kind and separate provider templates (TYPE and CODE). Recipients match existing in-app reception recipients; each lead/manager pair is deduplicated. Enqueue inside creation transactions with no network calls. Worker revalidates pending/active lead and current manager membership before send; accepted, rejected, closed, or no-longer-authorized entries are skipped. Do not expose private entry URLs or customer personal details. Reuse SmsSettings fields, tabs, errors and archive filters. No browser or real SMS testing.

- [x] Add failing integration, transport and UI tests.
- [x] Add provider fields and outbox kind migrations; extend transport and settings.
- [x] Wire lead creation to reception queue and revalidate recipients before sending.
- [x] Extend current UI and DESIGN.md without a new layout.
- [x] Verify queue/rollback/dedup/stale/roles/templates/provider and frontend tests/build.
- [x] Record exact source/build/migration effects and deployment requirements in developer handoff.

Also covered pending-lead range transfers, including shared managers. Live delivery, provider template setup, worker reload and browser acceptance remain outside completed verification.
