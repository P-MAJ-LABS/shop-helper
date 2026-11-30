# Launch readiness

Items deferred from per-chunk verification because they require real third-party credentials, HTTPS staging, or production data. **None of these may be deferred past public launch.** Each entry must include a concrete "how to verify" step.

## Chunk 1012 — Finish fix 1: hostile findings (recorded 2026-11-29)

Deploying the new rules to a real project: Run `firebase deploy --only firestore:rules`, then sign in to the dashboard once with an owner whose store already exists. It should write `owners/{uid}` naming the oldest store. Then ask a few widget questions on a site that loads the widget, and check that `stores/{id}/limits/questions` and the usage window fields appear.
Question expiry: the 90-day TTL policy on `questions.expireAt` is declared in `firestore.indexes.json` (`fieldOverrides`, `"ttl": true`) and goes out with `firebase deploy --only firestore:indexes`. Verify in the console under Firestore, TTL, that the policy on `questions` / `expireAt` shows Serving.
Abuse ceilings the rules cannot reach (many Google accounts, direct Gemini calls, prompt-injected tags): In the Firebase console, enforce App Check for Firestore and AI Logic, and set AI Logic per-user rate limits and a project budget alert. This needs the real project and a billing account.
