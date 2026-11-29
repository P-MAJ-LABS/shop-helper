# Architecture

## Stack

- **TypeScript + Vite** (multi-page): one toolchain builds the dashboard, the demo page
  and the widget bundle; fast dev server; no framework lock-in for the widget.
- **React 19** for the owner dashboard only: forms and lists are where a component model
  pays for itself.
- **Plain TypeScript + Shadow DOM** for the widget: it is injected into strangers' pages,
  so it must be small, framework-free and style-isolated.
- **Firebase JS SDK v13** (`firebase` ^13.3.0, the version Pocket Builder runs):
  `firebase/ai` (AI Logic hybrid inference), `firebase/app-check`, `firebase/auth`,
  `firebase/firestore` (dashboard) and `firebase/firestore/lite` (widget, smaller),
  `firebase/remote-config`.
- **Vitest** (+ jsdom) for unit and component tests; **@firebase/rules-unit-testing**
  against the Firestore emulator for rules tests; **firebase-tools** (pinned devDependency)
  for emulators.
- **Firebase Hosting** config for `dist/` (the owner deploys).

## Layout

```
index.html               dashboard entry   → src/dashboard/main.tsx
demo/index.html          demo shop page    → loads /widget.js with the demo store ID
src/widget/entry.ts      widget entry      → built as dist/widget.js (IIFE, one file)
src/shared/              pure logic used by both: store schema + validation, month id,
                         prompt building, answer parsing, FAQ matching, tagging fallback
src/firebase/            app init, env config, App Check, emulator wiring
src/config/              Remote Config read with typed defaults
src/ai/                  THE AI adapter: on-device leg, cloud leg, engine router, twin
src/data/                Firestore access: stores, usage (budget reservation), questions
src/widget/              widget UI (Shadow DOM), chat state, engine label
src/dashboard/           React app: auth gate, Store editor, Embed, Insights, Budget
firestore.rules          the backend (constitution 7)
tests/rules/             rules tests (emulator)
scripts/seed-demo.mjs    seeds the demo store, its owner and sample questions (emulator)
```

## The AI adapter (`src/ai/`)

One interface, `answerQuestion(store, history, question) → { text, engine, tags,
answered }`, where `engine` is `device | cloud | basic`.

- **On-device leg**: `getGenerativeModel(ai, { mode: InferenceMode.ONLY_ON_DEVICE,
  onDeviceParams: { createOptions } })`. Called only after this code itself read
  `LanguageModel.availability(createOptions) === 'available'` (the SDK would otherwise
  start a download or silently call the cloud when `LanguageModel` is absent — facts
  verified in Pocket Builder's `src/ai/onDevice.web.ts` against firebase 13.3.0). The
  system text is folded into the prompt (the on-device session drops
  `systemInstruction`). Result must report `inferenceSource === ON_DEVICE`, else it is
  rejected as wrong-target.
- **Cloud leg**: `mode: InferenceMode.ONLY_IN_CLOUD`, `inCloudParams: { model:
  <Remote Config cloud_model>, systemInstruction }`. Called only after the budget unit is
  reserved. `engine` comes from `inferenceSource`.
- **Router**: implements done-list 6 exactly, with a 30 s timeout per AI call, and falls
  back to basic mode on any failure (done-list 9).
- **Output format**: the prompt asks for one JSON object
  `{"answer": string, "topic": <enum>, "products": string[], "missingProduct": string|null,
  "answered": boolean}`. The parser takes the first balanced JSON object that parses
  and has a non-empty `answer`, skipping braces in prose before it (owner, 2026-11-29:
  a visitor must never be shown the raw JSON reply); when no such object exists the raw
  text is the answer and tags come from the deterministic fallback in
  `src/shared/` (catalog-name matching, topic keywords, `answered` = true). `products`
  are filtered to real catalog names.
- **Twin** (`src/ai/twin.ts`, see `twins/firebase-ai.md`): used when `VITE_AI_TWIN=true`.
  Production builds fail if it is set (build check).

## Budget (Spark, no Functions)

Before a cloud call the widget runs a Firestore transaction on
`stores/{id}/usage/{YYYY-MM}` (UTC): create `{cloudAnswers: 1}` or update to `+1`.
Rules allow it only when the doc ID equals the current UTC month from `request.time`,
the new value is exactly old+1 (or 1 on create), and it is ≤ the store's
`monthlyCloudBudget`. A rejected transaction means "no budget" → basic mode.
Known limit: a determined attacker with App Check passing could call Gemini directly
with the public web config, bypassing the counter; App Check + AI Logic per-user
rate limits in the console are the mitigation (security review item).

## Auth

Firebase Auth, Google provider, owners only. Visitors are never signed in. One store per
owner: the dashboard finds it with `where('ownerUid','==',uid) limit 1`, creating it on
first sign-in (rules: create allowed only with `ownerUid == request.auth.uid`; a second
store per owner is prevented client-side, documented as a known limit).

## App Check

`initializeAppCheck(app, { provider: ReCaptchaEnterpriseProvider(siteKey),
isTokenAutoRefreshEnabled: true })` before `getAI`/Firestore are used, for both the
dashboard and the widget. Mode from `VITE_APP_CHECK_MODE` (`debug` | `production`):
`debug` sets `self.FIREBASE_APPCHECK_DEBUG_TOKEN = true` (the SDK prints a token the owner
registers in the console). With `VITE_USE_EMULATORS=true` App Check is not initialised
(the demo project has no App Check) and the dashboard footer says "Local emulator mode".
A non-emulator build with missing config throws a visible startup error (constitution 8).
For third-party sites, the owner adds each site's domain to the reCAPTCHA key (README).

## Remote Config

Keys, with in-code defaults used when fetch fails or in emulator mode:
`cloud_model` = `gemini-3.5-flash-lite`, `cloud_fallback_enabled` = `true`,
`default_monthly_budget` = `300`, `max_question_chars` = `500`. Fetch with a 1 h minimum
interval; the widget never waits more than 3 s for it.

## Config and environments

`.env.example` lists every variable: `VITE_FIREBASE_API_KEY`, `..._AUTH_DOMAIN`,
`..._PROJECT_ID`, `..._APP_ID`, `..._MESSAGING_SENDER_ID`, `..._STORAGE_BUCKET`,
`VITE_RECAPTCHA_ENTERPRISE_SITE_KEY`, `VITE_APP_CHECK_MODE`, `VITE_USE_EMULATORS`,
`VITE_AI_TWIN`, `VITE_WIDGET_ORIGIN` (the URL the snippet points at).
Local dev: emulators (auth, firestore) on project `demo-shop-helper` + the AI twin.

## Local run

`npm run dev:all` starts the Auth and Firestore emulators, runs the seed, and serves the
Vite dev server with `VITE_USE_EMULATORS=true` and `VITE_AI_TWIN=true`, all from one
command. `.lax-launch.json` runs the same command. The dashboard is at `/`, the demo
shop at `/demo/`.

- Dashboard pages are hash routes: `#/store`, `#/embed`, `#/insights`, `#/budget`.
  Navigating between them keeps the URL query string, so twin controls set on the
  dashboard URL reach the Embed page's live preview.
- Sign-in: in emulator mode `signInWithRedirect` (the Auth emulator's sign-in page opens
  in the same tab, where an existing account can be picked or a new one added); in a
  real project `signInWithPopup`.
- The 30 s AI timeout is a named constant the tests can shorten.

## Data store

Firestore, shapes in `product.md`. Schema changes are additive in v1; validation lives
once in `src/shared/storeSchema.ts` (client) and mirrors in `firestore.rules`, with a
test that feeds the same fixtures to both.

## Where it runs (tier)

Built to **"ready to deploy"**: runs end to end locally against the emulators and the
AI twin; `npm run build` produces a deployable `dist/` with `firebase.json` hosting and
rules config. Real on-device/cloud AI needs the owner's Firebase project (`.env`) and is
verified by the owner. Deploying is the owner's action.
