# Shop Helper

Built by **P MAJ LABS LLC**.

## What it is

Shop Helper is a free AI chat helper for small-business websites. The shop owner signs
in with Google, types in their store info (hours, contact, products, FAQs, policies)
and gets one `<script>` line to paste into their site. Visitors then chat with a
helper that answers only from that store info.

The value: the answer runs on the **visitor's own device**, on Chrome's built-in AI
model, so a helpful website costs the shop nothing per message. Browsers without an
on-device model fall back to cloud Gemini under a monthly answer budget the owner sets,
and then to a no-AI basic mode. Every answer says where it ran. The owner's dashboard
turns visitors' questions into decisions: what to stock, which questions keep coming
up, and what the helper couldn't answer.

## How it uses Firebase AI Logic hybrid inference

All AI goes through one adapter, the `src/ai/` folder. It is the only code that
imports `firebase/ai` (Firebase AI Logic), and a test enforces that.

For each question the adapter picks an engine, in this order:

1. **On-device**: Chrome's built-in model (Gemini Nano), used only when Chrome reports
   it `available`. The widget never starts a model download on a visitor's machine.
2. **Cloud**: Gemini through Firebase AI Logic, used only when on-device is not
   available, the Remote Config key `cloud_fallback_enabled` is true, the store's
   monthly budget is above 0, and one unit of this month's budget was reserved in a
   Firestore transaction *before* the call. Firestore rules enforce the limit.
3. **Basic mode**: no AI. Up to 3 FAQ entries that best match the question's words,
   followed by the store's contact details and hours.

If an AI call fails or takes longer than 30 seconds, the visitor sees "The AI couldn't
answer just now." followed by the basic-mode answer. Each answer is labelled
**On this device**, **Cloud** or **Basic mode**, taken from the SDK's
`inferenceSource` (what actually ran), not from what was requested.

`src/ai/router.ts` chooses the engine, `src/ai/firebaseLegs.ts` calls Firebase AI
Logic, and `src/ai/twin.ts` is a stand-in used only on the dev server and in tests
(a production build with it switched on fails).

## Features

- Google sign-in; one store per owner, created on first sign-in.
- Store editor: name, description, hours, contact, products (with price and stock),
  FAQs, policies, accent colour and greeting, with inline messages naming any field
  to fix.
- Embed page: the exact snippet with a Copy button and a live preview of the widget.
- Chat widget: a round button bottom-right in the shop's accent colour, a 380×560
  panel on desktop and a full-screen sheet on phones, isolated from the host page's
  styles in a shadow root.
- Answers only from the store's info; an honest "I don't know" that points to the
  contact details; no medical advice.
- An engine label under every answer, with a one-line explanation on hover or tap.
- An anonymous question log: question text, topic, products mentioned, missing
  product, answered or not, engine, and dates. Entries expire after 90 days.
- Insights: total questions, counts by engine and the share that ran free on visitors'
  devices, top repeated questions, questions per topic, "Consider stocking",
  "Couldn't answer" with "Add as FAQ".
- Budget: this month's cloud answers used against the limit, and the monthly limit
  (0 turns cloud answers off). The month resets on the 1st (UTC).
- "Delete all questions", confirmed by typing DELETE.
- A demo shop, Sunrise Nutrition, at `/demo/`.

## Built during the contest

Shop Helper was newly built from a written spec between Nov 11 and Nov 30, 2026, with
AI coding assistants, and uses no other pre-existing code. The spec is in the `spec/`
folder.

## Local setup

You need Node.js 20 or later and Java 11 or later (the Firebase emulators run on
Java). Everything runs on the local Auth and Firestore emulators; no Firebase project
or keys are needed.

Install:

```sh
npm install
```

Start the emulators, seed the demo shop and run the dev server, in one command:

```sh
npm run dev:all
```

Then open `http://127.0.0.1:5173/` for the dashboard (sign in as the seeded owner,
`owner@sunrise.test`) and `http://127.0.0.1:5173/demo/` for the demo shop. The page
footer says "Local emulator mode".

`npm run dev:all` re-seeds the demo shop on every start, so restarting it restores the
demo state. To run the seed on its own, against a fresh pair of emulators:

```sh
node scripts/with-emulators.mjs node scripts/seed-demo.mjs
```

Run the tests (they start their own emulators on free ports):

```sh
npm test
```

Type check, lint and the structure checks:

```sh
npm run check
```

Build (the dashboard, the demo page, and the single-file widget at `dist/widget.js`):

```sh
npm run build
```

## Running it on a real Firebase project

These are the owner's steps; nothing in this repo deploys by itself.

1. **Create the project.** In the Firebase console create a project and add a web app.
   Enable Authentication with the Google provider, Cloud Firestore, and Firebase AI
   Logic (Gemini Developer API).
2. **Env vars.** Copy `.env.example` to `.env` and fill in the web app's config
   (Project settings, Your apps). These values are public by design, but `.env` is
   not committed:
   - `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`,
     `VITE_FIREBASE_APP_ID`, `VITE_FIREBASE_MESSAGING_SENDER_ID`,
     `VITE_FIREBASE_STORAGE_BUCKET`
   - `VITE_RECAPTCHA_ENTERPRISE_SITE_KEY` (see App Check)
   - `VITE_APP_CHECK_MODE=production` (or `debug` while testing)
   - `VITE_USE_EMULATORS=false` and `VITE_AI_TWIN=false`
   - `VITE_WIDGET_ORIGIN`, the address the site is served from, for example
     `https://your-project.web.app`
3. **App Check.** Create a reCAPTCHA Enterprise key for your domains, register the web
   app with the reCAPTCHA Enterprise provider in App Check, and put the site key in
   `VITE_RECAPTCHA_ENTERPRISE_SITE_KEY`. Enforce App Check for Firestore and Firebase
   AI Logic. A build without this config shows a startup error instead of running.
   With `VITE_APP_CHECK_MODE=debug` the browser console prints a debug token; register
   it under App Check, Manage debug tokens, and never commit it.
4. **Remote Config keys.** Add these parameters and publish:
   - `cloud_model` (string, default `gemini-3.5-flash-lite`)
   - `cloud_fallback_enabled` (boolean, default `true`)
   - `default_monthly_budget` (number, default `300`)
   - `max_question_chars` (number, default `500`)
5. **Firestore TTL policy.** So old questions are removed, add a TTL policy on the
   `expireAt` field of the `questions` collection group (Firestore, TTL, Create
   policy), or with the Google Cloud CLI:

   ```sh
   gcloud firestore fields ttls update expireAt --collection-group=questions --enable-ttl --project=YOUR_PROJECT_ID
   ```

6. **Deploy.** Build, then deploy the rules, indexes and hosting:

   ```sh
   npx firebase login
   npx firebase use --add          # pick your project and name the alias "live"
   npx firebase deploy --only firestore:rules,firestore:indexes,hosting -P live
   ```

   Hosting builds first (`npm run build`, from `firebase.json`'s predeploy), and the
   build fails if a setting the app needs is missing. The default project in
   `.firebaserc` is the emulators' `demo-shop-helper`, so always deploy with `-P live`.
   `firestore.indexes.json` also sets the 90-day TTL policy on `questions.expireAt`.

   Shops paste the snippet from the dashboard's Embed page into their sites.

## Licence

Copyright 2026 P MAJ LABS LLC. Licensed under the Apache License 2.0; see `LICENSE`.
