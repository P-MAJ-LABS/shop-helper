# Demo video script (about 2:50)

Record at 1280x720 in Chrome. Two windows ready: the demo shop and the owner dashboard,
both signed in. Speak over the screen; no face cam needed.

## 0:00–0:20 — The problem

**Screen:** the Sunrise Nutrition demo shop.

> "Small shops get the same questions all day: are you open Sunday, do you ship free,
> do you carry this. A chatbot costs money every time it answers. Shop Helper is a free
> AI helper a shop owner adds with one line of code, and most answers cost the shop
> nothing, because they run on the visitor's own device."

## 0:20–1:00 — Answer on the device

**Screen:** click the round chat button. Ask "Do you offer free shipping?"

> "This answer ran on Gemini Nano, built into Chrome, through Firebase AI Logic's hybrid
> inference. The label says so: On this device. It's free for the shop."

Ask "Is the Berry Blast Pre-Workout in stock?" and then "Do you sell ashwagandha?"

> "It only answers from what the owner entered. Out of stock is out of stock, and when
> the shop doesn't list something, it says so and gives the shop's phone number. It
> never makes up a product or a price."

## 1:00–1:30 — Cloud fallback and basic mode

**Screen:** open `/demo/?sh_device=unavailable` (a browser without the on-device model).
Ask "What are your hours?"

> "No on-device model here, so Firebase AI Logic falls back to Gemini in the cloud. The
> label changes to Cloud."

**Screen:** dashboard, Budget page. Set the budget to 0, Save. Back to the shop, ask again.

> "The owner caps cloud answers per month. At zero, the visitor still gets help: basic
> mode matches the shop's own FAQs and gives contact details. It never just breaks."

## 1:30–2:20 — What the owner gets

**Screen:** dashboard, Insights page.

> "Every question lands here, with nothing that identifies the visitor. The owner sees
> what people ask most, how many answers ran free on visitors' devices, and Consider
> stocking: products people asked for that the shop doesn't carry. Ashwagandha, three
> times."

Scroll to Couldn't answer, click "Add as FAQ" on "Do you offer student discounts?",
type an answer, Save.

> "Questions it couldn't answer become FAQs in one click, so the helper gets better
> every week."

## 2:20–2:40 — Setup is one line

**Screen:** Embed page. Click Copy, then show the live preview.

> "Setup is a store form and one script tag. The preview runs the real widget."

## 2:40–2:50 — Close

**Screen:** back to the shop with an On this device answer showing.

> "Shop Helper, by P MAJ LABS: Firebase AI Logic hybrid inference, Firestore, Auth,
> App Check and Remote Config, built so a small shop gets an AI helper that's free by
> default."
