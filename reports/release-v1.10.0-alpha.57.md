# Release v1.10.0-alpha.57 (staging only): markers for seven more categories, and "No age reference yet"

Date: 2026-12-22. Production stays on v1.8.0. Android app: 1.0.3 (unchanged). Builds on alpha.56.

## Why

The demo kit of 22 December lit 23 of Map's 32 categories: nine had no marker the app could store. Two of them, 6
(Lymphatic Markers) and 35 (Angiogenesis & Capillary Density), have no test a person can get. Two measured categories,
19 and 21, still said "needs a test". Nova: "Yes, add the 7 testable markers and fix the "needs a test" wording in the
next build."

## What changed

| Screen | Now |
|---|---|
| Map › Categories | 30 of 32 can be measured: 4, 9, 10, 17, 30, 31 and 33 have a marker each; "No age reference yet" in place of "Needs data first" |
| A category's page (4, 9, 10, 17, 30, 31, 33) | The new markers with your readings, their source and, for SpO₂, eye pressure and the lab tests, a range |
| A "needs" category's page and row (8, 19, 21) | Measured, it says what is missing (a reference by age), not that it needs the test it has; the pill reads "No age reference yet" |
| Add › New lab panel | Four more sections: Electrolytes, Gut, Eyes, Ageing tests |
| Train › RFD & tests | SpO₂ at rest and visual acuity (logMAR); acuity's change in logMAR; no "−0%" |
| Values to Watch, the bell, Inbox | SpO₂ under 94% at rest (BTS 2017) and eye pressure over 21 mmHg (Wang 2018) raised when no range was printed; the new lab tests against the lab's printed range |
| Import (labs.csv) | Takes the nine markers by id or alias; the template lists the seven lab ones |

- **The markers** (`src/metrics/labs.ts`):

  | Category | Marker | Tier | Unit, and other names taken as they are |
  |---|---|---|---|
  | 4 Gut Microbiome | Faecal calprotectin | R | µg/g; mg/kg |
  | 9 Cell Homeostasis | NAD+, whole blood | S | µmol/L; µM |
  | 10 Cytokines & Myokines | IL-6, also under 3 and 31 | S | pg/mL; ng/L |
  | 17 Respiratory & Acid-Base | SpO₂ at rest | F | % |
  | 17 Respiratory & Acid-Base | Bicarbonate, venous | R | mmol/L; mEq/L |
  | 30 Antioxidant Defence | GSH:GSSG ratio, whole blood | S | ratio |
  | 31 Cellular Senescence & SASP | GDF-15 | S | pg/mL; ng/L |
  | 33 Ocular & Visual Function | Visual acuity | F | logMAR |
  | 33 Ocular & Visual Function | Eye pressure (IOP) | R | mmHg |

  The other names are the same quantity (1 pg/mL = 1 ng/L, 1 µg/g = 1 mg/kg, 1 µM = 1 µmol/L, and bicarbonate is
  monovalent), so no conversion factor is involved. Acuity is logMAR only; no Snellen fraction is converted.
- **Their place** (`MARKER_METRICS`): each under the marker the data pack names. IL-6 sits under 3's "IL-6, TNF-α",
  10's "IL-6, TNF-α, IL-1β, IL-10" and 31's SASP proteins, beside GDF-15.
- **The ranges** (science pack, `src/content/science-v1.json`, dated 2026-12-22):
  - SpO₂ 94% or more at rest. Source: BTS 2017 (O'Driscoll, Thorax 2017, doi:10.1136/thoraxjnl-2016-209729), read as
    its published summary: 94–98% is the normal target range for most adults.
  - Eye pressure 21 mmHg or less. Source: Wang 2018, the Beijing Eye Study (PLOS ONE 2018,
    doi:10.1371/journal.pone.0196926), read as the abstract: 10–21 mmHg is the long-used normal range; its own adult
    range was 9.2–20.2 mmHg.
  - Calprotectin, bicarbonate, IL-6: the lab's printed range.
  - GDF-15, NAD+, GSH:GSSG and acuity: no agreed range, shown as your own trend.

  NICE NG81 says the same 21 mmHg but has no DOI, which the pack requires, so it is not cited.
- **Warnings** (`src/today/watch.ts`; the bell's check in `src/screens/Alerts.ts` matches it): a home SpO₂ alone now
  loads the ranges, as a lab or scan does.
- **"Needs" wording** (`src/markers/categories.ts`): `NEEDS_NOTE` has a line for before and one for after a reading.

  | Category | Measured, it now says |
  |---|---|
  | 19 Genetic & Epigenetic | shown as the clock reports it; no reference by age |
  | 21 Neurotrophic Factors | IGF-1 against your lab's printed range; no reference by age |
  | 8 Brain Health & Cognition | no sleep reference by age yet: your own trend |

  The status was "Needs data first" (pill) and "Needs data" (short); it is "No age reference yet" and "No age
  reference", true before and after a test.
- **Hand entry:**
  - the New lab panel had no section for groups added since alpha.29 (Electrolytes, Ageing tests), so sodium,
    potassium and the clocks, whose category pages linked there, could not be typed. It now has Electrolytes, Gut, Eyes
    and Ageing tests;
  - SpO₂ and acuity are with the field tests on Train, where their category pages link.
- **Also in this build:** the demo kit with the new markers (scripts and test only; the app does not use it), now 30 of
  32 on Map.

## Differences from the boards

No board covers these markers. The status name and the "needs" lines change the wording that Phase 3's Metabolism
boards (61–65) used.

## Tests and gates

- **Typecheck:** clean.
- **Unit:** 775 passed, 10 skipped (alpha.56: 764). New: `tests/unit/new-markers.test.ts` (11):
  - registration, tier and category;
  - each marker under the data pack's marker; the seven light their categories, and 6 and 35 still have none;
  - the other unit names both ways;
  - labs.csv by id and alias, and the template;
  - the add links;
  - the two sourced ranges, their warnings and the back-in-range note; a lab test against its printed range;
    `needsRanges` for a home SpO₂;
  - the "needs" lines before and after a reading, and the status names.
- **End-to-end:**
  - `train.spec.ts` (+1): SpO₂ and acuity typed on Train, acuity's change as "−0.03 logMAR", categories 17 and 33
    measured;
  - `metabolism.spec.ts`: "3 No age reference yet";
  - `import.spec.ts`: the step-bar test waits for the screen before measuring it (see the full run);
  - `demo-kit.staging.spec.ts`: 30 of 32, exactly 6 and 35 left, no "needs a test" on 19 and 21, the same after a
    restore.
- **Full Chromium run:** 331 of 332. The one failure was `import.spec.ts`'s step-bar test, which measured the Import screen
  before its chunk had loaded (the screen is unchanged). It passed when run alone; it now waits for the step bar and
  passed 3 runs of 3. The full run was not repeated after that test-only change.
- **Staging end-to-end:** 9 of 9, the demo kit at 30 of 32 included.
- **Checked by eye in the staging build, with the demo backup restored:**
  - the pages of categories 17, 33 and 19;
  - the New lab panel's twelve sections;
  - Train's field tests;
  - Inbox, with no warning.
- **Budget:** all 22 lines pass. App shell 132.9 KB of 150 (alpha.56: 132.2); CSS 14.8 of 15, unchanged. The
  production build carries no seed.
- **Lighthouse:** accessibility, best practices and SEO 1.0. Performance 0.70–0.74 over 3 runs against the 0.85
  assertion (alpha.56: 0.70–0.72); total blocking time 342–463 ms. Rerun before production.

## Not built, not tested

- **Not built:**
  - categories 6 and 35 stay unmeasured: no test a person can get;
  - other markers these categories list (TNF-α, IL-1β, IL-10, IL-8, MMP-3, PAI-1, the antioxidant enzymes, macular
    pigment, OCT, contrast sensitivity, blood lactate, arterial gases, stool sequencing): one marker each was asked
    for;
  - SpO₂ from Health Connect's sync (OxygenSaturationRecord) or from Polar: typed or imported only;
  - category 20's "Watch-list only: no routine test yet" line, which stays beside a measured PSA;
  - Snellen fractions for acuity;
  - the Skin tile's clipped "Accomplishment" and its "last 2 checks" wording;
  - lighter corner marks;
  - Rhythm (124), and a new look for the month and By Sport;
  - the carried items:
    - the two-week test on Plan's timeline;
    - carbohydrate as g/kg;
    - board 81's age bars;
    - board 101's stepped cards;
    - bedtime as a day-pairs condition.
- **Not tested:**
  - **Real phone:** the new sections on the New lab panel with a real keyboard.
  - **Real lab reports:** these markers' layouts in your own lab's export. The demo kit's values are made up.
  - **iPhone (WebKit):** not run since alpha.28, because its download (cdn.playwright.dev) is blocked here.
  - **Text at 200%.**
- **Main CSS budget:** 14.8 of its 15 KB budget, unchanged.
- **Audit findings still open:** 7 to 12.

## Package

- **Plain:** `release/mi-pwa-v1.10.0-alpha.57-staging.zip`, SHA-256 `f2d75e7d9f57b851`.
- **Baseline:** `release/mi-pwa-v1.10.0-alpha.57-staging-baseline.zip`, with the staging seed, made on the computer.
  SHA-256 `c6e28c29159a715a`.
- **Not committed.** Production waits for Nova's go.
