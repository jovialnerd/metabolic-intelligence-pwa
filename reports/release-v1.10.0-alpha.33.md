# Release v1.10.0-alpha.33 (staging only): up to three goals

Date: 2026-12-18. Production stays on v1.8.0. Android app: 1.0.3 (unchanged). Builds on alpha.32.

## Why

Nova asked (18 Dec) that Step 1 allow three of its options, not two: for example sport, biomarkers, and energy and
fitness together. (alpha.32 had raised the focus tags under each goal to three; that stays.)

## What changed

- **Step 1:** pick up to three of the four goals. The first is main ("Make main" moves another to the front); a fourth
  is greyed out until one is off.
  - Lead: "Pick up to three that fit. The first is your main: it sets your headline and leads My Focus."
  - The count line: "1 picked: it leads My Focus. You can add two more.", "2 picked. Main: … You can add one more.",
    "3 picked. Main: …".
- **What a third goal adds:**
  - **My Focus:** the main goal's cards, then each other goal's first two cards not already there (in the order
    picked), then the insight cards of all of them. Sport, biomarkers and energy give: plan, readiness, workout, week,
    signals, BioAge, insights, Daily Line, match day, jump.
  - **Step 2** asks what any of the goals needs (sports, the full week with match days, wake and sleep times).
  - **Show the science** starts on if any goal has it on.
  - **Insights** put all three goals' insights first, main goal's first.
  - **Setup line** (My Focus and You): "Set up for: athlete (main), with longevity, plus energy and fitness."
  - **Blueprint:** "Leads My Focus: Sport · also biomarkers and ageing · energy and fitness".
- **Unchanged, from the main goal only:** the welcome-style headline, the quick test and capacity when no sport is
  picked, and the profile accent.

## Tests and gates

- **Unit:** `tests/unit/setup.rules.test.ts` adds three-goal tests: My Focus in two orders, Coach as one of three, the
  insights' order, Show the science, Step 2's questions and the setup line. Vitest: 574 passed, 10 skipped.
- **End-to-end:** `e2e/onboarding.spec.ts` adds a three-goal run (Step 1's count and the greyed fourth, Step 2's
  questions, the blueprint, My Focus's ten cards, the setup line in You) and checks a third pick in the main test.
  Chromium: 238 of 238 passed. Staging: 8 of 8 passed.
- **Typecheck:** clean. **Production build:** carries no seed. **Budget:** shell JS 145.3 KB gz of 150; CSS 14.7 of 15.
- **Lighthouse:** accessibility, best practices and SEO 1.0. **Performance 0.74–0.80, still below the 0.85 gate.**
  - The test machine stays noisy (benchmark index 1,040–1,890; speed index swinging 2.2–6.8 s between identical runs).
  - Opening a new phone on the welcome or directly on Step 1 scored the same within that noise (0.63–0.78 vs
    0.68–0.80). Worth a run on a quieter machine before production.

## Package

- `release/mi-pwa-v1.10.0-alpha.33-staging.zip` (plain), SHA-256 `a463041ce0388c7f`.
- `release/mi-pwa-v1.10.0-alpha.33-staging-baseline.zip` (with the staging seed, made on the computer), SHA-256
  `41e05ce1dca56a6d`.
- **Not committed.** Production waits for Nova's go.
