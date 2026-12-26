# Release v1.10.0-alpha.35 (staging only): Cardio Load

Date: 2026-12-19. Production stays on v1.8.0. Android app: 1.0.3 (unchanged). Builds on alpha.34.

## What changed

Polar's Training Load Pro metric, worked out on the phone from data the app already stores (`src/train/cardio.ts`).
Nova's decisions (18 Dec): Polar's four status words without risk claims; a range for today with a "so far today"
count; heart-rate settings from the Polar export, editable; straight to a staging build.

- **Cardio Load per workout.** Banister's TRIMP over the stored 5-second heart-rate curve, from resting and maximum
  heart rate and one of Banister's two weighting curves (A 0.64·e^1.92x, B 0.86·e^1.67x). Polar's own number wins when
  its account export carried it. Every screen reads workouts through one function (`useSessions`), so the list, the
  detail, My Focus and the insight cards show the same number.
- **Heart-Rate Settings** (Train › Workouts, was the maximum card): maximum, resting heart rate and the curve, each
  saying where it comes from. Typed values win; until then Polar's physical settings from the newest export workout
  (maximum, resting, and the curve its sex setting selects; nothing else from that block is read or kept); the maximum
  falls back to the highest heart rate on record. The zones use the same maximum.
- **Polar export.** Reads Muscle Load (kJ) and the physical settings. Re-importing an export adds both to workouts
  stored before; the save button then reads "Add Polar’s settings to N workouts", and nothing else changes.
- **My Focus · Cardio Load** (after Latest Workout; in athletes' default cards, added once to saved lists): today so
  far; today's range, the step of your own 90-day average that readiness points to (train as planned → medium, cut
  volume → low, recovery → very low); Strain (7-day daily average) against Tolerance (28 days); Polar's word by the
  ratio method (Detraining or Recovering, Maintaining, Productive, Overreaching) with a plain meaning and no injury or
  illness claims.
- **Workout list and detail.** Each row ends "cardio load N"; the detail shows the value, where it came from ("Polar"
  or "from heart rate"), its step against the 90 days before it ("medium for you"), and Muscle Load when Polar sent it.

## Checked against Polar on real data (on Nova's computer; only agreement figures left it)

| Route | Sessions | Median gap to Polar's Cardio Load | 90% within | Correlation |
|---|---|---|---|---|
| Polar's 1-second samples, Polar's settings | 38 | 0.9% | 3.1% | 1.000 |
| The app's 5-second Health Connect curve, same settings | 38 | 0.8% | 3.2% | 1.000 |
| The other weighting curve | 38 | 22.3% | 25.7% | 1.000 |

Sensitivity (median change): resting heart rate ±5 bpm about 12%; maximum ±5 bpm 7–8%; an age formula instead of
the set maximum about 13%. Health Connect holds 27 Polar workouts in the last 28 days and 71 in the last 90, so
Strain, Tolerance and the 90-day steps fill on the first day.

## Tests and gates

- Typecheck clean.
- Unit: 587 passed, 10 skipped. New `cardio.test.ts` (11): TRIMP worked by hand for both curves, slot length, clamping
  and gaps; settings order; Polar's number kept, curves matched by id or start; Strain, Tolerance, the four words and
  Recovering; the five steps and today's range. Polar import reads Muscle Load and only three physical settings;
  a re-import patches stored workouts once.
- End-to-end, Chromium: 239 of 239. New `cardio.spec.ts`: 28 made-up Polar workouts give Strain 79, Tolerance 80,
  "Maintaining", today 70 and range 60–100 on My Focus, and the same loads on Train › Workouts; axe clean in light and
  dark. The Health Connect workout test types 175, 55 and curve A and sees 73 on the list, the detail and My Focus;
  the Polar-export test sees Polar's 88, Muscle Load 640 kJ and "from Polar Flow" settings.
- Staging end-to-end: 8 of 8.
- Budget: app shell 147.2 KB of 150 (was 145.3); all others within limits. Production build carries no seed.
- Lighthouse: performance 0.82 / 0.87 / 0.88 (median 0.87, benchmark index 2,108–2,614); accessibility, best
  practices and SEO 1.0.

## To turn it on

Re-import a Polar account export (Markers › Import), or type resting heart rate and the curve on Train › Workouts.
Without either, the card says what it needs.

## Not in this build

Phase 6's Primed / Steady / Recover briefing is not built yet; today's range keys off today's readiness colours until
it is (Primed will point to high). Polar Flow's newer status method (absolute load, 14-day history, WHO minimum) is not
published, so the words follow the ratio method of Polar's watches and can differ from Flow.

## Package

- `release/mi-pwa-v1.10.0-alpha.35-staging.zip` (plain), SHA-256 `875a41b62e86a314`.
- `release/mi-pwa-v1.10.0-alpha.35-staging-baseline.zip` (with the staging seed, made on the computer), SHA-256
  `c85265c15b35b266`.
- **Not committed.** Production waits for Nova's go.
