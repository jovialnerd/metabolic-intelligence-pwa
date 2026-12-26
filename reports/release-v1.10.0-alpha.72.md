# Release v1.10.0-alpha.72 (staging only): workbook v05 as data, no screens

Built on 25 December 2026 from alpha.71. Production stays on v1.8.0.

## Why

Nova, 24 December: the nutrition source is upgraded to `MetabolicMarkers_Nutrients_SuperFoods_Supplements_v05.xlsx`,
with the Glycation Pathway, AGE Methods, AGE Tests & Context, Food Preparation, Sourcing & Contaminants and Organic vs
Conventional sheets, referenced in the others. Nova's answers to the four-step plan: "1. Step 1 first, data with no
screens 2. Yes [drugs stay out of the app entirely] 3. Yes, for the next builds and if it's not to the standards we'll
take it out later. [the skin AGE reading] 4. Step 3 it's in, the cooking-method should be in."

This is step 1. No screen was added or changed; what a person sees changes only where the data did.

## What changed

- **Data pack v11** (`public/data/datapack-v11.json`, SHA-256 `6e20026827134fcc…`; report `reports/datapack-v11.md`,
  0 errors, 0 warnings). Workbook v05's SHA-256 starts `168eefbadaae87a0`.
  - Three new optional Ingredient Master columns carried per item: `ageLinks` (AGE pathway: method, verdict and
    stage), `earlyCount` (independent studies 2020–2026) and `earlySignal` (never changes the verdict).
  - Seven items lost qualifying sources: I09 7 → 6, I18 18 → 17, I20 10 → 9, I23 8 → 7, I46 11 → 10, I51 3 → 1,
    I70 4 → 3. In all, 1209 → 1204 ledger rows, 1053 → 1045 qualifying.
  - I51 (spermidine) and I70 (psyllium): role and evidence summary text changed; I174: monitor and summary text.
    Category 28's markers, one graded row (28, I174) and three watch-list reasons changed.
  - Composition, limits, Excel's stack checks, pairings and nutrients are identical to v10. **No verdict, grade or
    dose changed**, so no stack total changed.
  - The data pack is shared, so production builds carry v11 too; production itself is not released.
- **Lifestyle pack v05** (`staging-data/lifestyle-v05.json`, 264.7 KB, SHA-256 `647bfad18884f207…`; report
  `reports/lifestyle-v05.md`, 0 errors, 15 warnings: the 11 sex-specific targets the screens already remove, and 4
  causal words). `lifestyle-v03.json` stays in `staging-data/`.
  - Engine ported to v05's formulas (`PORTED_FROM = 'v05'`; new engine, cut-offs, input and priorities fingerprints):
    R5 reads PHQ-2 and GAD-2 as well as PHQ-9 and GAD-7; the data count is capped by the pack's maximum for the band;
    a `glycation` result (category 28: status, steps, food switches) is worked out and shown nowhere yet.
  - **The monthly check-in now counts** (`CHECKIN_INPUTS` in `src/lifestyle/inputs.ts`): PHQ-2 and GAD-2 as answered;
    loneliness is stored 0 (never) to 4 (often or always) and goes in as the ONS answer, 5 − answer (1 often or always
    … 5 never); the latest answer within 45 days. A v03 pack has no such inputs and maps none.
  - Checked against LibreOffice's recalculation of the workbook for seven made-up people (A–G; F and G new, with
    check-in answers): 13 of 13 engine tests. For A–E, top lists, ranks and raw scores are the same as v03's.
  - The wording filters (`appText`, `targetText`, the alcohol filter) moved, unchanged, to `src/content/wording.ts`,
    so the converters can use them; `src/lifestyle/view.ts` re-exports them.
- **Glycation pack v05, new** (`staging-data/glycation-v05.json`, 502.4 KB, 119.8 KB gz, SHA-256
  `16fd25b01debc725…`; converter `tools/build-glycation.mjs`, `npm run glycation -- --workbook <path>`; schema
  `schema/glycation.schema.json`; types `src/glycation/types.ts`; loader `src/glycation/load.ts`; report
  `reports/glycation-v05.md`, 0 errors, 12 warnings).
  - Holds: the map (the short answer, drivers and five stages, coverage, 5 steps with proof and 11 mixed ones), 170
    AGE methods, AGE Tests & Context sections 1–5 (19 tests), the skin reading's average line (0.01895 a year from
    1.016) and its 10 age rows with the reading guide, 183 food preparations, 175 sourcing rows, organic vs
    conventional (6 summary lines, 36 rows), 18 early signals.
  - Every food, sourcing row and early signal resolves to an Ingredient Master ID (the build stops otherwise); every
    step of the map points at a method that is carried; the early signals agree with Ingredient Master's column.
  - **Left out on purpose:** the 20 drug methods ("Drug (background)") and Glycation Pathway section 7 (Nova's
    decision 2); AGE Tests & Context section 6, ideas with no human AGE data; the AGE Evidence and Early Signal
    Evidence rows (each method and signal keeps its PubMed IDs); the map's "your numbers" column, which holds the
    workbook's example person.
  - Staging builds only: `glycationPack` in `vite.config.ts` emits it to `data/` (a SHA-256 that differs from the
    pointer stops the build), `__GLYCATION__` carries its pointer (null in production), the service worker
    precaches it. `scripts/budget.mjs` gives it 150 KB gz in staging and fails a production build that carries it.
- **Version** 1.10.0-alpha.72.

## Checked against the design boards

No board covers this build: it adds no screen. The glycation map page (step 2) gets boards first, as decided.

## Tests and gates

- **Typecheck:** clean.
- **Unit:** 916 passed, 10 skipped (90 files). New: `tests/unit/glycation-pack.test.ts` (source and counts, no drug
  anywhere, every step's method carried, every ID resolves, the example person left out, the skin table, the early
  signals the same as Ingredient Master, the loader: none in production, a good file loads, a damaged one is refused,
  the fetch path); in `lifestyle-inputs.test.ts`, the check-in mapping (PHQ-2 and GAD-2 as answered, loneliness 4 → 1
  and 0 → 5, 46 days too old, the latest answer wins, v03 maps none). The lifestyle tests run on v05 with the seven
  LibreOffice examples.
- **Full run (Chromium, four sizes):** 411 passed, 2 skipped, 7 failed, all from the data: the pack's name (v10 → v11)
  on the search answer card (four sizes), on Map's category evidence line and on the Stack's changed-items card, and
  the Library's total (1209 sources screened, 1053 qualify → 1204, 1045). Those four tests were updated to v11 and
  passed 33 of 33 at four sizes. No app code changed after the full run.
- **Same on every screen (new `e2e/pack-v11.spec.ts`):** psyllium 3 of 6, spermidine 1 of 1 and ALA 9 of 11 qualifying
  sources, the same on the search answer card and on the item's Library page; You shows "v11 · 175 ingredients ·
  1045 qualifying sources". A script also checked that every item's qualifying sources equal its counted ledger rows
  in v11 (as in v10): no difference on any of the 175.
- **Staging end-to-end:** 21 of 21 (20 as before, Playbook included, plus `e2e/glycation.staging.spec.ts`: the
  staging build serves the glycation file with the pointer's SHA-256, 170 methods, no drug row).
- **Budget:** all lines pass. App shell 142.6 of 150 KB (staging 142.8), CSS 14.8 of 15 KB, data pack 416.4 of
  450 KB (v10: 408.5), lifestyle pack 63.7 of 80 KB, glycation pack 119.8 of 150 KB (staging only; none in
  production).
- **Lighthouse:** accessibility 1.0; performance 0.62–0.66, total blocking time 0.64–0.78 s, still below the 0.85
  assertion as since alpha.39.
- **Release zip:** `release/mi-pwa-v1.10.0-alpha.72-staging.zip`, SHA-256 `17f05f266174bf52…`; baseline
  `62dbb110dc8f82f2` (`release\mi-pwa-v1.10.0-alpha.72-staging-baseline.zip`, the one to upload).

## Not built, not tested

- **Not built:**
  - every screen for the AGE layer: the glycation map page in Home › Health and the 28b line (step 2), cooking and
    sourcing in Nutrition, Library and Stack (step 3), the skin AGE reading and the Early Signals label on supplement
    pages (step 4);
  - the cooking-method choice that changes stack totals: it needs composition rows per preparation and a stack-total
    parity check against Excel (step 3);
  - the 28b line and the skin reading (`saf`) as Playbook inputs: not mapped (`NOT_MAPPED` says why);
  - the lifestyle `glycation` result is worked out and shown nowhere;
  - everything alpha.71 lists as not built.
- **Not tested:**
  - the glycation pack's texts on a screen: none shows them yet. 20 of them mention alcohol; the screens must take
    those parts out with `appText` as for every workbook text, and that is not yet tested for this pack;
  - wording warnings left in the glycation pack: 10 causal words (most in safety notes, such as "high-dose zinc over
    a long time causes copper deficiency") and one product label claim ("count guaranteed to the expiry date") read as
    buying advice. They stay as the workbook wrote them; each needs a look when its screen is built;
  - the check-in's effect on the Playbook ranking was tested in unit tests (example F ranks differently from C) and
    against LibreOffice, not on a screen with a person's answers;
  - a real phone and iPad, WebKit; text at 200%.
- **Audit findings still open:** 7 to 12.
