# Release v1.10.0-alpha.37 (staging only): Phase 6, build B (the morning briefing)

Date: 2026-12-19. Production stays on v1.8.0. Android app: 1.0.3 (unchanged). Builds on alpha.36.

## What changed

The second of the four Phase 6 builds (design boards 103–104): one status each morning, Primed, Steady or Recover,
from your 7-day trends against your own range and this morning's check-in. It replaces Ready / Caution / Easy day.

- **The rule** (`src/today/status.ts`), set at the end of the check-in:
  - **Recover** needs two separate signals at once: 7-day HRV under your usual range with a check-in below your normal
    spread; efforts of 7 or more on both of the last two days with a low check-in; or feeling unwell with night heart
    rate above your range two nights running.
  - **Primed:** the check-in at or above your usual, every other readable signal at or better than its middle value,
    and no guardrail.
  - **Steady:** anything else. One soft signal is a note and changes nothing.
  - Feeling unwell is a guardrail (an easy day only, never Primed); a symptom that needs a person pauses the
    briefing. Sleep is shown, never counted. No check-in, no status.
- **Your usual range** (`src/today/baseline.ts`): the 7 days to this morning, from 3 nights (HRV as ln RMSSD),
  against the 60 days before that week, mean ± 0.5 SD, from 14 nights and provisional under 28; one device at a time.
  The check-in's usual is the last 28 days (from 5 mornings), with its SD as the spread (at least 0.5).
- **One range on every screen.** The briefing, Your Numbers, Night Signals, the weekly review and the Recovery Status
  insight card now read the same range. The insight card's band moved from ± 1 SD to ± 0.5 SD (see below).
- **Screens.**
  - The briefing card sits on top of My Focus and the Briefing tab (the tab that was Readiness). It shows the status,
    the three-status scale, the line, the four signals behind it and "Why this status".
  - Why this status (Briefing tab) shows each signal against your usual, ticked when it counts, plus HRV over 4 weeks,
    the rule and your feeling.
  - The Readiness focus card is now Your Numbers, with 7-day lines.
  - Cardio Load's range follows the status: Primed → high, Steady → medium, Recover → very low.
  - The splash, the daily line and the weekly review's week strip use the three statuses.

## Checked on real data (on Nova's computer; only counts left it)

Primed is our own definition, and the design asked for it to be counted before shipping. On Nova's 35 Polar nights
(1 Nov–8 Dec), 18 mornings had enough nights for a range (14 of them provisional). Results on those 18:

- **7-day HRV under the range:** 5 mornings.
- **Watch signals allowing Primed:** 1 morning, so Primed stays rarer than Steady.
- **Resting pulse:** never above its range two nights running; watched once.
- **The old ± 1 SD band:** flagged no low week at all, which is why the range moved to ± 0.5 SD (the usual setting for
  7-day HRV in HRV-guided training).
- **Agreement with Polar's single-night Nightly Recharge:** loose (1 of 5 low weeks fell on a "compromised" or lower
  night). This is expected, since one is a 7-day trend and the other a single night.

## Tests and gates

- Typecheck clean.
- Unit: 618 passed, 10 skipped.
  - New `status.test.ts` (13), worked by hand:
    - the 7-day value and the range (60 days before the week, ± 0.5 SD, 14 and 28 nights);
    - one source at a time;
    - each Recover pair, a note for one signal, Primed and what blocks it, the guardrail, the pause;
    - "building" and "provisional".
  - The weekly review, splash, greeting and Cardio Load tests now use the three statuses.
- End-to-end, Chromium: 244 of 244. New `briefing.spec.ts` (2), from 48 made-up mornings:
  - Recover with both signals ticked;
  - the same 59–61 range on the briefing, Your Numbers, Night Signals and the insight card;
  - Steady with a note after a better check-in;
  - Primed, then Steady with the guardrail after a cold, then Paused after chest pain;
  - axe clean in light and dark.
- Staging end-to-end: 8 of 8.
- Budget: app shell 148.3 KB of 150 (was 146.4); CSS 14.4 of 15 (the old readiness styles left). The production build
  carries no seed.
- Lighthouse: performance 0.89 / 0.89 / 0.81 (largest contentful paint 3.4–3.9 s); accessibility, best practices and
  SEO 1.0; no assertion failures.

## For staff sign-off (from the design's "to test before building")

- The thresholds are design defaults: two hard days at effort 7 or more, a spread floor of 0.5, and ± 0.5 SD.
- Primed on more mornings once check-ins and effort ratings are in: count again after 4 weeks of real check-ins.

## Not in this build

The three actions with their whys, the template bank, fuel and stack timing, and the guardrail budget come in build C.
The payoff cards, weekly repairable counts, month view and share come in build D.

## Package

- `release/mi-pwa-v1.10.0-alpha.37-staging.zip` (plain), SHA-256 `6b30c0a700c87102`.
- `release/mi-pwa-v1.10.0-alpha.37-staging-baseline.zip` (with the staging seed, made on the computer), SHA-256
  `b314c9d1fc0d49e3`.
- **Not committed.** Production waits for Nova's go.
