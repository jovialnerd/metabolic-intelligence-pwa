# Release v1.10.0-alpha.29 (staging only): data pack v09, foods, explanations, healthy ranges and new lab tests

Date: 2026-12-17. Production stays on v1.8.0. Android app: 1.0.3 (unchanged). Builds on alpha.28.

## Why

Nova asked (17 Dec) for one release with:
- the magnesium supplement-only rule, once workbook v09 was in;
- foods, researched row by row from `MetabolicMarkers_and_Nutrients_v10.xlsx`;
- the category explanations (Simply and Science);
- sourced healthy ranges;
- new references and lab tests;
- the My Focus card and the Health Score links from boards 66–67.

Nova's choices:
- **Magnesium:** "Supplement forms only".
- **Ranges:** "Lab's range for those", for markers whose ranges differ between adults.
- **Releases:** "One release".

## What changed

### Data pack v09

- **Built from** `MetabolicMarkers_and_SuperFoodsSupplements_v09.xlsx` (SHA-256 `7e661fe2f9e68b5b…`).
  - `npm run datapack`: 0 errors, 0 warnings.
  - Stack totals match Excel exactly. Counts are unchanged from v08. See `reports/datapack-v09.md`.
- **The one change:** magnesium glycinate (I07) goes from 1.5 g to 0.5 g, which is 70.5 mg of elemental magnesium,
  17% of the Daily Value.
- **Pack files:**
  - `public/data/pack.json` now names `datapack-v09.json` (SHA-256 `6fa9aa8a7c92b6fd…`).
  - `datapack-v08.json` stays on the server for rollback.
- **Precaching:** a phone precaches only the pack that `pack.json` names. Before this, the build precached every
  pack file in `public/data`, so v08 would have been downloaded too.
- **Budget:** `npm run budget` now measures that pack alone (100.9 KB gz of 150).

### The magnesium supplement-only rule

- **The limit:** magnesium's upper limit (250 mg, EFSA) covers supplements only. The Stack check now compares it with
  the supplement forms in the stack alone: capsules, tablets and whey.
- **Left out of the comparison:** the food powders that the workbook marks NSF "Exempt (food)". These are beetroot,
  fenugreek, spirulina, chlorella, cinnamon and pomegranate.
- **Still counted in the daily total:** the food powders. That total still matches Excel.
- **The full stack:** supplement-form magnesium is 90.8 mg, "Within UL". That is glycinate 70.5 mg, whey 20 mg and
  ashwagandha 0.3 mg. The daily total with the powders is 138 mg.
- **One function for every screen:** Stack, Change a dose, Metabolism, Insights, My Focus, the weekly review and the
  bell all read `limitFlags()`.
  - **Stack** labels such a limit "supplement forms".
  - **Change a dose** says "from supplement forms" or "from your stack and usual diet", whichever applies.
- **No limit flag at the pack's own doses.** The default stack now has none, so the end-to-end tests raise a flag on
  purpose. They use a stack.csv dose of 2 g, or a dated change to 1.75 g (267 mg).

### Foods, from workbook v10, row by row

- **Size:** all 217 rows, 103 foods, in the data pack's 32 categories. The full research is in
  `reports/foods-v10.md`.
- **New tooling:**
  - `npm run foods -- --workbook <path>` reads the workbook's saved values. It never writes to the workbook.
  - It checks every row and applies `tools/foods-map.json`, which says how each row's reason is checked.
  - It writes `src/content/foods-v1.json`, which loads with the first category page (17.9 KB gz).
  - `src/markers/foods.ts` grades the rows. The app and the report run the same code.
- **The data:** USDA FoodData Central (SR Legacy) values, scaled to the workbook's serving. Spot checks match per
  100 g:
  - pumpkin seeds: magnesium 592 mg, zinc 7.81 mg;
  - Brazil nuts: selenium 1,917 µg;
  - beef liver: vitamin A 4,968 µg RAE, copper 9.755 mg.
- **The bioactive columns:** phytochemicals, polyphenols, probiotic bacteria and the rest have no stated source and
  mixed units. The app does not use them.
- **How each row is graded:**
  - **A nutrient with an FDA Daily Value:** 20% or more in the serving is "High source", 10–19% "Source" (FDA 21 CFR
    101.54), less "Small amount".
  - **EPA + DHA, DHA or ALA:** whether the serving meets the daily amount of the EU health claim its reason points to
    (Regulation 432/2012). That is 250 mg EPA + DHA for heart function, 2 g for triglycerides, 250 mg DHA for brain
    and vision, and 2 g ALA for cholesterol.
  - **Sodium:** "Low sodium" at 140 mg or less (21 CFR 101.61).
  - **Human trials or an EU claim on the food itself:**
    - fermented foods (Wastyk 2021, 17 weeks, 18 adults per arm);
    - walnuts and blood lipids (Guasch-Ferré 2018, 26 trials, 1,059 people);
    - beetroot nitrate and blood pressure (Siervo 2013, 16 trials, 254 adults);
    - oat beta-glucan and olive oil polyphenols (EU claims);
    - cocoa flavanols (EFSA 2012, 200 mg a day).
  - **Not graded, shown folded under "Listed for other reasons":**
    - reasons from laboratory studies (Nrf2, SIRT1, VEGF, "senolytic"…);
    - reasons naming a nutrient v10 does not give (folate, nitrate, beta-glucan, CoQ10, creatine, K2…);
    - reasons with no source ("drainage", "pH buffering").
- **Graded like the supplements:** where the data pack grades the concentrated form for the same category, its grade
  is shown beside the food. Examples are fish oil beside salmon and beetroot powder beside beetroot. Where the pack
  says "insufficient evidence" (fisetin, quercetin, Brazil nuts…), that is shown instead.
- **Flags:** a serving at or above an upper limit for total intake is flagged.
  - Brazil nuts, 15 g: selenium 288 µg, over 255.
  - Beef liver, 100 g: retinol 4,948 µg, over 3,000; copper 9.8 mg, over 5.
  - Beef liver, 45 g: copper near its limit.
- **Totals:** 6 rows with human trials, 3 with an EU claim, 63 high sources, 20 meeting the claim amount, 17 sources,
  4 low sodium, 14 small amounts, 19 not graded, 9 not in the data, 61 lab studies and 2 with no source. Twenty rows
  carry a data-pack grade for their category.

### What It Reflects: Simply and Science

- **New content:** `src/content/categories-v1.json` holds a plain sentence and a short science paragraph for each of
  the 32 categories.
- **The toggle:** What It Reflects opens on Simply, and a toggle switches to Science (board 62).
- **The wording:** one wording for all adults; it describes, and promises no outcome. Unit tests check both.

### Healthy ranges

- **Under each reading** a range line now shows, with a dot for within or outside it.
- **One value for all adults, sourced:**
  - 25(OH)D 50–125 nmol/L. IOM 2011 (Ross 2011, read in full): 50 meets the needs of at least 97.5% of people, and
    above 125 raises concern about adverse effects.
  - Omega-3 Index 8% or more (Harris 2004).
  - eGFR 60 or more, with 90 or more the top category (KDIGO 2024).
  - hs-CRP under 1 mg/L, the lowest of the CDC/AHA 2003 groups (under 1, 1–3, over 3).
- **The lab's printed range** (Nova's choice), shown when the reading carries it:
  - ferritin, uric acid, creatinine and ALT, whose ranges differ between adults;
  - B12 and folate, where BSH 2014 says no single cut-off fits every method;
  - AST, ALP, albumin, cystatin C, the electrolytes, PT/INR, IGF-1, transferrin saturation, zinc and homocysteine.

### New reference by age: TSH

- **Source:** Surks 2007, Table 3B (US reference population, no thyroid disease or antibodies).
- **Values:** the median by decade, 1.26 mU/L at 20–29 to 1.90 at 80+, with the 97.5th centile beside it.
- **No verdict:** TSH drifts up with age and has no better direction.

### New lab tests (Inputs and labs.csv)

- **The tests:**
  - folate;
  - homocysteine;
  - plasma zinc;
  - transferrin saturation;
  - sodium and potassium;
  - PT/INR;
  - IGF-1;
  - DunedinPACE and GrimAge2.
- **Unit conversions** use the molar masses named in the code, following Young 1987. Each has a unit test in both
  directions:
  - folate: folic acid, 441.40 g/mol;
  - homocysteine: 135.18 g/mol;
  - zinc: 65.38 g/mol;
  - IGF-1: 7,649 g/mol.
- **Each sits under its marker** in the Metabolism categories (2, 7, 12, 16, 18, 19, 21).
- **Categories 2, 3, 16 and 18 move to "Healthy range."** The list now reads 10 scored, 8 range, 3 needing data and
  11 to learn.

### My Focus › Metabolism (board 66)

- **The card:** the three categories that come first for your goal, each with its headline, and the next marker to
  add.
- **Where it goes:** into lists saved before this version once, first after the insight feed. A list chosen from now
  on (Edit, onboarding) is left as chosen.

### Health Score › Categories Behind It (board 67)

- **On each capacity's page:** the category that measures it, then the categories its cell systems map to. Each shows
  its headline and links to its page.

### Version labels

- **Screens no longer print "v08":** the Stack audit, Library, Insights, Inputs, Systems, the day plan and the timing
  rules now say "the data pack", or show the loaded pack's version.

## Not in this release

- **References by age for hs-CRP (Woloshin 2005), sleep (Ohayon 2004) and eGFR (Wetzels 2007):**
  - **Woloshin 2005 and Wetzels 2007:** no full text was reachable.
  - **Ohayon 2004:** it gives only "about 10 minutes less per decade", with no values by age.
  - **Instead:** hs-CRP and eGFR get the sourced ranges above. Category 8 still waits for a sleep reference.
- **Workbook fixes:** these are for Nova to make in Excel. See the notes below.

## Notes for the workbooks

- **v09:**
  - The dose-basis text still says "1.5 g ≈ 212 mg"; the v04 dose cell reads " 423 mg".
  - The README still says v08, and there is no Change Log entry.
  - The evidence ledger's magnesium trials used 250 mg (sleep) and 400 mg or more (blood pressure). The new 70.5 mg is
    below both.
- **v10:**
  - Column I is headed "Daily Value" but holds the serving in grams.
  - "Monosaturated" and "Polysaturated" mean mono- and polyunsaturated.
  - There is no folate column, though 8 rows give folate as their reason. Nitrate, beta-glucan, CoQ10 and the named
    polyphenols are missing too.
  - Natto has a 12 g serving, with K1 only.
  - Ten foods appear under two spellings.

## Tests and gates

- **Unit:** `tests/unit/foods.test.ts` (new, 10), `tests/unit/ranges-labs.test.ts` (new, 13) and
  `tests/unit/supplement-limit.test.ts` (new, 5). Updated: `categories`, `focus`, `science`, `import-stack`,
  `legacy` and `dayplan`.
  - Vitest: 555 passed, 10 skipped.
- **End-to-end:** `e2e/metabolism.spec.ts` gained the foods, Simply/Science, ranges and lab ranges, v09 magnesium
  (90.8 mg on Metabolism and Stack alike), and a fourth test for the My Focus card and Categories Behind It, with axe.
  `stack`, `import` and `alerts` raise the flag with a higher dose.
  - Chromium: 227 of 227 passed.
  - Staging: 8 of 8 passed.
- **Typecheck:** clean.
- **Production build:** carries no seed.
- **Budget:**
  - shell JS 143.6 KB gz of 150;
  - CSS 14.7 KB of 15;
  - Metabolism CSS 1.3 KB of 5;
  - foods 17.9 KB of 30;
  - pack 100.9 KB of 150.
- **Lighthouse:** performance 0.83–0.87 (gate 0.85, optimistic), accessibility 1.0.

## Package

- `release/mi-pwa-v1.10.0-alpha.29-staging.zip` (plain), SHA-256 `6e3b40fa88219102`.
- `release/mi-pwa-v1.10.0-alpha.29-staging-baseline.zip` (with the staging seed, made on the computer), SHA-256
  `3252be6d073019c7`.
- **Not committed.** Production waits for Nova's go.
