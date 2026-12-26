# Release v1.10.0-alpha.28 (staging only): Markers › Metabolism, the 32 marker categories

Date: 2026-12-17. Production stays on v1.8.0. Android app: 1.0.3 (unchanged). Builds on alpha.27.

## Why

Nova asked (16 Dec) to bring the old dashboard's 32 longevity marker categories into the app. Each category should
correlate what it reflects, its markers and the nutrition, supplements and superfoods that move it with the user's own
readings, and score them like the Core Metabolic Capacities: Age 25 vs You vs Your Age. It should also draw on every
nutrient and supplement in workbook v08. The design is the science doc's "Longevity marker categories" tab and its
"Nutrients and supplements (v08)" sub-tab, with mockup boards 61–67. Nova named the tab "Metabolism". This release is
the design's Phase 1: the tab and a page for every category, built from what the app already holds.

## What changed

### Markers › Metabolism (new tab, boards 61–65)

- **A fourth tab under Markers:** Markers, Systems, Bio-age, Metabolism.
- **The list:**
  - Counts of 10 categories scored by age, 4 with a healthy range, 5 that need data first and 13 to learn from.
  - The categories that come first for your setup goal are at the top. Sport: 22, 23, 25, 24, 27, 18. Biomarkers &
    ageing: 1, 28, 13, 7, 3, 5. Energy & fitness: 25, 8, 1, 23, 12. Coach, or no goal: all in pack order.
  - The rest follow, grouped by v08 panel.
  - Category 20 (tumour and growth factor markers) is hidden: it is watch-list only, with no routine test.
- **Each row's headline is a count, never a score.** Examples: "3 of 3 measured read younger than your age",
  "3 of 9 markers measured", "not measured yet; add ApoB at the next draw", "waits for a TSH reference by age".

### A page for each category

- **What It Reflects:** the v08 definition.
- **Age 25 · You · Your Age:** for each measured marker, the same three bars as the Health Score.
  - **Direction:** each reference now says whether higher or lower is better.
  - **Verdict:** your reading against your age's value.
  - **"Reads like about N":** where the published values move one way across ages, found by straight-line
    interpolation between band midpoints. Where they peak after 25 (grip, chair stands) the page says so instead.
  - **Last reading:** in the alpha.27 format.
  - **Not counted:** estimates (Polar's VO₂max) and undated readings show their bars, without a verdict or an age.
  - **No verdict:** markers with no single better direction (vitamin D, B12, creatinine…) and the healthy-range
    categories show their values by age.
- **What to Measure:** every v08 marker with its tier and whether you have measured it. Grip, chair stands, fastest
  walk and single-leg balance count for categories 22 and 24, as on the Health Score.
- **What Moves It:**
  - **Graded supplements:** v08's supplements graded for the category, best grade first, each with its dose, timing
    and rationale. Each also shows the nutrients its dose delivers (20% of the Daily Value or more, plus EPA, DHA,
    nitrate, protein, polyphenols and carotenoid actives) and whether it is in your stack.
  - **Approximate values:** composition carried over from v04, or entered without checking, is marked "approximate".
  - **Watch-list:** v08's ingredients with too little evidence fold under "Not enough evidence yet (N)", each with its
    reason.
  - **Foods:** they come in a later release.
- **Your Stack Against the Limits:** for the nutrients those supplements deliver, the Stack check's own numbers for
  your stack and usual diet. These are the same totals, upper limits and statuses as the Stack screen, with the
  workbook's note where a status is Near or Above (magnesium: "total here also counts Mg in whey and powders, so it is
  conservative").
- **Cell Systems Behind It:** the systems that Insights › Network maps to the category, each linking to its page in
  Library.

### One marker map for the whole app

- `src/markers/categories.ts` names the app's metrics for every v08 marker of every category, by id.
- The weekly review's marker coverage now uses the same map instead of matching names, so it counts as the
  Metabolism tab does.
- Its "next" line names only markers the app can record. When none is left, it says "The rest are not recorded in the
  app yet".
- A unit test fails if a new data pack changes a category's markers before the map follows.

### Fix: Show in My Focus on a card's page

- **The bug:** moving from one insight card's page to another kept the first card's "Show in My Focus" state until
  the second card's loaded. A quick tap in that moment acted on the wrong state.
- **The fix:** each card's page is now its own component.
- **How it showed:** the end-to-end test that pins five cards in a row caught it under load.

## Decisions followed

- **References:** one value for all adults (Nova's earlier rule). The design doc's first decision is settled by that
  rule.
- **Names and headline:** v08 category names, and a count as each headline.
- **Watch-list:** category 20 hidden.
- **Magnesium:** counted as the workbook and the Stack check count it today, with the workbook's note. The
  supplement-only flag waits for workbook v09.

**Not in this release (later phases):**
- education text (Simply and Science) per category;
- sourced healthy ranges;
- new references (hs-CRP, sleep, eGFR, TSH) and new metrics;
- the nutrient status tests the app cannot record yet;
- foods;
- the My Focus card and the Health Score links (boards 66–67).

## Tests

- **`tests/unit/categories.test.ts`** (new, 17 tests):
  - **The map:** every category's markers match the data pack; every metric id exists.
  - **The four groups:** 10, 4, 5 and 13 categories.
  - **"Reads like":**
    - VO₂max 34.0 reads like 40 (the doc's worked example);
    - fastest walk 2.62 reads like 47;
    - "25 or younger" beyond the youngest band;
    - grip and chair stands peak after 25.
  - **Headlines:** estimates and undated readings are not counted; the birth-date prompt; the next step.
  - **The list:** order by goal.
  - **What Moves It:**
    - supplements best first, with stack marks and approximate compositions;
    - magnesium 211.5 mg (50% DV) from the glycinate;
    - fish oil delivers EPA and DHA;
    - the stack's magnesium total and status match the workbook's own figures;
    - watch-list counts.
  - **Coverage:** uses the same map.
- **`e2e/metabolism.spec.ts`** (new, 3 tests):
  - **The list:** counts, the hidden category, headlines, an education-only page and its watch-list.
  - **Category 22:**
    - set up with a birth date and grip 40 kg, 25 chair stands and a 3.8 s walk;
    - bars, verdicts, "reads like about 46", the peaks, supplements in your stack, EPA + DHA against its limit;
    - the same bars on the Health Score;
    - an axe-core check with data.
  - **Category 12:**
    - set up with three lab values;
    - "3 of 9 markers measured", values by age with no verdict, the approximate composition;
    - magnesium 279 mg "Above", with the workbook's note;
    - the Stack screen shows the same 279 mg;
    - an axe-core check with data.
- **`e2e/a11y.spec.ts`:** the Metabolism list and three category pages, light and dark.
- **`e2e/alerts.spec.ts`:** its check now waits until the warnings card, the bell and the Settings count all agree.
  alpha.27's flaky result came from catching them part-way.

## Gates

| Gate | Result |
| --- | --- |
| Typecheck | pass |
| Vitest | 525 pass, 10 skipped |
| Playwright, Chromium (Pixel 7), production build | 226 pass |
| Playwright, Chromium, staging build | 8 pass |
| Playwright, WebKit (iPhone 15) | not run: WebKit is not installed in this build environment |
| Production build | no seed code in its output |
| Bundle budget | shell JS 142.7 KB gz of 150; CSS 14.7 of 15 KB; Metabolism CSS 1.2 of 5 KB (its own chunk); science content 10.2 of 30 KB |
| Lighthouse CI, 3 runs | assertions passed: performance 0.88–0.90, accessibility 1.0 |

The Metabolism screen and its styles load on first visit, like Systems, so the start-up bundle grew by 0.1 KB.

## Build checks

- Plain staging zip: `release/mi-pwa-v1.10.0-alpha.28-staging.zip`, SHA-256 begins b3872a86229d0993.
- With the baseline: `release/mi-pwa-v1.10.0-alpha.28-staging-baseline.zip`, SHA-256 begins 5791ad902e3d866e, made by
  `release/_tools/staging-seed.mjs` from the same two pages.

## Upload

`release/mi-pwa-v1.10.0-alpha.28-staging-baseline.zip` into `/staging/`, folder 1 then folder 2.

## On the phone

- [ ] Settings › App version 1.10.0-alpha.28 · staging.
- [ ] Markers shows four tabs: Markers, Systems, Bio-age, Metabolism.
- [ ] Metabolism: the four counts (10, 4, 5, 13), your goal's categories first, the rest by panel, 31 rows.
- [ ] Category 22: with grip, chair stands and the 10 m walk entered, three sets of bars. Their values match Today ›
      Health Score › Maximal Strength, Power Output and Neuromuscular Function.
- [ ] Category 12: vitamin D, B12 and ferritin as on Markers. Magnesium's total matches Stack.
- [ ] Category 9: no graded supplement; "Not enough evidence yet (7)" opens.
- [ ] Insights › weekly review › Marker coverage still opens and reads sensibly.
