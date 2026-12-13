# Task 2 history-preservation re-review — 2026-11-14

Scope: previous P2 history-index finding, new canonical replacement helper, and converted App/pageQuery/PropertyCasesPage/PropertyRegisterPage/PublicPropertyFilesPage writers. No browser, tests rerun, edits to product, or agents. Targeted 11-file/101-test pass is reported upstream, not independently rerun.

## Verdicts

**Spec compliance: approve for the reviewed frontend scope.** All original three findings and the subsequent P2 history-position integration finding are addressed.

**Quality: approve for the reviewed frontend scope.** No new actionable regression identified in these fixes.

## Resolution evidence

- replaceAppHistory reads the current position before replacing and overrides any caller-supplied/missing position with that preserved value.
- usePageQuery now uses pushAppHistory for new query entries, assigning a new consecutive position rather than copying the previous entry's position; replacement uses replaceAppHistory.
- App's canonicalization, PropertyCasesPage, PropertyRegisterPage and PublicPropertyFilesPage now preserve the position through replaceAppHistory instead of erasing it with {}.
- Repository search found no remaining production pushState outside the canonical guard helper. DocumentSearch's remaining raw replacement preserves full history.state and therefore retains the position; guard restoration's internal replacements intentionally use complete captured states.
- Existing App navigation/notification pushes continue to use the guarded canonical path. Conversion changes history bookkeeping while retaining each writer's previous URL and application state payload semantics.
- New regression constructs query entries and replacements, traverses two physical slots Back, verifies blocked restoration returns to the exact editor slot, then confirms the intended destination; it repeats Forward and checks route application counts. This directly covers the previous incorrect-distance issue.

No broad visual acceptance or all-application navigation-race guarantee is claimed. Approval is limited to the reviewed feature and concrete fixes; full-suite/build evidence belongs to the owning agent's final verification report.
