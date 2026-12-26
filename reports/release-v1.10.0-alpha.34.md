# Release v1.10.0-alpha.34 (staging only): welcome headlines

Date: 2026-12-19. Production stays on v1.8.0. Android app: 1.0.3 (unchanged). Builds on alpha.33.

## What changed

Nova's wording for the four welcome headlines (19 Dec):

1. We connect your biomarkers to your real-world physiology, translating complex cellular science into
   evidence-based, actionable clarity.
2. We line up yesterday’s sleep, fuel and recovery with today’s performance, hence the patterns in your own data
   become visible and testable.
3. We sort 146 markers into 32 categories, each tied to a process your body runs (fuel, repair, defense, signaling),
   so every result has meaning.
4. Each value is placed beside published scientific reference data for age 25 and the corresponding age, showing
   where it stands along with the studies behind it.

The Your Blueprint card in My Focus (first week) uses the same sentences for headlines 1, 2 and 4; for sport, "today’s
performance" there names the sport kind (for example "today’s explosive power, hence the patterns…"). The design page
(Day-one UX phases) carries the same wording.

## Tests and gates

- Unit: 574 passed, 10 skipped (the headline test follows the new wording).
- End-to-end: onboarding, accessibility and splash, 118 of 118 passed (the welcome's first headline is checked word
  for word). Text only; no other screen changed since alpha.33, whose full run passed 238 of 238.
- Typecheck clean; budget within limits; production build carries no seed.
- Each headline checked on a 390 × 844 screen: no overflow, buttons in view.

## Package

- `release/mi-pwa-v1.10.0-alpha.34-staging.zip` (plain), SHA-256 `e8e6e6e04d0a7e49`.
- `release/mi-pwa-v1.10.0-alpha.34-staging-baseline.zip` (with the staging seed, made on the computer), SHA-256
  `c5d312d9fe8d60c1`.
- **Not committed.** Production waits for Nova's go.
