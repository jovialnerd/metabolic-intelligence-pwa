# Release v1.10.0-alpha.36 (staging only): Phase 6, build A (inputs)

Date: 2026-12-19. Production stays on v1.8.0. Android app: 1.0.3 (unchanged). Builds on alpha.35.

## What changed

The first of the four Phase 6 builds on the design page (boards 103–115): the inputs the morning briefing will read.
Nova's decisions (18 Dec): all four inputs (stress and illness taps, session effort, a weekly health check, a quick
test 2–3 times a week); weekly, repairable streaks and the three plain statuses come with the briefing (build B);
academy contacts skipped.

- **Morning check-in, about 45 seconds (board 105).** Stress joins energy, soreness and joints (1 calm to 5 high).
  Under each scale, **your usual**: the median of one value a day over the 28 days before, from 5 days on. The morning
  CSV template gains `stress_1to5` before `note`; Today's body card shows stress when it was logged.
- **Feeling unwell? (boards 105 and 113).** No or Yes, then what fits. Chest pain or pressure, breathless at rest,
  dizzy or fainted, a racing or uneven heartbeat, a head knock, and pain at rest or at night open **Talk to Someone**
  as soon as the check-in is saved: what you noted, who to talk to, a call button with the emergency number for the
  phone's region (911, 999, 000, 111, else 112), and "I've spoken to someone". A head knock adds "tell your parent or
  guardian and your coach" under 18. A fever: skip training and talk to your doctor or medical staff. A sore throat or
  cold: an easy day only. Today shows a card for each; Cardio Load's range for today reads "rest" (very low for an
  easy day). Nothing names a cause.
- **Quick test (board 105).** After the first week, the jump and balance tests run on Monday and Thursday, with
  "Do It Today" on other days. The **average** of all the tries is saved beside the best (`cmj_height_avg`,
  `single_leg_stance_ec_avg`), with the tries kept, so editing the morning shows them again. The best still feeds the
  screens that used it.
- **Weekly health check (board 107).** Four questions about the past 7 days, in plain words after OSTRC-H2
  (Clarsen 2020), scored as the paper scores them: 0, 8, 17 or 25 an answer; "no problems" ends at 0; "not at all"
  counts 100; substantial when training or performance was cut moderately or more. A card on Today from Monday until
  it is answered that week. The same place on 3 weekly checks in a row opens "have it checked".
- **Workout effort (board 106).** "How Hard Was It?" on each workout: 0–10 (Foster's CR-10 words) times the minutes is
  **Perceived Load**, changeable for 24 hours after the workout. Polar Flow's rating counts until then. Latest Workout
  shows "Rate it" while a rating is open. "This Week's Load" sets this week against last week and the 4 weeks before,
  from rated workouts only, with monotony as context and no forecast.
- **Start-up.** The check-in, talk and weekly screens load on first use; the app shell got smaller (146.4 KB, was
  147.2).

## Checked on real data (on Nova's computer; only format and agreement figures left it)

Polar's export: 7 of 38 training sessions since 1 Nov carry a rating. Its four labels (`RPE_NONE`, `RPE_EASY`,
`RPE_LIGHT`, `RPE_FAIRLY_BRISK`) gave perceived load per minute of exactly 1, 2, 3 and 4, so the app reads Polar's
number back as perceived load ÷ minutes and shows it until a rating is typed.

## Storage

- Check-in: `unwell` (yes, no or unanswered) and `symptoms` on the morning's check-in; the weekly check is a check-in
  of its own (source `weekly`) with its answers and total. Saving the same morning or week again compares these too.
- Marker rows: `stress` (category 25), `session_rpe` and `session_minutes` (dated with the workout's start),
  `cmj_height_avg`, `single_leg_stance_ec_avg`. None of them is listed on Markers.

## Licence note

The OSTRC-H2 paper is published with "No commercial re-use". The app does not copy its wording: the questions are
reworded and only the published scoring is used, so a total is close to, not the same as, an OSTRC-H2 score. The
screen says so.

## Tests and gates

- Typecheck clean.
- Unit: 605 passed, 10 skipped. New `phase6-inputs.test.ts` (18): symptom levels and wording (no cause words,
  under-18 line), emergency numbers, unwell saved, compared and read back; weekly scoring, substantial, Monday weeks,
  3 weeks in a row, stored apart from the morning; your usual (median, 5 days, 28 days, latest a day); Polar's rating
  read back, yours preferred, 24 hours, week loads and monotony; the test averages' units. The morning template test
  covers the stress column.
- End-to-end, Chromium: 242 of 242. New `phase6.spec.ts` (3): your usual from 5 imported mornings, stress on Today,
  fever advice, chest pain opening Talk to Someone with a tel: link, the card put away after "I've spoken to
  someone"; the weekly check scored 24 then 0; a workout rated 7 × 60 = 420, Polar's 3 × 60 = 180 on an older one,
  "Rate it" gone after rating. axe clean in light and dark on the check-in, the talk screen, the weekly check and
  the effort card.
- Staging end-to-end: 8 of 8.
- Budget: app shell 146.4 KB of 150; CSS 14.8 of 15; the new screens' styles 0.5 KB, loaded with them. The
  production build carries no seed.
- Lighthouse: performance 0.80 / 0.87 / 0.81 on the second run (largest contentful paint 3.2–3.9 s); accessibility,
  best practices and SEO 1.0; no assertion failures. A first run while the machine was still busy gave 0.80–0.82 and
  failed the 0.85 assertion.

## Not in this build

The Primed / Steady / Recover briefing, its streaks and actions (builds B and C); sharing a summary with medical
staff (build D). Today's range still follows the readiness colours until the statuses exist.

## Package

- `release/mi-pwa-v1.10.0-alpha.36-staging.zip` (plain), SHA-256 `f6ef58b49f416ace`.
- `release/mi-pwa-v1.10.0-alpha.36-staging-baseline.zip` (with the staging seed, made on the computer), SHA-256
  `6ced13f4d3ecb18f`.
- **Not committed.** Production waits for Nova's go.
