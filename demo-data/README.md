# Demo kit: every Biological age tile

Made-up data for one invented man, born 4 May 1961 (65), for testing and demos of the staging build. It is nobody's
real data. Dates count back from 21 December 2026.

With it, Today › My Focus › Biological age shows all five tiles, and Map › Bio-age shows every method measured:

| Tile | Reads | From |
|---|---|---|
| PhenoAge | 48.2 y, 17.4 y younger | blood draw, 11 Dec 2026 (labs.csv) |
| KDM | 49.0 y, 16.6 y younger | the same draw, with the cuff's blood pressure (labs.csv, Withings) |
| DEXA | 45.0 y, 20.6 y younger, heuristic | scan, 1 Dec 2026 (dexa.csv) |
| Vascular | about 47 y, could be 24–62 | a year of weekly weigh-ins with pulse wave velocity (Withings) |
| Skin | Accomplishment: fine lines down on the last 3 checks | 11 weekly skin checks and a noise session (backup only) |

Calendar age shows 65.6. The Skin tile's own words say "on your last 2 checks": the app's rule reads the last two
checks, so the third one down is not counted in the wording.

Every value in the newest draw, scan and cuff readings is inside its reference range, so the demo raises no warning.
The draw a year earlier has total cholesterol 5.4 mmol/L and vitamin D 70 nmol/L, just outside; the newer draw brings
both back.

Skin shows only in staging builds. Skin checks come only from the camera, so they are in the backup and nowhere else.
Their "photos" are plain skin-coloured squares: no face.

## Two ways in

### A. Restore the backup: all five tiles

`mi-demo-backup-2026-12-21.json`

**A restore replaces everything in that install.** Never restore it in the Android app or in a browser that holds your
own staging data. Use a separate browser profile (in Chrome: a new profile, or a Guest window) on the staging address.
If you must use your own install, first export a backup of it (You › Data & backup › Export .json).

1. Open the staging address in the separate profile.
2. You › Data & backup › Restore file › pick the backup › Replace and restore.
3. Open Today: the Biological age card has the five tiles.

### B. Import the files: four tiles (no Skin)

`labs.csv`, `dexa.csv`, `Withings-demo.zip`

1. You › Profile: birth date 4 May 1961, sex Male (KDM reads the men's set), Save.
2. Add › Import a file: `labs.csv`, then Import another: `dexa.csv`, then `Withings-demo.zip`.

Each file is one import you can undo in Past imports. In an install that already has data (the staging seed included),
the demo's newer draw and scan become the ones shown; undo the three imports afterwards to go back.

## When it goes stale

The Skin tile turns grey once its last check is over 3 weeks old (after 11 January 2027); Vascular age after 90 days.
A kit made for a later day reads a little older (about 0.1 y a month for PhenoAge and KDM), since his age on the draw
day moves on; a restored backup keeps its own dates and readings.
To make the kit again for another day, in the project folder:

- the three files: `node --experimental-strip-types --no-warnings=ExperimentalWarning scripts/demo-kit.ts demo-data 2027-01-15`
- the backup too: `npm run build:staging-e2e`, then
  `DEMO_END=2027-01-15 DEMO_OUT=demo-data npx playwright test e2e/demo-kit.staging.spec.ts --project=chromium-staging`
