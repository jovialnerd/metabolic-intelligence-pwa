# Release v1.10.0-alpha.32 (staging only): up to three focus tags

Date: 2026-12-18. Production stays on v1.8.0. Android app: 1.0.3 (unchanged). Builds on alpha.31.

## Why

Nova asked (18 Dec) that a user can pick up to three focus types under a goal in Step 1, not only two.

## What changed

- **Step 1:** each pick takes up to three focus tags (was two).
  - Sport and coaching have three tags, so all three can be on.
  - Biomarkers and ageing, and energy and fitness, have four: any three; the fourth waits until one is off.
  - All the tags picked shape My Focus: each moves its cards up, and each tag's insight moves to the front (the last
    one picked ends first).
- **The one-time "new layout" card:** Got it now hides the card once the choice is saved. Before, a very quick reload
  could bring it back once (seen as an occasional test failure).

## Tests and gates

- **Unit:** `tests/unit/firstdays.test.ts` adds a test: three tags allowed, every goal has at least three, and all
  three apply to the card and insight order. Vitest: 573 passed, 10 skipped.
- **End-to-end:** `e2e/onboarding.spec.ts` turns all three sport tags on and off, and checks that a fourth biomarker
  tag waits. Chromium: 237 of 237 passed. Staging: 8 of 8 passed.
- **Typecheck:** clean. **Production build:** carries no seed.
- **Budget:** shell JS 145.3 KB gz of 150; CSS 14.7 KB of 15.
- **Lighthouse:** accessibility, best practices and SEO 1.0. **Performance 0.72–0.80, below the 0.85 gate,** on a test
  machine still slower than usual (benchmark index 1,480–1,780).
  - Side by side under Lighthouse's own server, five runs each: alpha.30 scored 0.66–0.82 (mean 0.74), alpha.32
    0.67–0.76 (mean 0.72). Within the machine's noise; no regression shows.

## Package

- `release/mi-pwa-v1.10.0-alpha.32-staging.zip` (plain), SHA-256 `412e37d19004c9e0`.
- `release/mi-pwa-v1.10.0-alpha.32-staging-baseline.zip` (with the staging seed, made on the computer), SHA-256
  `6ccfad92a2b4f9f0`.
- **Not committed.** Production waits for Nova's go.
