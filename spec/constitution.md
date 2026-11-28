# Constitution

Rules every chunk respects, whatever seems clever at the time. Every chunk brief carries them.

1. **The visitor's device first.** An answer runs on the visitor's on-device model
   whenever Chrome reports it `available`. Cloud runs only when on-device is not
   available, cloud fallback is enabled, and a unit of this month's budget was reserved
   *before* the call. With no budget left, the answer is basic mode. There is no other path.
2. **Never start a model download on a visitor's machine.** The widget only uses an
   on-device model that is already `available`; `downloadable` or `downloading` count as
   unavailable.
3. **Every answer says where it ran:** "On this device", "Cloud" or "Basic mode", taken
   from what actually ran (the SDK's `inferenceSource` for AI answers), never from what
   was requested.
4. **All AI goes through one adapter** (`src/ai/`), using Firebase AI Logic (`firebase/ai`)
   at runtime. Nothing else imports `firebase/ai`. A twin of the adapter stands in for
   development and tests only and never ships enabled in a production build.
5. **Records are keyed by generated IDs.** A store is keyed by a Firestore-generated ID
   and owned via `ownerUid` (the Firebase Auth uid). Email is never a key.
6. **Visitors stay anonymous.** A question log entry holds only: question text, tags,
   engine, answered flag, `createdAt`, `expireAt`. No visitor ID, IP, user agent, cookie
   or conversation ID is stored, anywhere.
7. **Firestore rules are the backend.** The Spark plan has no Cloud Functions, so every
   ownership check, field shape, size cap and budget cap is enforced in
   `firestore.rules` and covered by rules tests against the emulator.
8. **App Check is always on outside the local emulator.** A production build throws
   at startup (visible error, no silent skip) if its App Check config is missing.
   Debug tokens are accepted when the build says `debug`.
9. **No secrets in the repo.** The Firebase web config is public; it comes from `VITE_`
   env vars. `.env.example` is committed, `.env*` files with values are ignored.
   No debug token, service account or API secret is ever committed.
10. **Errors reach people as words they can act on.** An AI failure shows a sentence and
    falls back to basic mode; a save failure says what to fix. No silent catch.
11. **Destructive actions confirm.** Deleting the question log needs an explicit confirm.
12. **Size caps:** at most 400 code lines per file and 100 per function (comments free),
    enforced by the build.
