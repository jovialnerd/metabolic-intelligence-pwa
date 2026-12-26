# Release v1.10.0-alpha.6 (staging only)

Date: 2026-12-12. Production stays on v1.8.0. Android app unchanged (1.0.2, GitHub run 4).

## Why

A Vascular age card on Markers › Bio-age, as agreed on 11 Dec: the feasibility review
(`vascular-age-feasibility.md`) and canvas boards 52–53. It reads the Withings scale's pulse wave
velocity against healthy people whose blood pressure is like yours. You chose the reference matched to
your own blood pressure rather than the optimal-BP one.

## What changed

- **Rule pack 2026.12-2, 19 cards.** New card **Vascular age** (Metabolic and heart, Low evidence),
  model in `src/markers/vascular.ts`.
  - **Estimate**: the scale's PWV, averaged over the 4 weeks to your latest weigh-in (at least 2
    readings). It is read off the RVAS 2010 reference curve (Eur Heart J, Table 6) for your blood
    pressure group. The coefficients were checked against the paper's table on 12 Dec, and a test
    pins them.
  - **Blood pressure group**: your home cuff average over 12 months, at least 3 readings, in the
    2007 ESH/ESC groups the paper used: optimal, normal, high normal, raised, high. The groups are
    judged on whole numbers, as shown. The last two are named without diagnosis words.
  - **Range**: ±1.39 m/s, the SD of the scale's difference from the clinic test (Campo 2017). It is
    shown as "could be 39–66" for 8.6 m/s in the normal group.
  - **States**: steady while the estimate is inside your usual range (mean ± 1 SD of your estimates
    over 12 months, before the latest 4 weeks). It turns younger (win) or older (to be improved)
    only when the estimate leaves that range. It is never a clinician card: the Arterial stiffness
    card keeps that rule.
  - **Waiting and grey**: it waits for 2 weigh-ins in 4 weeks and for 3 cuff readings, and it turns
    grey 3 months after the last weigh-in.
- **Markers › Bio-age**: a section "From your home devices · An estimate beside your biological
  age, not part of it", below the PhenoAge, KDM and DEXA methods. It never feeds them.
- **Vascular age detail** (`#/markers/bioage/vascular`, also `#/today/insight/vascular`):
  - the estimate on a range bar with your calendar age;
  - the last 12 months against your usual range;
  - how it is worked out, in 3 steps;
  - your blood pressure group, with what the same PWV reads in the groups either side;
  - Withings' own number, labelled as Withings' method;
  - what to do, why it matters, and Show in My focus.
- **The last 90 days, when they differ**: if your last 90 days of cuff readings put you in another
  group, the detail says so and what the estimate would read if that holds.
- **Arterial stiffness now reads the same 4-week window**, the 4 weeks to your latest weigh-in
  rather than the 4 weeks to today. Both cards show the same 4-week PWV. Its 3-month comparison
  moves with it.
- **My focus**: Vascular age can be picked, under Metabolic and heart.

## Real-data check

The app's own importer and engine were run once on your Withings export, on your computer, in a
scratch copy that was then removed. The card, the detail, the group table and Arterial stiffness
agreed. The numbers are in the chat hand-over, not in this file, which may be committed.

## Choices made in this build

- **12-month blood pressure average for the group, not 90 days.** A 90-day average of a few readings
  can sit right on a group line, and the estimate would flip by 3 to 4 years with a reading or two.
  The 12-month average is steadier. The detail shows the 90-day line when it disagrees.
- **Actions** come from the library: "Take a cuff reading the same morning as a weigh-in, once a
  week" while no cuff reading shares a weigh-in morning; "Weigh in barefoot at least 3 times every
  4 weeks" when the window has fewer than 3.
- **No EVA or SUPERNOVA labels.**

## Also fixed

- Four end-to-end checks still expected the import counts from before alpha.5 added bedtime and
  wake time: 2 more values per night (23 → 25 for the Polar export, 12 → 14 for a sync). The checks
  are updated; the app behaviour is unchanged.

## Gates

| Gate | Result |
| --- | --- |
| Typecheck | pass |
| Vitest | 330 pass, 10 skipped (15 new: Table 6 coefficients and their fit to Table 5, the inverse and its limits, group lines, the 4-week window, usual range, the 90-day note, waiting and grey, every card state, and the same PWV as Arterial stiffness) |
| Playwright, Chromium (Pixel 7), 3 workers | 165 pass (6 new: the card on Bio-age below the methods and its detail; the same estimate in My focus, Weekly review › Cards and the insight detail; axe on the card and detail with data, light and dark; the detail route empty, light and dark) |
| Bundle budget | shell JS 149.8 KB gz of 150; the card and detail load with the insight cards chunk |
| CSS budget | 14.2 KB gz of 15 |
| Lighthouse CI, 3 runs | assertions passed |

## Upload

1. `release/mi-pwa-v1.10.0-alpha.6-staging.zip` into `/staging/`: folder 1 first, then folder 2.
2. On the phone, tap **Update** under "A new version is ready" on the Settings tab. Settings › App
   version then shows 1.10.0-alpha.6 · staging.

## Phone checklist

- [ ] Markers › Bio-age: below the methods, "From your home devices" and the Vascular age card:
      the estimate, your age with the range, and your group and average. Compare with the chat
      hand-over.
- [ ] Tap it: the detail shows the range bar, 12 months, your group with the groups either side,
      Withings' own number, and the 90-day note when your last 90 days sit in another group.
- [ ] Back returns to Bio-age.
- [ ] Today › My focus › Edit › Add a card: Vascular age is under Metabolic and heart. Add it: My
      focus shows the same state and headline.
- [ ] Weekly review › Cards: Vascular age has the same headline.
- [ ] Arterial stiffness shows the same 4-week PWV as the Vascular age detail.
