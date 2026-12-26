# Release v1.10.0-alpha.25 (staging only): change your goals safely, and more sports

Date: 2026-12-16. Production stays on v1.8.0. Android app: 1.0.3 (unchanged). Builds on alpha.24.

## Why

Nova asked (16 Dec) for the profile to be reset as if re-onboarding when the goals change, without losing the
accumulated lifestyle data, and for seven more sports in onboarding's Step 2.

Running onboarding again already existed (Settings › Your setup › Change, and Change on Today's "Set up for" line),
and it never touched stored data. A check on a test phone with data found three gaps:

- Changing from athlete to energy and fitness turned the match days into training days.
- The same change cleared the sports.
- Switching back to athlete brought neither back, and there was no way back to the setup you had.

## What changed

**Changing your goals keeps your lifestyle settings**
- A goal change only changes what its questions ask. Match days stay match days under every goal, and a week shown
  under a goal that asks only about training days keeps them switchable. Sports are kept when the new goal doesn't
  ask about them, so switching back to athlete finds them picked.
- **What changes when you finish**, at the end of Step 2 on a second run: My focus, your week, your sports, and your
  data with its counts ("Stays as it is: … values, … workouts, … check-ins, … supplement doses").
- **My focus you arranged by hand is kept** by default ("Keep my cards"; "Start from these picks" rebuilds it). A My
  focus still as the last setup made it starts again from the new picks, as before.
- **Settings › Your setup › Go back to the previous setup.** Onboarding puts the setup you leave aside: My focus, week,
  wake and sleep times, sports, Show the science. Go back swaps the two (two taps), so a second Go back returns. Data
  and profile facts (birth date, sex) are never part of a setup.

**Step 2, Your sports: seven more**
- Added: Table tennis, Running, Cycling, Hiking, Walking, HIIT, Gym. They're grouped as court and field sports, then
  endurance, then training, with Other last; still up to three.
- Hiking, walking, HIIT and gym are training, with no match days. A match day takes the first of your sports with
  matches or races, and the per-day sport picker offers only those.
- Running and cycling are raced. Their match day keeps the general plan, labelled "General plan · Running race",
  since its timing was written for volleyball matches.

## Tests

- `tests/unit/resetup.test.ts` (5): the seven sports; which sport a match day takes; Go back swaps back and forth and
  touches only what a setup holds; a phone that kept its pre-onboarding setup goes back to it.
- `e2e/onboarding.spec.ts` (2 new):
  - **Changing goals on a phone with data:** athlete with gym and beach volleyball, labs imported; changed to energy
    and fitness. Every data table has the same row counts, and Markers and Bio-age show the same text. Match days and
    sports stay, and the match day still takes beach volleyball.
  - **Go back and hand-arranged cards:** Go back returns athlete's My focus; a hand-arranged My focus is kept on the
    next run; the accessibility check passes.
  - **Race day:** running is labelled as a race, and HIIT is never offered for a match day.
- The changed note in the existing rerun test.

## Gates

| Gate | Result |
| --- | --- |
| Typecheck | pass |
| Vitest | 475 pass, 10 skipped |
| Playwright, Chromium (Pixel 7), production build | 213 pass; the new rerun test also 5 of 5 repeated under load |
| Playwright, Chromium, staging build | 8 pass |
| Playwright, WebKit (iPhone 15) | not run: WebKit is not installed in this build environment |
| Production build | no seed code in its output |
| Bundle budget | shell JS 141.1 KB gz of 150 (was 140.8) |
| Lighthouse CI, 3 runs | assertions passed: performance best 0.91 (0.80–0.91; blocking time varies on this machine), accessibility 1.0 |

## Build checks

- Plain staging zip: `release/mi-pwa-v1.10.0-alpha.25-staging.zip`, SHA-256 begins f1d10a8656098987.
- With the baseline: `release/mi-pwa-v1.10.0-alpha.25-staging-baseline.zip`, SHA-256 begins 0f1d5ad2a6c0cb7a, made by
  `release/_tools/staging-seed.mjs` from the same two pages.

## Upload

`release/mi-pwa-v1.10.0-alpha.25-staging-baseline.zip` into `/staging/`, folder 1 then folder 2.

## On the phone

- [ ] Settings › App version 1.10.0-alpha.25 · staging.
- [ ] Settings › Your setup › Change. Your phone kept its setup from before onboarding, so this run is its first. At
      the end of Step 2, "What changes when you finish" lists your data counts; keep your My focus cards or start
      from the picks.
- [ ] Step 2 shows the seven added sports.
- [ ] After finishing, Settings › Your setup offers "Go back to the previous setup"; Go back, then Tap again, returns
      your earlier setup.
- [ ] Markers, Bio-age and Train show the same values before and after.
