# Inquiry Workflow Simplification Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** Simplify every applicant workflow stage, prioritizing same-page progressive needs/budget entry.
**Architecture:** Keep existing APIs and state machines. Extend canonical NeedsEditor and summaries; refine contextual actions in InquiryRegisterPage and shared introduction filter. Preserve existing primitives and domain constraints.
**Tech Stack:** Existing React/TypeScript, Tailwind tokens, Vitest/testing-library, Vite, Django (read-only contracts).
**Spec:** docs/superpowers/specs/2026-11-15-inquiry-simplification-design.fa.md — approach and complete design approved explicitly by user 2026-11-15.

## Global Constraints
- Desktop only; no mobile/theme matrix; existing ZaminexAdmin browser session only; no real data submissions.
- Preserve payload keys, all published financial mappings, raw legacy condition values, server permissions/version gates and parallel actions.
- Initial creation may omit wholly blank needs; partially filled missing-type rows must not disappear. Save-needs validation remains required.
- No new dependencies, DB/migration/backend behavior changes, commits or deployment.
- Existing shared primitives and property-registration appearance are canonical.

## Review Focus
- Mixed/older financial mappings and hidden values retain exact meanings.
- Persian/Arabic non-money numbers and blank/zero remain distinct.
- Historical unknown conditions/types are retained; incomplete new conditions are not silently dropped.
- Introduction/viewing/deal actions remain independent and protected by resource permissions/loading/conflict versions.
- In-flight, empty and failed sections remain distinct; no duplicate submission or fake browser coverage.

## Task 1 — Needs and budget editor + summaries
- [x] Write failing tests for progressive disclosure, state/payload preservation, new rows choosing unused types and limits, numeric normalization, legacy condition roundtrip, partial input validation and single-sided summary text.
- [x] Extend NeedsEditor.tsx with primary type/max budgets/property/district, progressive advanced fields, meaningful summaries, accessible condition labels and safe legacy display; add helpers within existing domain responsibility.
- [x] Update InquiryNeedsSummary.tsx / commercialDomain.ts only as required for one-sided display and shared safe validation helpers. Do not edit InquiryRegisterPage or InquiriesPage in this task.
- [x] Run focused money/selection/domain tests; independently review changes before integration.

## Task 2 — All-stage contextual actions and validation integration
- [x] Write regression tests for same-page edit needs, continue introduced file, direct introduction→negotiation, visible pending records, empty/disabled guidance and per-file negotiation bases.
- [x] Integrate common initial-create/save needs validation in InquiryRegisterPage and InquiriesPage; retain no-needs initial registration.
- [x] Simplify stage layouts; remove non-action sidebar, add contextual CTAs and clear labels; make related contracts collapsible with count and independent async states.
- [x] Update matching callback and filter defaults without changing server transitions or IDs.
- [x] Run stage runtime tests and all existing six-fix/reception/layout regressions.

## Task 3 — Verification and delivery
- [x] Read independent review; resolve findings and rerun only affected tests.
- [x] Run relevant combined frontend tests, build/lint, 21st/Impeccable and premium static audit; record scope/baseline limitations.
- [x] Browser: real desktop fresh form, deal type selection, monetary input, expandable details, multiple need behavior and keyboard; no data writes. Exercise later stages via component/runtime tests if real record is unavailable.
- [x] Save screenshots and build/source hashes, update DESIGN.md, WORK-STATUS.fa.md and append DEVELOPER-HANDOFF.fa.md exact paths/results/deployment steps.
