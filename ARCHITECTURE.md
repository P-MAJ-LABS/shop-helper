# Architecture — Shop Helper

What owns what. Structural facts (importer counts, dependencies, oversized
files) are generated in [docs/codebase-map.md](docs/codebase-map.md); this doc
owns the meaning. Rules live in [AGENTS.md](AGENTS.md).

## Subsystem map

Every module under the source root (`src/`) has a row here, naming it as
`src/<module>/`; the structure check fails until it does. Say what a
module does NOT own when a neighbour is easy to confuse with it.

| Capability | Owner (canonical code) | Notes |
|---|---|---|
| Firebase start-up: build settings, the app, App Check, emulator wiring | `src/firebase/` | `src/firebase/env.ts` is the only reader of the `VITE_` settings and throws when a non-emulator build lacks its App Check config. `src/firebase/dashboard.ts` (Auth + full Firestore) and `src/firebase/widget.ts` (lite Firestore) are the two entry points. Does not own Remote Config values or any Firestore reads and writes. |
| Remote Config with typed defaults | `src/config/` | `src/config/remoteSettings.ts`: the four keys, their defaults, the 1 h fetch interval and the 3 s wait limit. Does not own the build's env settings (that is `src/firebase/`). |
| Types and pure logic shared by the dashboard and the widget | `src/shared/` | No Firebase, no DOM. `src/shared/types.ts` (the shapes); `src/shared/storeSchema.ts` (the one place a store profile's limits and validation live; `firestore.rules` repeats them and `src/shared/fixtures.ts` is fed to both); `src/shared/monthId.ts` (the UTC month a usage count belongs to); `src/shared/prompt.ts` and `src/shared/parseAnswer.ts` (what a model is asked and how its reply is read); `src/shared/tagging.ts` (tags without AI); `src/shared/faqMatch.ts` (the basic-mode answer); `src/shared/words.ts` (the word splitter tagging and FAQ matching share); `src/shared/contrast.ts` (text colour on a store's accent). Does not own calling a model or choosing an engine: that is `src/ai/`. |
| The AI adapter: on-device leg, cloud leg, engine router, twin | `src/ai/` | The only code that imports `firebase/ai` (`tests/ai/importBoundary.test.ts` enforces it). `src/ai/router.ts` is `answerQuestion(store, history, question)`: on-device when `LanguageModel.availability` reads `available`, else cloud after a budget unit is reserved, else basic mode; any failure or 30 s gives the failure sentence and basic mode, and `engine` comes from `inferenceSource`. `src/ai/legs.ts` is the shape both legs share; `src/ai/firebaseLegs.ts` is Firebase AI Logic; `src/ai/twin.ts` stands in for it in development and tests (`twins/firebase-ai.md`); `src/ai/adapter.ts` picks one from `VITE_AI_TWIN`. Does not own the prompt, reply parsing or basic-mode answers (`src/shared/`) or the budget transaction (`src/data/visitor.ts`). |
| Firestore reads and writes: stores, cloud usage, the question log | `src/data/` | `src/data/visitor.ts` is what a visitor's page may do, on the lite SDK the widget ships: load a store, reserve one cloud answer by transaction, log a question. `src/data/owner.ts` is what a signed-in owner may do, on the full SDK: find, create and save their store, read this month's usage, list the last 90 days of questions, delete them all. `src/data/storeDocument.ts` and `src/data/questionEntry.ts` turn the app's shapes into the documents Firestore holds and back; products and FAQs are stored as one list per field, because `firestore.rules` can check a whole list of texts but not 30 rows one by one. Does not own what is allowed (that is `firestore.rules`), the limits (`src/shared/storeSchema.ts`) or starting Firebase (`src/firebase/`). |
| Owner dashboard (React) | `src/dashboard/` | Entry `src/dashboard/main.tsx`; `src/dashboard/mount.tsx` starts Firebase and puts a startup failure on the page. `src/dashboard/App.tsx` is the sign-in gate. `src/dashboard/auth/` holds `DashboardServices` (everything the screens ask of Firebase, so tests drive them in memory), its Firebase implementation, the landing card and `openStore.ts` (find the owner's store or create it on first sign-in). `src/dashboard/shell/` is the top bar, navigation and hash routes (`#/store`, `#/embed`, `#/insights`, `#/budget`; `#/store?faq=…` adds a FAQ). `src/dashboard/store/` is the Store editor. `src/dashboard/pages/` holds the Embed, Insights and Budget pages; their logic sits beside them in `src/dashboard/embed/` (the snippet text and the live preview's Firebase), `src/dashboard/insights/` (the pure aggregation, the Insights view and "Delete all questions") and `src/dashboard/budget/` (reading the budget field). `src/dashboard/styles.css` is the one stylesheet: left nav on desktop, tabs across the top under 640px. The only module that uses React. Does not own validation (`src/shared/storeSchema.ts`) or Firestore access (`src/data/`). |
| Embeddable chat widget | `src/widget/` | Entry `src/widget/entry.ts`, built as one IIFE file. `src/widget/start.ts` starts Firebase and shows a start-up failure on the host page in a shadow root (`src/widget/startupNotice.ts`). `src/widget/panel.ts` is the button and chat panel in a shadow root (new answers announced through an `aria-live` log); `src/widget/engineLabel.ts` is the engine pill and its explanation; `src/widget/styles.ts` is the widget's CSS (380×560 panel, full-screen sheet under 480px). Plain TypeScript, no framework. |

## Outside the source root

| Path | Holds |
|---|---|
| `index.html`, `demo/index.html` | the dashboard page and the demo shop page (Vite multi-page inputs) |
| `vite.config.ts`, `vite.widget.config.ts` | the pages build and the widget build; both run the build check |
| `scripts/check-build-env.mjs` | the build check: a build with the AI twin switched on fails, and so does a non-emulator build missing a setting the app needs |
| `scripts/with-emulators.mjs` | runs a command with the Auth and Firestore emulators up, on free ports |
| `scripts/emulator-hosts.mjs` | fixes the emulator addresses into the code at build time |
| `scripts/dev-all.mjs`, `scripts/seed-demo.mjs` | the one-command local run and the demo seed |
| `firestore.rules` | the backend: every ownership, shape and budget rule |
| `tests/` | Vitest tests, one folder per module they cover |
