# Release v1.10.0-alpha.38 (staging only): Phase 6, build C (actions, fuel and guardrails)

Date: 2026-12-19. Production stays on v1.8.0. Android app: 1.0.3 (unchanged). Builds on alpha.37.

## What changed

The third of the four Phase 6 builds (design boards 103, 108, 112 and 115): up to three actions each morning under
the briefing, fuel by the day's work on Plan › Day, one guardrail a morning, staff cards and youth mode.

- **Three for Today** (under the briefing on My Focus and on the Briefing tab):
  - Train (Move for health goals), Fuel, and a third slot: Sleep, the quick test on a test day, or an item from your
    own stack. Each action has its why in your own numbers ("7-day HRV 50 ms, under your usual 59–61, and energy 2
    against your usual 4.").
  - The bank follows the status: Recover swaps the session for 40 min easy (or rest); Steady trains as planned;
    Primed names the key session and carbohydrate at every meal. Its wording rotates by day.
  - Done, Swap and Not today are kept for the day. "Not today" reads as a choice, not a failure.
  - No actions before the check-in, none while the briefing is paused.
- **Guardrails** (any one rules Primed out):
  - feeling unwell (always shows);
  - no rest day in 7;
  - efforts of 7 or more on both of the last two days;
  - this week's load over last week's by more than 10% (effort × minutes);
  - a session over 1.1 × your longest in the 30 days before;
  - 7-day sleep under 7 h (8 h under 18);
  - night heart rate 3 over its middle two nights running;
  - caffeine closer to bed than about 9 h (13 h at 200 mg or more).
- **The budget:** one guardrail a morning, kept for the day; a repeat waits 72 hours unless it gets worse; passed over
  twice it steps back until it gets worse (one "Not today" a morning counts). The briefing card now names only
  feeling unwell; the rest show with the actions.
- **Staff cards** (always shown, naming no cause): ferritin under 35 µg/L, a routine lab value outside the lab's own
  range, a 7-day resting pulse under 40 (50 under 18). An iron food action appears only for ferritin 35–50 µg/L.
- **Youth mode** under 18: food only (no stack or caffeine actions), portions with no grams, weight or calories,
  sleep 8 to 10 hours, growth and head-knock notes, and set-up with a parent or guardian.
- **Plan › Day fuel:**
  - carbohydrate in portions at breakfast, lunch, before the session and dinner, by the day's band (ACSM/AND/DC 2016:
    light 3–5, moderate 5–7, high 6–10 g/kg/day; the portion counts are a design default);
  - it steps down with the briefing (Recover, unwell, two hard days, no rest day) and never below the light band;
  - protein four times, at the plan's own times; "New to Your Stack?" under the plan.
- **Start-up:** the new cards load on first use; the weekly review engine left the start-up bundle, so the app shell
  went down (147.6 KB, was 148.3).

## Checked on real data (on Nova's computer; only counts left it)

How often the guardrails would fire on Nova's Polar export (38 mornings, 35 nights, 38 sessions; Nov–Dec 2026):

- no rest day in 7, a longer session, short sleep: 0 mornings each;
- night heart rate up two nights running: 1 morning (of 18 with a range);
- the load guardrail could not be counted (7 of 38 sessions have an effort rating);
- shown by the budget: 1 guardrail in the whole period, so the one-a-morning budget was never tested by crowding.

## Tests and gates

- Typecheck clean.
- Unit: 638 passed, 10 skipped. New `actions.test.ts` (20):
  - each guardrail with its detail line, unwell first, Primed ruled out;
  - the budget: one a morning, the 72-hour repeat, stepping back after two passes, one pass a morning, unwell always;
  - Three for Today for Recover, Steady and Primed, a guardrail leading, youth mode, a paused briefing, no "because"
    or forecasts in the bank;
  - caffeine timing; fuel bands stepping down; staff cards, including a lab metric outside the registry.
- End-to-end, Chromium: 247 of 247. New `actions.spec.ts` (3), from made-up mornings:
  - Recover with short sleep: Sleep first, one guardrail, Not Today noted; Done / Swap / Not today kept after a
    reload; the same card on the Briefing tab; Plan › Day light band and protein four times;
  - Primed on a training day: the key session, the top band, no guardrail;
  - youth mode: In bed by 22:30, 8 to 10 hours, no stack, the youth card, a staff card for a pulse of 45, portions
    only on Plan › Day;
  - axe clean in light and dark on Today and Plan.
- Staging end-to-end: 8 of 8.
- Budget: app shell 147.6 KB of 150; CSS 14.4 of 15. The production build carries no seed.
- Lighthouse: performance 0.89 / 0.83 / 0.86; accessibility, best practices and SEO 1.0; no assertion failures.

## For staff sign-off (from the design's "to test before building")

- Design defaults: the 10% week-on-week load line, 1.1 × the longest session, night heart rate +3 two nights, the
  resting pulse lines (40 and 50), the portion counts, and the guardrail budget itself.
- Measure in build D: actions done, "not today" and passed-over rates.

## Not in this build

The payoff cards, weekly repairable counts, the month view with labs beside actions, and the PDF share come in build D.

## Package

- `release/mi-pwa-v1.10.0-alpha.38-staging.zip` (plain), SHA-256 `1617a7c42521c998`.
- `release/mi-pwa-v1.10.0-alpha.38-staging-baseline.zip` (with the staging seed, made on the computer), SHA-256
  `a4865b9edc352f09`.
- **Not committed.** Production waits for Nova's go.
