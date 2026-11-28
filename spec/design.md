# Design

- **Feel:** friendly small shop. Chat like Intercom/Crisp; dashboard like a simple
  Stripe settings page. Not: a dense admin console, a dark hacker theme.
- **Theme:** light by default (no dark mode in v1). Background warm off-white `#FBFAF7`,
  surfaces white, text `#1F2A24`, muted `#5B675F`, borders `#E6E3DC`.
- **Accent:** fresh green `#2E8B57` for the dashboard. The widget uses the store's
  chosen accent (default the same green); text on accent must reach 4.5:1 contrast
  (auto-pick white or near-black).
- **Shape:** rounded (12px cards, 20px chat bubbles, pill buttons), soft shadows, roomy
  spacing (8px grid), one sans font stack (system UI), 16px base.
- **Engine labels:** small pills under each answer: On this device (green, leaf/chip
  icon), Cloud (blue), Basic mode (grey). Same words everywhere.
- **Words:** plain, warm, short. "Saved", "Copied", "Ask a question…". No jargon like
  "inference" in visitor-facing text; the dashboard may say "on-device AI".
- **Dashboard layout:** top bar (logo "Shop Helper", store name, sign out), left nav on
  desktop / top tabs on phone: Store, Embed, Insights, Budget. Desktop-first but usable
  at 360px.
- **Widget:** 56px round button bottom-right, panel 380×560 on desktop, full-screen
  sheet under 480px wide. Header in accent colour with store name and close button.
- **Insights:** number cards at top (Questions, Free on visitors' devices %, Cloud,
  Basic), then lists. Simple horizontal bars, no chart library.
- **Accessibility:** keyboard reachable, visible focus rings, labels on every input,
  `aria-live` for new answers.
