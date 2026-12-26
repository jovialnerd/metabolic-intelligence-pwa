# Demo kit: every Biological age tile, all 8 capacities, 30 of the 32 categories

Made-up data for one invented man, born 4 May 1961 (65), for testing and demos of the staging build. It is nobody's
real data. Dates count back from 21 December 2026.

## What it shows

**Today › My Focus › Biological age:** all five tiles (calendar age 65.6).

| Tile | Reads | From |
|---|---|---|
| PhenoAge | 48.2 y, 17.4 y younger | blood draw, 11 Dec 2026 (labs.csv) |
| KDM | 49.0 y, 16.6 y younger | the same draw, with the cuff's blood pressure (labs.csv, Withings) |
| DEXA | 45.0 y, 20.6 y younger, heuristic | scan, 1 Dec 2026 (dexa.csv) |
| Vascular | about 47 y, could be 24–62 | a year of weekly weigh-ins with pulse wave velocity (Withings) |
| Skin | Accomplishment: fine lines down on the last 3 checks | 11 weekly skin checks and a noise session (backup only) |

The Skin tile's own words say "on your last 2 checks": the app's rule reads the last two checks.

**Map › Capacities:** 8 of 8 measured, each above the published value at his age.

| Capacity | His reading | At 25 | At his age |
|---|---|---|---|
| Aerobic capacity | VO₂max 41 mL/kg/min (Polar fitness test, an estimate) | 42.8 | 24.1 |
| Maximal strength | grip 41 kg | 39 | 34 |
| Athletic drive | 26 chair stands in 30 s | 26.6 | 19 |
| Recovery | HRV lying 46 ms (orthostatic test) | 41.3 | 19.1 |
| Muscle protein synthesis | ALMI 8.33 kg/m² (DEXA) | 8.22 | 7.55 |
| Metabolic flexibility | HOMA-IR 1.07 (fasting insulin 30 pmol/L, glucose 4.8) | 2.0, one value for all ages | |
| Injury resistance | single-leg balance, eyes closed, 14 s | 15 | 4.35 |
| Neuromuscular function | fastest 10-m walk 2.6 m/s | 2.75 | 2.31 |

**Map › Categories:** 30 of 32 measured, from staging 1.10.0-alpha.57 on (an older build shows 23). Every category
with an age reference reads younger than his age, and every value is inside its range, so the bell shows no warning.

**The other 2 cannot be measured:** 6 Lymphatic Markers and 35 Angiogenesis & Capillary Density have no test a person
can get (biopsy, research assays or clinical imaging only).

## The files

| File | What is in it |
|---|---|
| `labs.csv` | Two routine panels a year apart, every value in range. PhenoAge's 9 and KDM's markers; insulin; lipids with ApoB, non-HDL and Lp(a); eGFR and cystatin C; liver enzymes; haemoglobin, platelets and INR; sodium, potassium and bicarbonate; testosterone, free testosterone, SHBG, TSH, free T4, IGF-1 and PSA; ferritin, transferrin saturation, vitamin D, B12, folate, homocysteine and zinc; faecal calprotectin 28 µg/g. A specialty draw a month ago: Omega-3 Index 8.6%, DunedinPACE 0.82, GrimAge2 56.4, IL-6 1.2 pg/mL, GDF-15 820 pg/mL, NAD+ 36 µmol/L, GSH:GSSG 180. An eye check: eye pressure 15 mmHg |
| `field-tests.csv` | Three rounds of field tests, a month apart: grip, isometric pull, chair stands, the fastest 10-m walk, single-leg balance with eyes closed, heart-rate recovery, heart rate at the lactate threshold, SpO₂ at rest (97%) and visual acuity (0.0 logMAR). Same layout as labs.csv; the app reads it as lab results, lab "FIELD TESTS" |
| `dexa.csv` | Two DEXA scans a year apart, all nine inputs and height |
| `Withings-demo.zip` | A year of weekly weigh-ins with pulse wave velocity, blood pressure under 120/80 all year, height |
| `Polar-demo.zip` | Three fitness tests (VO₂max), three orthostatic tests, three jump tests, and eight weeks of Nightly Recharge, sleep and sleep scores. No workouts |
| `mi-demo-backup-2026-12-21.json` | All of the above after import, plus the skin checks and a setup |

Skin shows only in staging builds. Skin checks come only from the camera, so they are in the backup and nowhere else.
Their "photos" are plain skin-coloured squares: no face.

## Two ways in

### A. Restore the backup: everything, Skin included

`mi-demo-backup-2026-12-21.json`

**A restore replaces everything in that install.** Never restore it in the Android app or in a browser that holds your
own staging data. Use a separate browser profile (in Chrome: a new profile, or a Guest window) on the staging address.
If you must use your own install, first export a backup of it (You › Data & backup › Export .json).

1. Open the staging address in the separate profile.
2. You › Data & backup › Restore file › pick the backup › Replace and restore.
3. Open Today for the Biological age card, and Map for the capacities and categories.

### B. Import the files: everything but Skin

1. You › Profile: birth date 4 May 1961, sex Male (KDM reads the men's set), Save.
2. Add › Import a file, then Import another for each: `labs.csv`, `field-tests.csv`, `dexa.csv`,
   `Withings-demo.zip`, `Polar-demo.zip`.

Each file is one import you can undo in Past imports. In an install that already has data (the staging seed included),
the demo's newer readings become the ones shown; undo the five imports afterwards to go back.

## When it goes stale

- **Skin** turns grey once its last check is over 3 weeks old (after 11 January 2027).
- **Vascular age** turns grey after 90 days.
- **Categories fed by daily readings:** Polar's nights and tests are due again after 2 days, so these show "due now",
  then "overdue" 4 days after 21 December: Autonomic Function & Recovery, and Brain Health & Cognition (sleep).
- **Categories fed by weekly readings:** the weekly Withings readings, after 10 and 20 days: Cardiovascular Function,
  Vascular Endothelial Function, and Body Composition & Bone.
- **A kit made for a later day reads a little older** (about 0.1 y a month for PhenoAge and KDM), since his age on the
  draw day moves on. A restored backup keeps its own dates and readings.

To make the kit again for another day, in the project folder:

- the five files: `node --experimental-strip-types --no-warnings=ExperimentalWarning scripts/demo-kit.ts demo-data 2027-01-15`
- the backup too: `npm run build:staging-e2e`, then
  `DEMO_END=2027-01-15 DEMO_OUT=demo-data npx playwright test e2e/demo-kit.staging.spec.ts --project=chromium-staging`
