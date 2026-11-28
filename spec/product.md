# Product

## Summary

Shop Helper is a free AI chat helper for small-business websites. The owner signs in,
pastes their store info, and gets one `<script>` snippet. Visitors chat with a helper
that answers only from that store info. The answer runs on the **visitor's own Chrome
on-device model** (Gemini Nano via Firebase AI Logic hybrid inference), so it costs the
owner nothing; browsers without one fall back to cloud Gemini under a monthly answer
budget the owner sets, then to a no-AI basic mode. Every answer shows where it ran. The
owner's dashboard turns visitors' questions into decisions: what to stock, which
questions keep coming up, what the helper couldn't answer.

Pitch: on-device AI moves the cost of a helpful website off the small business.

## Primary user

A small-shop owner (the demo: a supplement/nutrition shop) who has a simple website,
no developer, and no budget for a per-message chatbot. The job: "answer my customers'
routine questions when I can't, and tell me what they're asking for."

Secondary: the shop's website visitor, who wants a fast, honest answer.

## Done-list

Each item is checkable against the running app.

1. **Sign in.** The owner signs in with Google on the dashboard. On first sign-in a
   store is created for them (one store per owner) with an empty profile and the default
   budget, and they land on the Store editor.
2. **Edit store info.** The owner edits and saves: store name, short description,
   hours (free text), contact (phone, email, address — each optional, at least one
   required), products (name, price text, description, in-stock yes/no), FAQs
   (question + answer), policies (shipping, returns, other — free text), accent colour,
   and greeting. Invalid input (missing store name, no contact method, a field over its
   limit, an invalid colour) shows an inline message naming the field, and nothing is
   saved until it is fixed. A successful save says "Saved". Reloading shows the saved
   values.
3. **Embed.** The Embed page shows the exact snippet with the store's ID and a Copy
   button ("Copied" confirms), and a live preview of the widget using the saved info.
4. **Widget.** On any page that includes the snippet, a round chat button appears
   bottom-right in the accent colour. Clicking it opens a panel with the store name and
   the greeting. The widget's styles do not affect the host page and the host page's
   styles do not break the widget. It works at phone width (360px) and on desktop. It
   can be closed and reopened; the conversation stays for that page visit.
5. **Answers from store info.** A visitor's question is answered using only the
   store's info. Each answer carries a label: **On this device**, **Cloud** or
   **Basic mode**, plus a one-line explanation on hover/tap ("Ran on your device's
   built-in AI — free for this shop", "Ran on Google's cloud AI", "AI isn't available
   right now — here are the closest answers from this shop").
6. **Engine choice** (constitution 1–2), decided per question:
   on-device if Chrome's model is `available` → else cloud if Remote Config
   `cloud_fallback_enabled` is true, the store's monthly budget is above 0, and a unit
   of this month's budget is successfully reserved → else basic mode.
7. **Basic mode** shows up to 3 FAQ entries whose words best match the question, or,
   if none match, "I couldn't find that in this shop's info," and always ends with the
   store's contact details and hours.
8. **Honest "I don't know".** When the store info doesn't cover the question, the AI
   says so plainly and points to the contact details; it never invents products,
   prices, stock or policies. It never gives medical advice (it suggests asking a
   doctor or pharmacist) — relevant for the supplement demo and kept for all stores.
9. **AI failure** (on-device error, cloud error, timeout after 30 s): the visitor sees
   "The AI couldn't answer just now." followed by the basic-mode result, labeled Basic
   mode. A reserved cloud unit is not refunded (simplicity; documented).
10. **Question log.** Every question the visitor sends is logged under the store with
    exactly: question text (≤500 chars), topic (one of hours, shipping, returns,
    product, pricing, policy, contact, other), products mentioned (catalog names),
    `missingProduct` (a product the visitor wanted that isn't in the catalog, or none),
    `answered` (did the store info cover it), engine (`device` | `cloud` | `basic`),
    `createdAt`, `expireAt` (createdAt + 90 days). Nothing else (constitution 6).
11. **Insights.** The dashboard's Insights page, over the last 90 days, shows:
    total questions; counts by engine and the share that ran free on visitors' devices;
    top 10 repeated questions (grouped case- and punctuation-insensitively) with counts;
    questions per topic; **Consider stocking**: missing products with counts, most
    asked first; **Couldn't answer**: the latest 20 unanswered questions, each with a
    "Add as FAQ" action that pre-fills a new FAQ in the Store editor. An empty log shows
    an empty state that explains how to get questions (install the snippet / try the demo).
12. **Budget.** The dashboard shows this month's cloud answers used vs. the limit and a
    budget field (whole number 0–100000; 0 turns cloud fallback off for this store).
    The month resets on the 1st (UTC). The limit is enforced by Firestore rules, not only
    by the widget.
13. **Delete the log.** "Delete all questions" asks for confirmation (type DELETE) and
    then removes every logged question for the store; Insights shows the empty state.
14. **Demo shop.** `/demo/` is a nutrition shop page (fictional "Sunrise Nutrition",
    seeded products, FAQs, policies) with the widget installed, used for the video.
    A seed script creates the demo store in the emulator, with exactly this content:
    - Owner account (Auth emulator, Google provider): email `owner@sunrise.test`,
      display name "Sunrise Owner".
    - Name "Sunrise Nutrition"; greeting "Hi! Ask me anything about Sunrise Nutrition.";
      hours "Mon–Sat 9am–7pm, Sun 11am–5pm"; phone "(555) 010-0199"; email
      "hello@sunrisenutrition.test"; address "123 Main St, Springfield"; budget 300.
    - Products: Whey Protein Vanilla, $39.99, in stock; Creatine Monohydrate, $24.99,
      in stock; Berry Blast Pre-Workout, $34.99, out of stock; Daily Multivitamin,
      $19.99, in stock.
    - FAQs: "Do you offer free shipping?" → "Yes, shipping is free on orders over $50.";
      "What is your return policy?" → "Unopened items can be returned within 30 days
      for a full refund."; "Do you have a loyalty program?" → "Yes, you earn 1 point
      per dollar and get $5 off for every 100 points."
    - Policies: shipping and returns say the same as the two FAQs above.
    - 12 sample questions: "Do you offer free shipping?", "do you offer free shipping"
      and "Do you offer FREE shipping??" (shipping, answered, device); "Do you sell
      ashwagandha?" three times (product, missingProduct "ashwagandha", unanswered;
      device, device, cloud); "Do you carry magnesium glycinate?" (missingProduct
      "magnesium glycinate", unanswered, cloud); "Do you offer student discounts?"
      (pricing, unanswered, device); "What are your hours?" (hours, answered, device);
      "How much is the whey protein?" (pricing, answered, cloud); "What is your return
      policy?" (returns, answered, basic); "Is the creatine in stock?" (product,
      answered, device).
    Re-running the seed restores exactly this state (profile, budget, the 12 questions,
    no cloud usage this month).
15. **Isolation.** A signed-in owner can read and change only their own store's
    private data (question log) and edit only their own store. Anyone can read a store's
    public info and this month's usage count, and can add a valid question entry, but
    cannot read, change or delete question entries.
16. **Contest-ready repo.** The repo root has `LICENSE` (the full Apache License 2.0
    text) and `README.md`. The README covers, in this order: what Shop Helper is and
    its value proposition; how it uses Firebase AI Logic hybrid inference at runtime
    (naming the adapter folder `src/ai/` and the engine order on-device → cloud →
    basic mode); the feature list; a "Built during the contest" section saying the
    project was newly built from a written spec between Nov 11 and Nov 30, 2026 with
    AI coding assistants and no other pre-existing code; local setup (install,
    emulators, seed, dev server, tests, build); and the owner's steps for a real
    Firebase project (env vars, App Check, Remote Config keys, Firestore TTL policy,
    deploy). It contains no keys, secrets or personal data.

## Core flows

### Flow 1 — Owner onboarding
1. Owner opens `/` → sees a short landing card ("Free AI helper for your shop's
   website, running on your visitors' devices") and "Sign in with Google".
2. Signs in → store created if none → Store editor.
3. Fills info → Save → "Saved".
4. Opens Embed → copies snippet → pastes into their site.

### Flow 2 — Visitor question
1. Visitor opens the shop's page → chat button appears (widget loads store public info
   and Remote Config; if the store ID is unknown, the widget shows nothing and logs one
   console warning).
2. Clicks button → panel with greeting.
3. Types a question (≤500 chars; longer input is blocked with a counter) → Send.
4. "Thinking…" indicator → answer appears with its engine label.
5. The question is logged (flow 2 never blocks on logging; a logging failure is a
   console warning only).

### Flow 3 — Owner reviews insights
1. Owner opens Insights → sees the numbers and lists from done-list 11.
2. Clicks "Add as FAQ" on an unanswered question → Store editor with a new FAQ whose
   question is pre-filled → types the answer → Save.

### Flow 4 — Budget and deletion
1. Owner sets budget → Save → meter shows used/limit.
2. Owner deletes the log → confirm → empty state.

## Data model (prose)

- **Store** (`stores/{storeId}`, generated ID): `ownerUid`, public profile (name,
  description, hours, contact, products[], faqs[], policies, accentColor, greeting),
  `monthlyCloudBudget` (int), `createdAt`, `updatedAt`. Publicly readable.
- **Usage** (`stores/{storeId}/usage/{YYYY-MM}`): `cloudAnswers` (int). Publicly
  readable; can only be created at 1 or incremented by exactly 1, never above the
  store's budget, and only for the current UTC month.
- **Question** (`stores/{storeId}/questions/{id}`): the fields in done-list 10.
  Create-only for anyone (validated); read and delete by the store owner only.
- Lifecycle: stores are never deleted in v1. Questions expire at `expireAt` (the owner
  enables a Firestore TTL policy on `expireAt` — README step; the dashboard also
  ignores entries older than 90 days).

## Out of scope (v1)

- More than one store per owner; team members; visitor accounts.
- Payments, plans, any paid tier. The app is free.
- Cloud Functions or any server code of our own (Spark plan).
- Importing store info from a URL or file; images; voice; languages other than English.
- Editing or rating individual AI answers; email/notification to the owner.
- Storing whole conversations or any visitor identifier.
- Refunding a reserved cloud unit when the cloud call fails.
- Deploying, pushing, publishing (the owner does these).
