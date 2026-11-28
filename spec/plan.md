# Plan

Ten chunks in five phases. The skeleton is serial and gates everything. After it, chunks
run together when their dependencies are green and their files do not overlap.

Rules over open-ended input, and how far each reaches:
- Question log fields (constitution 6) — **strict**: no entry may ever hold a field
  outside the list, enforced by `firestore.rules`.
- Budget cap (done-list 12) — **strict**: no write may take usage above the budget.
- Ownership (done-list 15) — **strict**.
- "Never invents products, prices, stock or policies" and "no medical advice"
  (done-list 8) — **scoped**: judged on the prompt text, the twin's behaviour and the
  examples in the demo data; a real model's wording is verified by the owner.

## Phase A — Foundation

### Chunk 1 — Project skeleton
- **Class:** trunk
- **Slice:** architecture.md Stack, Layout, App Check, Remote Config, Config and environments, Local run; constitution 4, 8, 9, 12
- **Files:** package.json, package-lock.json, tsconfig.json, vite.config.ts, vite.widget.config.ts, vitest.config.ts, index.html, demo/index.html, firebase.json, .firebaserc, firestore.rules, firestore.indexes.json, .env.example, .gitignore, .lax-launch.json, LICENSE, AGENTS.md, ARCHITECTURE.md, scripts/dev-all.mjs, scripts/seed-demo.mjs, scripts/check-build-env.mjs, src/firebase/, src/config/, src/shared/types.ts, src/dashboard/main.tsx, src/dashboard/App.tsx, src/dashboard/styles.css, src/widget/entry.ts, tests/
- **Depends on:** —
- **Scenarios:** —
- **Done when:** `npm run dev:all` starts the Auth and Firestore emulators, runs the (still empty) seed and serves `/` and `/demo/` from one command, and `.lax-launch.json` runs it; `/` shows the landing card with "Sign in with Google" and the footer "Local emulator mode"; `npm run build` produces `dist/` with the dashboard, the demo page and a single-file IIFE `dist/widget.js`; a non-emulator build with missing App Check config throws a visible startup error, covered by a test; a production build with `VITE_AI_TWIN=true` fails; Remote Config reads return the typed defaults in emulator mode; `LICENSE` is the Apache License 2.0; `npm run check` (types, lint, the structure checks with the 400/100 line caps) and `npm test` pass

## Phase B — Logic, rules and AI

### Chunk 2 — Shared store logic
- **Class:** trunk
- **Slice:** done-list 2 (validation), 7, 10 (tags); architecture.md "Output format"
- **Files:** src/shared/storeSchema.ts, src/shared/monthId.ts, src/shared/prompt.ts, src/shared/parseAnswer.ts, src/shared/faqMatch.ts, src/shared/tagging.ts, src/shared/contrast.ts, src/shared/fixtures.ts, tests/shared/
- **Depends on:** 1
- **Scenarios:** —
- **Done when:** store validation names the failing field for a missing store name, no contact method, a field over its limit and an invalid colour; the UTC month id is correct across a month boundary; the prompt carries the store info, the JSON output format and the no-invention and no-medical-advice instructions; the parser takes the first balanced JSON object and falls back to raw text with deterministic tags; FAQ matching returns at most 3 entries by word overlap; text-on-accent picks white or near-black at 4.5:1; unit tests cover each

### Chunk 3 — Firestore rules and data layer
- **Class:** trunk
- **Slice:** done-list 10, 12, 15; constitution 5, 6, 7; architecture.md Budget, Auth, Data store
- **Files:** firestore.rules, firestore.indexes.json, src/data/, tests/rules/
- **Depends on:** 1, 2
- **Scenarios:** —
- **Done when:** rules tests against the emulator show: a store is created only with `ownerUid` equal to the caller and edited only by its owner; store public info and usage are publicly readable; a usage doc is created at 1 or incremented by exactly 1, never above `monthlyCloudBudget`, only for the current UTC month; a question entry is create-only for anyone, accepted only with exactly the done-list 10 fields and their limits, and readable and deletable by the owner only; the same fixtures pass or fail client validation and the rules alike; `src/data/` exposes store load/create/save, budget reservation by transaction, question add, question list (last 90 days) and delete-all

### Chunk 4 — AI adapter, router and twin
- **Class:** trunk
- **Slice:** done-list 5, 6, 8, 9; constitution 1, 2, 3, 4; architecture.md "The AI adapter"; twins/firebase-ai.md
- **Files:** src/ai/, tests/ai/
- **Depends on:** 1, 2, 3
- **Scenarios:** —
- **Done when:** `answerQuestion(store, history, question)` returns `{ text, engine, tags, answered }`; the on-device leg is called only after `LanguageModel.availability` read `available` (`downloadable` and `downloading` count as unavailable) and rejects a result whose `inferenceSource` is not on-device; the cloud leg is called only after a budget unit was reserved and with Remote Config `cloud_fallback_enabled` true and a budget above 0; any error or the 30 s timeout gives "The AI couldn't answer just now." plus the basic-mode result labeled basic; `engine` comes from `inferenceSource`; nothing outside `src/ai/` imports `firebase/ai`, enforced by a test; the twin honours `sh_device`, `sh_cloud` and `sh_device_fail` and behaves as twins/firebase-ai.md says; tests cover every branch of the router

## Phase C — Visitor

### Chunk 5 — Widget, demo shop and seed
- **Class:** leaf
- **Slice:** done-list 4, 5, 7, 8, 9, 10, 14; product.md flow 2; design.md Widget, Engine labels
- **Files:** src/widget/, demo/, scripts/seed-demo.mjs, tests/widget/
- **Depends on:** 3, 4
- **Scenarios:** 1, 2, 4, 5, 6
- **Done when:** `/demo/` is the Sunrise Nutrition shop page with the widget installed; the seed creates exactly the store, owner account and 12 questions product.md done-list 14 lists, and re-running it restores that state; the round button opens a Shadow DOM panel with the store name and greeting; a question shows "Thinking…" then an answer with its engine pill and hover/tap explanation; the conversation survives close and reopen; input is held to 500 characters with a counter; every question is logged without blocking the answer; an unknown store ID shows nothing and logs one console warning; host page styles and widget styles do not affect each other

## Phase D — Owner dashboard

### Chunk 6 — Sign-in, dashboard shell and Store editor
- **Class:** leaf
- **Slice:** done-list 1, 2; product.md flow 1; design.md Dashboard layout
- **Files:** src/dashboard/App.tsx, src/dashboard/main.tsx, src/dashboard/styles.css, src/dashboard/auth/, src/dashboard/shell/, src/dashboard/store/, src/dashboard/pages/EmbedPage.tsx, src/dashboard/pages/InsightsPage.tsx, src/dashboard/pages/BudgetPage.tsx, tests/dashboard/store/
- **Depends on:** 3
- **Scenarios:** 7
- **Done when:** the owner signs in with Google (redirect to the Auth emulator page in emulator mode); a first sign-in creates one store with an empty profile and the default budget and lands on the Store editor; the shell has the top bar (Shop Helper, store name, sign out) and Store, Embed, Insights and Budget navigation on hash routes that keep the query string; this chunk creates the three other pages as placeholders that later chunks fill; the editor saves every done-list 2 field, shows an inline message naming each invalid field and saves nothing until fixed, says "Saved", and shows saved values after a reload; opening the editor with a pre-filled FAQ question (from Insights) adds a new FAQ with that question

### Chunk 7 — Embed page
- **Class:** leaf
- **Slice:** done-list 3; product.md flow 1 step 4
- **Files:** src/dashboard/pages/EmbedPage.tsx, src/dashboard/embed/, tests/dashboard/embed/
- **Depends on:** 5, 6
- **Scenarios:** 8
- **Done when:** the Embed page shows the exact `<script>` snippet with the store's generated ID and `VITE_WIDGET_ORIGIN`, a Copy button that confirms "Copied", and a live preview running the real widget against the saved store info

### Chunk 8 — Insights and delete the log
- **Class:** leaf
- **Slice:** done-list 11, 13; product.md flows 3, 4; design.md Insights
- **Files:** src/dashboard/pages/InsightsPage.tsx, src/dashboard/insights/, tests/dashboard/insights/
- **Depends on:** 5, 6, 7
- **Scenarios:** 9, 10, 11
- **Done when:** Insights shows, over the last 90 days: total questions; counts by engine and the share that ran free on visitors' devices; the top 10 repeated questions grouped case- and punctuation-insensitively; questions per topic; Consider stocking, most asked first; the latest 20 unanswered questions each with "Add as FAQ" that opens the Store editor with the question pre-filled; an empty log shows the explaining empty state; "Delete all questions" requires typing DELETE exactly and then removes every question; the aggregation is pure functions with unit tests

### Chunk 9 — Budget page
- **Class:** leaf
- **Slice:** done-list 12; product.md flow 4 step 1
- **Files:** src/dashboard/pages/BudgetPage.tsx, src/dashboard/budget/, tests/dashboard/budget/
- **Depends on:** 5, 6
- **Scenarios:** 3
- **Done when:** the Budget page shows this month's cloud answers used against the limit and a budget field accepting a whole number 0–100000; an invalid value shows an inline message naming the field and saves nothing; saving says "Saved"; with budget 0 a visitor without an on-device model gets basic mode, and with budget above 0 gets a cloud answer that raises the used count by exactly 1

## Phase E — Finish

### Chunk 10 — README, phone width and design pass
- **Class:** leaf
- **Slice:** done-list 16; design.md (all); done-list 4 (360px)
- **Files:** README.md, src/dashboard/styles.css, src/dashboard/shell/, src/widget/styles.ts, demo/demo.css, ARCHITECTURE.md
- **Depends on:** 7, 8, 9
- **Scenarios:** 12, 13
- **Done when:** `README.md` has every section done-list 16 names, in order, with exact commands, and no keys, secrets or personal data; at 360px wide the widget is a full-screen sheet and the dashboard navigation is tabs across the top with no sideways scroll; colours, radii, spacing, pills and wording match design.md; inputs have labels, focus rings are visible and new answers are announced with `aria-live`; `ARCHITECTURE.md` lists every module that exists
