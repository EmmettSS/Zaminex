# Contract owner buyer correction Implementation Plan
> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans.
**Goal:** Keep only real transferring sellers in contract, signature, print and finance.
**Architecture:** Transactional removal of unused source assignments on valid ownership-plan save; audit snapshot and existing owner reattachment endpoint.
**Tech Stack:** Existing Django/PostgreSQL and React/Vitest.
**Spec:** docs/superpowers/specs/2026-11-20-contract-owner-buyer-design.fa.md
## Global Constraints
No browser; no product DB mutation, migration or new dependency. Preserve concurrent edits and finalized history; use dynamic roles. No blanket buyer-owner prohibition. No commit mixing preexisting changes.
## Review Focus
Representative attached to removed source must block and roll back; stale plan must not sign; readding source must retain current owner validation; alternate contact same identity must not self-transfer; actual dual-role transfers remain valid.
## Task 1: Server
- [x] Add failing tests to test_owner_buyer_contract.py for buyout, untouched owner, save audit, two signatures only, commission shares, readd source and forbidden source, stale/signed plans and representation rollback.
- [x] Implement ownership_transfer.prepare_transfer(..., allow_unused_sources=False), source pruning in save_transfer_plan, identity self-transfer guard; views.parties accepts existing current owners for ownership source roles.
- [x] Run isolated PostgreSQL regression tests; save logs.
## Task 2: UI
- [x] Add failing ownershipTransfer.runtime tests for excluding same person, clearing stale destination and readding existing owner.
- [x] Extend existing OwnershipTransferPanel with optional onAddSource(contact,role), dynamic source role labels and current-owner choice; ContractsPage wires to parties action. Existing primitives remain.
- [x] Run relevant runtime tests, full frontend suite, lint/build.
## Task 3: Review and delivery
- [x] Independent review current-task diff and tests; fix material findings via red/green.
- [x] Save per-task manifest, verification and docs; update WORK-STATUS/DEVELOPER-HANDOFF/DESIGN.

Ruling: user's request authorizes executing prior report now; no repeated approval gate. Preserve real dual roles and their existing obligations rather than inventing merged consent.

Task 1/2/3 complete:74/74 server,60/60 frontend,lint/build and independent review. No commit: shared dirty checkout preserved. Ruling: page sync concern disproved by existing effect and positive regression; no product change. Prior records explicitly called test data by user; no historical remediation added. Whole-suite baseline failures documented in report.
