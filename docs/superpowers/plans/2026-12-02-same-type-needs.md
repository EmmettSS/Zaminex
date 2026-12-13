# Independent same-type inquiry needs

Authority: user answered “دو نیاز مستقل فروش با شرایط جدا” on 2026-12-02. Continue the existing authorized root repair; this explicitly supersedes the earlier one-need-per-deal limitation.

Architecture: InquiryPreference primary key is the identity end to end. Preserve saved IDs and immutable published versions while editing/reordering; idless legacy edits are resolvable only when one saved and one submitted same-type row exist. Each route is unique per preference/district, responsibilities remain preference/range. Introduction stores current preference FK plus stable snapshot and dedupes per need/file; legacy links backfilled only if uniquely provable. Matching/manual introduction retain each pair independently. No arbitrary first matching need.

- [x] Add PostgreSQL constraints/identity migration preserving old history; backfill unique old introduction links only.
- [x] Make routing/intake/responsibility and downstream work consume preference identity, with exact scoped decisions.
- [x] Save/edit needs by ID, score every need separately and introduce file into explicitly selected need. Preserve lifecycle of unrelated need/introduction.
- [x] Permit repeated types in editor, stable saved ID roundtrip; distinguish need selection and matches; enforce exact identity in requests.
- [x] Run meaningful PostgreSQL and frontend tests plus prior routing regressions, build without browser; final scoped review and durable handoff.

Constraints: no browser, production migration, actual SMS, worker execution, data reset or implicit grants. Preserve concurrent changes. Original checkpoint134/17 remains historical; not proof for this extension.

Completed source and targeted verification:188/188 PostgreSQL,66/66 frontend, global frontend lint/build, no pending model/test-DB migration changes; see docs/inquiry-same-type-needs-implementation-2026-12-02.fa.md. No production migration/deploy, browser, real SMS or existing queue worker execution.
