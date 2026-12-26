# Release v1.10.0-alpha.26 (staging only): every Health Score capacity can be compared by age

Date: 2026-12-16. Production stays on v1.8.0. Android app: 1.0.3 (unchanged). Builds on alpha.25.

## Why

Nova reported (16 Dec) that several of the Health Score's 8 capacities had lost their bars: Maximal strength, Power
output, Metabolic flexibility, Injury resistance and Neuromuscular function.

**Where the bars went.** Release alpha.20 replaced the BioAge dashboard's model. That model drew all 8 bars as
"% of maximum" against fixed ages 33 and 65, with "You" worked out from supplement points rather than measurements.
Since alpha.20, each capacity shows your own measurement beside a published value at 25 and at your age. A bar needs
both a measurement and a published reference by age.

The dashboard page held no measurement for the missing capacities; its one related field, "Strength sessions/wk", is
training volume. So no measured value was lost. Four capacities had measures with no published reference by age:
isometric pull, jump height, lactate-threshold heart rate and the joints check-in.

## What changed

Each capacity now starts with a measure that has published values by age. Its earlier measure stays as a fallback, so
a reading already entered still counts.

| Capacity | Measure with values by age | Source | Fallback, your own trend |
| --- | --- | --- | --- |
| Maximal strength | Grip strength (moved from Neuromuscular function) | Dodds 2014 (already in the app) | Isometric pull |
| Power output | 30-second chair stands, 45 cm chair, arms crossed | Suetta 2019, Copenhagen Sarcopenia Study, 1,305 adults aged 20–93 | Chair-rise power, jump height |
| Metabolic flexibility | HOMA-IR, from fasting insulin and the glucose of the same draw | Gayoso-Diz 2013, EPIRCE, 2,212 adults aged 20–92 without diabetes; one value for every adult age | Lactate-threshold heart rate |
| Injury resistance | Single-leg balance, eyes closed, best of 3, stopped at 45 s | Springer 2007, 549 adults aged 18–99 | Joints check-in |
| Neuromuscular function | Fastest walk over 10 m from a standing start | Suetta 2019 | none |

- Values are the midpoint of the two groups each paper reports, as for the app's other references.
- All four DOIs were checked against Crossref: none retracted, no correction notices.
- Suetta 2019 and Gayoso-Diz 2013 were read in full in PubMed Central. Springer 2007 came through a fetch tool's
  summary of its full text, so its reference carries the app's "being checked" note.
- Alcazar 2021, behind chair-rise power, gives values by percentile only for adults over 60. Its curve for ages
  20–60 is a figure without a table, so chair-rise power stays your own trend.
- **Train › RFD › Monthly field tests:** new "Fastest walk, 10 m" (type the seconds; the app stores the speed) and
  "Single-leg balance, eyes closed".
- **Train › RFD › 30-second chair rise:** it saves the number of stands (now compared by age), and also power in
  W/kg when the chair height and your height are known.
- **HOMA-IR:** worked out from fasting insulin and glucose in a lab panel or labs CSV with the same draw date. Without
  a same-day glucose, the card asks for one. Train › RFD shows the same HOMA-IR.
- **Train › Power goal › What to measure:** adds chair stands, with their age reference.
- **Science doc** (Reference values and links tab): the three new rows in Fitness and muscle, the HOMA-IR note in
  Labs, and the three sources.

## Tests

- `tests/unit/science.test.ts`:
  - every capacity's first measure has a published reference;
  - every earlier measure stays as a fallback;
  - the new references read as the papers give them (midpoints, spot-checked);
  - HOMA-IR is computed from insulin and the same-day glucose, and is left blank with a glucose from another day.
- `e2e/focus.spec.ts` (1 new, 1 changed): a 36-year-old enters grip, a 10 m walk, balance, chair stands and a labs
  CSV with insulin and glucose. All five capacities draw bars with the published values, the same on the Health
  Score, a capacity's page and Train › RFD.
- `e2e/science.spec.ts`: the chair-rise message, and the goal path's chair-stand reference.

## Gates

| Gate | Result |
| --- | --- |
| Typecheck | pass |
| Vitest | 478 pass, 10 skipped |
| Playwright, Chromium (Pixel 7), production build | 214 pass |
| Playwright, Chromium, staging build | 8 pass |
| Playwright, WebKit (iPhone 15) | not run: WebKit is not installed in this build environment |
| Production build | no seed code in its output |
| Bundle budget | shell JS 141.8 KB gz of 150 (was 141.1); science content 10.2 of 30 KB |
| Lighthouse CI, 3 runs | assertions passed: performance best 0.88 (0.73–0.88; blocking time varies on this machine), accessibility 1.0 |

## Build checks

- Plain staging zip: `release/mi-pwa-v1.10.0-alpha.26-staging.zip`, SHA-256 begins 39ffbb026d4b1ed4.
- With the baseline: `release/mi-pwa-v1.10.0-alpha.26-staging-baseline.zip`, SHA-256 begins 3c407cb8a5083236, made by
  `release/_tools/staging-seed.mjs` from the same two pages.

## Upload

`release/mi-pwa-v1.10.0-alpha.26-staging-baseline.zip` into `/staging/`, folder 1 then folder 2.

## On the phone

- [ ] Settings › App version 1.10.0-alpha.26 · staging.
- [ ] Today › Health Score: each "Not tested yet" line names the test that gives it bars.
- [ ] Train › RFD › Monthly field tests: log grip, the 10 m walk and eyes-closed balance; log a 30-second chair rise.
      Each capacity then shows Age 25 · You · Your age.
- [ ] Markers › Inputs › New lab panel: fasting insulin and glucose with the same draw date; Metabolic flexibility
      shows HOMA-IR.
- [ ] The values read the same on the Health Score, a capacity's page and Train › RFD.
