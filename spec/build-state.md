# Build state — spec amendments captured during the build


## Chunk 4 — AI adapter, router and twin (added 2026-11-29)

Accepted by the build lead: The twin rule is not marked strict in the plan, so it is scoped: judged on its examples and inputs of the same kind. Every example the spec and the sealed scenarios use now works (ashwagandha and other unlisted products give missingProduct, the loyalty FAQ, free shipping, return policy and hours are answered), and 78 tests pass. The skeptic's new cases ("workout program", "shipping boxes", "delivery drones") are cases where an unlisted product's name contains a word from a real FAQ or policy. twins/firebase-ai.md defines the twin as a word-overlap stand-in, so it cannot fully separate those from a deterministic match. A fourth round would only move the line again. The router, budget gating, timeout, labels and the firebase/ai boundary all held in every review.

Follow-ups it left, not blocking:
- Twin: a 'Do you sell/have X' question for an unlisted product whose name shares a word with an FAQ question or a policy keyword (e.g. 'workout program', 'shipping boxes', 'delivery drones', 'open-box blenders') gets that FAQ or policy answer instead of missingProduct. Dev/demo stand-in only; the real model does not use this path.
- Twin's generic-word list (item, thing, free, full, policy, ...) is the builder's own choice; the spec leaves overlap strength open.


## Chunk 7 — Embed page (added 2026-11-29)

When the Embed page's live preview cannot start (mountWidget rejects or returns no panel), the preview frame shows a sentence saying the preview couldn't be shown and what to try (e.g. reload, or save your store info first); errors are never only logged to the console.
