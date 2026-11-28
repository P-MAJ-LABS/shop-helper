# Twin: Firebase AI Logic (on-device + cloud)

Why a twin: real cloud Gemini needs the owner's Firebase project and is metered, and
Chrome's on-device model is not present in CI or most dev browsers. Firestore and Auth
use the official emulators instead (no twin).

## Where it plugs in

At the AI adapter boundary (`src/ai/`): the twin replaces the on-device leg's
availability check + call and the cloud leg's call. The router, budget reservation,
parsing, logging and labels run unchanged. Enabled only when `VITE_AI_TWIN=true`
(dev/test); a production build with it set fails.

## Controls (host-page URL query, twin only)

- `sh_device=available|downloadable|downloading|unavailable` (default `available`):
  what `LanguageModel.availability` reports.
- `sh_cloud=ok|error|slow` (default `ok`): cloud call succeeds, throws, or takes 35 s
  (exercises the 30 s timeout).
- `sh_device_fail=1`: the on-device call throws after availability said `available`.

## Behaviour

- Answers after ~400 ms with the JSON object format the real prompt asks for, built
  deterministically from the store info it was given: best FAQ match by word overlap →
  that FAQ's answer; a catalog product named → its price/description/stock; hours /
  shipping / returns keywords → those fields; otherwise `answered: false` with "I don't
  have that in this shop's info — you can reach the shop at …".
- "Do you sell/have/carry X" where X is not a catalog product → `missingProduct: X`,
  `answered: false`.
- Reports `inferenceSource` = on-device for the device leg and in-cloud for the cloud
  leg, so labels come from the same code path as real responses.
- Keeps no state.
