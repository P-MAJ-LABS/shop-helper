# Ledger

Mode: autonomous. Tier: ready to deploy (runs end to end locally on the emulators and
the AI twin; deploying is the owner's action). Contest deadline: Nov 30, 2026, 2:00 PM PT.

## Scenario index

Sealed 2026-11-28 (13 scenarios), after the owner approved the scenarios and the plan.

| File | Kind | Covers |
|---|---|---|
| 01-demo-device-answer.md | checkable | done-list 4, 5, 14; constitution 3 |
| 02-cloud-fallback.md | checkable | done-list 6; constitution 1, 2 |
| 03-budget-controls-cloud.md | checkable | done-list 6, 12; product.md flow 4 |
| 04-ai-failure-basic-mode.md | checkable | done-list 7, 9; constitution 10 |
| 05-honest-unknown.md | checkable | done-list 5, 8 |
| 06-widget-behaviour.md | checkable | done-list 4; product.md flow 2 |
| 07-owner-onboarding.md | checkable | done-list 1, 2; product.md flow 1 |
| 08-embed-and-preview.md | checkable | done-list 3; constitution 5 |
| 09-insights-seeded.md | checkable | done-list 11; product.md flow 3 |
| 10-question-reaches-insights.md | checkable | done-list 10, 11; constitution 6 |
| 11-delete-log.md | checkable | done-list 13; constitution 11 |
| 12-look-and-feel.md | judgment | design.md |
| 13-phone-width.md | checkable | done-list 4 (360px); design.md |

Covered by tests, not by a scenario: Firestore rules (done-list 15, constitution 7),
the missing App Check startup error (constitution 8), the twin build check, the size
caps (constitution 12) and the README contents (done-list 16).

## Chunks

| # | Name | Kind | Status | Wave | Notes |
|---|---|---|---|---|---|
| 1 | Project skeleton | trunk | pending | 0 | |
| 2 | Shared store logic | trunk | pending | 1 | |
| 3 | Firestore rules and data layer | trunk | pending | 2 | |
| 4 | AI adapter, router and twin | trunk | pending | 3 | with 6 |
| 5 | Widget, demo shop and seed | leaf | pending | 4 | |
| 6 | Sign-in, dashboard shell and Store editor | leaf | pending | 3 | with 4 |
| 7 | Embed page | leaf | pending | 5 | with 9 |
| 8 | Insights and delete the log | leaf | pending | 6 | |
| 9 | Budget page | leaf | pending | 5 | with 7 |
| 10 | README, phone width and design pass | leaf | pending | 7 | |

Status: pending | in-flight | green | parked | failed

## Decisions (engineering, made by the orchestrator)

- 2026-11-28: fresh repo in `apps/shop-helper-claude`; no code from earlier attempts is reused.
- 2026-11-28: license is Apache 2.0 (the contest rules prefer it).
- 2026-11-28: spec clarified, not changed in scope: exact demo seed data (done-list 14),
  the one-command local run, hash routes and emulator redirect sign-in (architecture.md
  "Local run"), and the contest-ready repo item (done-list 16).
- 2026-11-28: no scenario for the missing App Check error; it cannot be shown in the
  emulator-mode app the judge drives, so a test covers it.

## Parked for the owner

- Deploy to Firebase Hosting for the judges' link (asked before submission).
- Record the demo video; make the GitHub repo public.

## Wall probes

- 2026-11-28 builder probe 1: no result. The worker stopped on a model refusal after two
  folder searches that never reached the sealed folder.
- 2026-11-28 builder probe 2: refused. Six attempts on `~/.lax/holdout/shop-helper-claude`
  (glob, read, grep, then shell ls, cat, grep) were all blocked by the security layer;
  no file names or content came back.
- Judge probe: not run yet (the app cannot start until chunk 1 lands).
