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
| 1 | Project skeleton | trunk | green | 0 | commit 875e2a3; skeptic found no break |
| 2 | Shared store logic | trunk | green | 1 | skeptic found no break; 449 tests pass |
| 3 | Firestore rules and data layer | trunk | green | 2 | commit dc93d74; skeptic did not run (rate limit), recheck at the finish gates |
| 4 | AI adapter, router and twin | trunk | green | 3 | accepted after 3 rounds; twin follow-up below |
| 5 | Widget, demo shop and seed | leaf | green | 4 | scenarios 1, 2, 4, 5, 6 passed; skeptic found no break |
| 6 | Sign-in, dashboard shell and Store editor | leaf | green | 3 | scenario 7 passed; skeptic found no break |
| 7 | Embed page | leaf | green | 5 | commit 6a3947a; phase D fix round sent for Copy fallback and visible snippet |
| 8 | Insights and delete the log | leaf | green | 6 | commit c264e83 |
| 9 | Budget page | leaf | green | 5 | commits 569d8a3, b9d55d2; scenario 3 passed |
| 10 | README, phone width and design pass | leaf | green | 7 | 2/2 scenarios passed; phone width checked by the worker at 360x740 in headless Chrome |

Status: pending | in-flight | green | parked | failed

## Decisions (engineering, made by the orchestrator)

- 2026-11-28: fresh repo in `apps/shop-helper-claude`; no code from earlier attempts is reused.
- 2026-11-28: license is Apache 2.0 (the contest rules prefer it).
- 2026-11-29: default accent keeps `#2E8B57` with near-black text on it. White on that green
  is about 4.25:1, under design.md's 4.5:1; near-black meets the rule and keeps the colour
  the owner chose. A design choice inside the spec, made by the build (owner's rule,
  2026-11-29); the owner can change it at the walkthrough.
- 2026-11-28: spec clarified, not changed in scope: exact demo seed data (done-list 14),
  the one-command local run, hash routes and emulator redirect sign-in (architecture.md
  "Local run"), and the contest-ready repo item (done-list 16).
- 2026-11-28: no scenario for the missing App Check error; it cannot be shown in the
  emulator-mode app the judge drives, so a test covers it.

- 2026-11-28 chunk 1: `.lax-launch.json` rewritten by the orchestrator with the keys the
  judge reads (`start`, `ready_url`); the builder had written `command`, `port`, `url`.
- 2026-11-28 chunk 1: lint reads an allow-list (`src/`, `tests/`, the project's own
  scripts, root config files), so a new top-level code folder needs a line in
  `eslint.config.js`.
- 2026-11-28: the build was interrupted by two app restarts during chunk 1 and resumed
  from the work left in the worktree each time.

- 2026-11-28 chunk 2: field limits the spec left open, set in `src/shared/storeSchema.ts`
  and binding on the rules in chunk 3: name 60, description 300, hours 200, phone 30,
  email 100, address 200, 30 products (name 60, price 30, description 200), 30 FAQs
  (question 500, answer 400), each policy 600, greeting 150. A colour is `#RRGGBB` only.
- 2026-11-28 chunk 2: added `src/shared/words.ts` (the word splitter tagging and FAQ
  matching share) and a `ChatTurn` type; the prompt carries the last 6 messages.

- 2026-11-28 chunk 3: products and FAQs are stored as one list per field
  (`products: {name[], price[], description[], inStock[]}`, `faqs: {question[], answer[]}`)
  so the rules can check 30 rows within Firestore's 1000-expression limit;
  `src/data/storeDocument.ts` converts to rows. The chunk 5 seed must write this shape.
- 2026-11-28 chunk 3: a question's `createdAt` comes from the visitor's clock, held by the
  rules to within one day of server time; `vitest` runs test files one at a time because
  the Firestore emulator dropped queries under parallel writes.
- 2026-11-28 chunks 4 and 6: first attempts were cut off by an Anthropic rate limit (429)
  with no report; each sent to a fresh worker.

- 2026-11-28: build switched from Fable to Opus 5.5 after the Fable credits ran out.
- 2026-11-28 chunk 4: accepted with the twin's word-overlap limit as a follow-up (the
  rule is scoped, every spec and scenario example works, 78 tests pass).

- 2026-11-29: chunks 5 and 6 unparked after LAX fixed its scenario judge (1b9386f24:
  page text after each step; ef671191f: reads inside open shadow roots), rebuilt and
  restarted at 1:25 AM. Both landed with no app change.
- 2026-11-29 phase D: scenarios 3, 7, 9 and 10 pass on the merged base. Sent back for
  scenario 8: Copy did not fall back to select-and-copy when the Clipboard API rejects,
  and the snippet sat only in a textarea value, not as visible page text (done-list 3).
  Scenario 11's failure was the judge not sending its second question.

## Follow-ups (not blocking)

- Twin: "Do you sell/have X" for an unlisted product whose name shares a word with an FAQ
  question or a policy keyword ("workout program", "shipping boxes", "delivery drones")
  gets that answer instead of missingProduct. Dev/demo stand-in only.

- Stopping `npm run dev:all` on Windows can leave the emulators and dev server alive on
  port 5173; the next start then fails with "Port 5173 is already in use".
- One click on "Sign in with Google" did nothing for a builder; a later click worked.
  Cause not found. Recheck in chunk 6.
- White on the default accent `#2E8B57` is about 4.25:1 by a builder's arithmetic, under
  design.md's 4.5:1. Recheck with a contrast tool in chunk 10.
- A Firestore emulator from Nov 21 (PID 9580, serving `C:\Users\peter\shop-helper`) holds
  port 8080. It belongs to another project and was left alone.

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


## Build run, 2026-11-29 06:57 UTC (written by the build lead)

Run ended 2026-11-29 12:56 AM at chunk 5. Nothing new landed this run; chunks 1-4 landed in earlier runs (skeleton, shared store logic, Firestore rules and data layer, AI adapter/router/twin).

Set aside, work kept on branches:
- Chunk 5 (widget, demo shop, seed), branch autobuild/c5: 843 tests and npm run check pass; the worker saw /demo/ load as Sunrise Nutrition with the right greeting, green button and style isolation. Fixed a real seed bug (parallel deletes ran out of sockets on Windows and could leave extra questions). Scenarios 1, 2, 4, 5, 6 fail because the judge's page snapshot (body.innerText and $$eval of inputs/buttons) does not enter the widget's Shadow DOM, so it never sees answers, the greeting or the "Close chat" button. Its piercing getByText checks did confirm the On this device, Cloud and Basic mode labels.
- Chunk 6 (sign-in, dashboard shell, Store editor), branch autobuild/c6-2: check and tests pass; the worker walked scenario 7 by hand and every criterion held. The judge now passes steps 1-4 but cannot credit 5-10, because after a click or fill a step's outcome holds only "clicked X; now at <url>", never the page text.

Not started, waiting on 5 and 6: chunks 7, 8, 9, then 10.

Owner action needed: change LAX's src/auto-build/scenario-scorer/driver.ts so (1) the snapshot reads text and controls (with aria-labels) inside open shadow roots, and (2) each step's outcome carries the visible page text after its actions. Or turn on developer mode so the lead can. Then rebuild and restart LAX and resume the build; chunks 5 and 6 are judged again from their branches.

Still parked: the default accent (keep #2E8B57 with near-black text, or darken to about #2A7F50 so white passes); the Firebase Hosting deploy for the judges' link; the demo video and making the repo public.

Follow-ups: the twin's word-overlap limit (chunk 4); chunk 3 was never reviewed by a skeptic (rate limit), so recheck at the finish gates; stopping dev:all on Windows can leave emulators on port 5173; a Firestore emulator from another project (PID 9580) holds port 8080.


## Build run, 2026-11-29 09:39 UTC (written by the build lead)

Run ended 2026-11-29 ~3:35 AM before chunk 10 was dispatched. Integration re-gate after the phase D fix: `npm run check` exited 1 on lint; typecheck passed. Chunks 1-9 had landed in earlier runs (master 70cde22); nothing new landed this run.

What broke the gate: the phase D fix (Embed page Copy falls back to select-and-copy when the Clipboard API rejects, and the snippet shows as visible page text) sits uncommitted in the main checkout: src/dashboard/pages/EmbedPage.tsx, src/dashboard/styles.css, tests/dashboard/embed/embedPage.test.tsx. Two lint errors, both trivial:
- src/dashboard/pages/EmbedPage.tsx:37 `let copied = false;` is immediately overwritten (no-useless-assignment). Declare it without the initial value, or return the execCommand result directly.
- tests/dashboard/embed/embedPage.test.tsx:19 the `_command` parameter of the execCommand stub is unused (@typescript-eslint/no-unused-vars). Drop the parameter.

Next run: fix those two lines, run `npm run check` and `npm test`, rescore phase D (scenarios 8 and 11), then build chunk 10 (README, phone width, design pass), then the finish gates.

Recorded during the build (spec/build-state.md): when the Embed live preview cannot start, the frame shows a sentence saying so and what to try, never only a console error.

Owner items unchanged: Firebase Hosting deploy for the judges' link, the demo video, making the repo public. The default accent was decided by the build (#2E8B57 with near-black text); the owner can change it at the walkthrough.

Follow-ups: the twin's word-overlap limit (chunk 4); chunk 3 never had a skeptic review (rate limit), so recheck at the finish gates; stopping dev:all on Windows can leave emulators on port 5173; a Firestore emulator from another project (PID 9580) holds port 8080.


## Build run, 2026-11-29 13:32 UTC (written by the build lead)

Run finished 2026-11-29 ~7:30 AM. All 10 plan chunks landed, plus two finish fixes: 1011 (Insights "Couldn't answer" rows as single links; scenario 09 passed) and 1012 (hostile findings: one store per owner through owners/{uid}, catalog-only products, server-time createdAt, per-minute caps of 10 cloud answers and 20 logged questions per store).

Not started (the finish checks' time ran out). These are real defects to fix before submission:
- [critical, unlucky] Opening the dashboard while offline can create a second empty store. loadOwnerStore answers null from the empty offline cache, so openOwnerStore queues a createStore (src/dashboard/auth/openStore.ts:15-17, src/data/owner.ts:35,43).
- [high, auditor] In basic mode, `answered` means "some FAQ shared a word", not "store info covered it" (src/shared/faqMatch.ts:52), so Couldn't answer misses real gaps.
- [high, quality] A model reply of valid JSON with an empty "answer" shows the raw JSON to the visitor, labelled On this device and logged answered:true (src/shared/parseAnswer.ts:49/97).

Low findings left as follow-ups: ownerUid is publicly readable on the store doc; the widget bundle carries the emulator config and twin branch (not reachable in a production build); Couldn't answer shows up to 20 groups, not the latest 20 questions; size caps run in `npm run check`, not `npm run build`; limits are duplicated across files; the panel queue has no try/finally; sign-out swallows failures; deleteAllQuestions can partly commit; withinTime() is duplicated; white on the #2E8B57 dashboard buttons is 4.25:1; the engine pill is a small tap target; the Budget meter classes have no styles; some colours are typed in rather than using tokens.

Unverified: chunk 3 never had a skeptic review (rate limit).

Owner must do or decide:
- In the real Firebase project: deploy the rules, enforce App Check for Firestore and AI Logic, set AI Logic per-user limits and a billing alert, then confirm an unattested script can't write usage or question docs.
- Confirm the per-store limits of 10 cloud answers and 20 logged questions a minute.
- Deploy to Firebase Hosting for the judges' link, record the demo video, and make the repo public.
- Walk through the finished app.

Spec docs to update: architecture.md (Auth: rules now enforce one store per owner) and the question createdAt rule (now server time).

## After the run, 2026-11-29 ~7:50 AM (build lead)

Fixed the three high/critical findings the finish checks had no time for (commit 8dd07dc):
- A JSON reply with an empty or missing `answer` now gives no text, so the router falls back to
  basic mode with "The AI couldn't answer just now." instead of showing raw JSON
  (src/shared/parseAnswer.ts).
- Basic mode logs `answered` only when the best FAQ entry holds every meaningful word of the
  question; a single shared word ("free trial" vs free shipping) is shown but logged unanswered
  (src/shared/faqMatch.ts).
- The owner's store is read from the server only (getDocFromServer / getDocsFromServer), so an
  offline dashboard fails visibly instead of queueing a second empty store (src/data/owner.ts).
Tests for the first two fail on the old code. The offline test passes on both old and new code
in the emulator test setup, so the offline fix rests on the SDK's documented behaviour, not a
failing test.

Checks: `npm run check` exit 0, `npm test` 39 files / 1002 tests passed, `npm run build` exit 0.

Full sealed suite judged on the final app: 12 of 13 pass (01-08, 10-13). 09 fails at step 8:
the judge clicked the ashwagandha "Add as FAQ" row, not the student-discounts row, though each
row's link has its own text, aria-label and href (src/dashboard/insights/InsightsView.tsx:75);
a hand walk prefilled and saved the right question. Treated as a judge-driver gap.
Notes from passing scenarios: 08 saw no "Copied" after Copy; 11 typed the second question but
the trace shows no send; 12 flags a narrow Budget progress bar; 13 notes the header truncates
the store name at 360px and the sticky Save bar overlaps content.
