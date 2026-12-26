# Release v1.10.0-alpha.20 (staging only): the Health Score compares with age 25 and your own age

Date: 2026-12-15. Production stays on v1.8.0. Android app: 1.0.3. Builds on alpha.19 (the science foundation).

## Why

On staging (15 Dec, profile age 36.6) Today › Health Score still showed the old BioAge dashboard's model:
"Peak at 33 · You · Typical at 65", each capacity as "% of maximum", and "You" worked out from the
dashboard's system scores with supplement points. The science foundation's rules: references at **25** and at
the **user's own age**, "You" from **measured markers only**, no supplement-point scores, no fixed older age.

## What changed

- **Today › Health Score** no longer reads the dashboard's Performance Impact model. Each of the 8 capacities
  shows your latest reading beside the published value at 25 and at your own age band, in its own unit:
  - Aerobic capacity: VO₂max, Kaminsky 2015 (for a 36-year-old: 42.8 at 25, 36.3 at 30–39).
  - Recovery capacity: HRV lying down (or overnight, as context), Voss 2015.
  - Muscle protein synthesis: ALMI from DXA lean mass and height, Imboden 2017b.
  - Neuromuscular function: grip, Dodds 2014 (every 5 years: a 36-year-old reads the value at 35).
  - Maximal strength, power, metabolic flexibility and injury resistance: your own reading only; no published
    value by age yet (power has the chair rise and jump from alpha.19).
- The headline is now "N of 8 measured" with the note "Your measurements only". The As entered / No supplements
  switch, the 0–100 system scores and the dashboard's "% of maximum" are gone.
- **A capacity's page** shows the three values as bars in the unit (age 25, you, your age with its band), the
  source with its link and population, your measurement, and the systems behind it, each linking to its
  Library page with its measured signal. Power links to the power goal path.
- **My focus › Health Score card:** "N of 8 capacities measured" and the first capacity that can be compared,
  e.g. "Neuromuscular function: you 44 · age 25 39 · your age 41 kg".
- **It works without the dashboard:** a new install sees the capacities too (all "Not tested yet").
- **Train › RFD** uses the same 8 capacities and readings as the Health Score (one list, `src/health/capacities.ts`).
- CSS: the old score-scale, legend and switch styles were removed (CSS 14.6 of 15 KB gz).

## Still the dashboard's, labelled

- Library › Biology › Timeline: the band texts are the dashboard's account; its last band still says
  "relative to 33" twice. Rewritten when the timeline is sourced.
- `src/health/model.ts` (the dashboard model) stays in the code with its unit tests but no screen shows it.

## Gates

| Gate | Result |
| --- | --- |
| Typecheck | pass |
| Vitest | 411 pass, 10 skipped (new: the 8 capacities use stored metrics and real system pages; 4 compare with published values by age) |
| Playwright, Chromium (Pixel 7), production build | 199 pass (the Health Score test rewritten: Train, the tab, a capacity’s page and My focus agree for a 36-year-old; the accessibility check found the your-age bar text too faint in light mode, fixed with the darker amber) |
| Playwright, Chromium, staging build | 4 pass |
| Playwright, WebKit (iPhone 15) | not run: WebKit is not installed in this build environment; check on the iPhone |
| Bundle budget | shell JS 135.2 KB gz of 150; CSS 14.6 of 15; reference content 12.4 of 30; science content 9.5 of 30 |
| Lighthouse CI, 3 runs | assertions passed |

The Health Score test now checks, for a 36-year-old with a 44 kg grip: Train › RFD, the Health Score tab, the
capacity's page and the My focus card all show 39 at 25, 44 for you and 41 for your age, and no screen shows
33 or 65.

## Build checks

- Zip: `release/mi-pwa-v1.10.0-alpha.20-staging.zip`, SHA-256 begins 157841e2092dd7d1.

## Upload

`release/mi-pwa-v1.10.0-alpha.20-staging.zip` into `/staging/`, folder 1 then folder 2.

## On the phone

- [ ] Settings › App version: 1.10.0-alpha.20 · staging (close every window of the app first).
- [ ] Today › Health Score: "N of 8 measured"; Aerobic capacity shows Age 25 42.8, You, Your age 36.3; no 33 or 65.
- [ ] Tap Aerobic capacity: "Age 25 · You · Age 30–39", Kaminsky 2015, the systems link to Library.
- [ ] My focus › Health Score card agrees with the tab.
