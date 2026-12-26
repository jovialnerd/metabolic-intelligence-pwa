# Release v1.10.0-alpha.24 (staging only): impossible dates

Date: 2026-12-16. Production stays on v1.8.0. Android app: 1.0.3 (unchanged). Builds on alpha.23.

## Why

Nova reported (15 Dec) that after a DEXA CSV import, Today › Bio-age showed "DEXA NaN y", "NaN y older" and
"scan 12 undefined 2026".

**Cause.** The phone holds DEXA values stored with a date that is not a real day: "12 undefined 2026" is what the app
printed for a stored date of month 13 or more and day 12, such as 2026-15-12 (15 Dec written year-day-month). Until
now the CSV importers checked only the shape NNNN-NN-NN. Such a date sorts after every real one, so Bio-age took it as
the latest scan. With no real date there was no age at the scan, hence NaN. The app cannot make such a date itself
(every date field is a date picker), so it came from a file.

The CSV attached on 15 Dec (scan date 2026-11-03) is fine. Replayed in the staging build with the profile's birth
date, it gives a DEXA age on 3 Nov 2026 and no NaN. The calendar age on the card is right for that birth date.

## What changed

- **Every CSV importer refuses a date that is not a real day** (dexa.csv and the other wide templates, labs.csv,
  stack.csv, the morning CSVs). The row is left out, and the Check step says why, with the likely date when day and
  month look swapped: `1 row left out: the date must be a real date written YYYY-MM-DD (found "2026-15-06", no month
  15: 2026-06-15?).`
- **The import pipeline checks again for every source** (ZIP exports, Health Connect, dashboard pages): no value with
  such a date is stored; the Check step lists them under Left out.
- **Values stored before this release with such a date are left out of every screen**: the screens' shared marker
  data (Markers, Bio-age, Insights, Vascular), Today's metric cards and the Day plan's weight. Bio-age uses the latest
  real scan.
- **Past imports names the import that holds them**, under its file name, and keeps it listed however old it is
  (the list otherwise shows the last 8 imports, and each Health Connect sync adds one): "11 values with a date that is not a real
  date ("2026-15-12", no month 15: 2026-12-15?), left out of every screen. Undo this import, then import the file
  again with the date fixed." The row's text wraps so Undo stays on screen.
- Where any screen still prints such a date, it shows it as written, never "undefined".

## Tests

- `tests/unit/real-dates.test.ts` (8): a real day; the swap hint; each CSV importer leaves the row out; the pipeline
  stores none; a stored bad date shows as written; **a stored 2026-15-12 scan no longer hides the 2026-11-03 scan**;
  no Bio-age entry rather than NaN.
- `e2e/markers.spec.ts` (2 new): a swapped-date DEXA CSV is refused and the corrected one reads the same on Today,
  Bio-age and Inputs; **the phone's case**: a scan stored as 2026-15-12 before this release plus the real CSV gives
  the 3 Nov scan on Today and Bio-age, Past imports flags only the bad import, behind 9 later imports, and its Undo
  clears the flag.
- Two older browser tests made independent of timing (no app change):
  - `e2e/hc-export.spec.ts` moved its synthetic export by part of a day, so at 04:50 UTC two readings fell on one
    day and 41 values came in instead of 45; it now moves whole days.
  - `e2e/insight-cards.spec.ts` reloaded before the "Show in My focus" choice was stored (about 1 run in 4); it now
    waits for it.

## Gates

| Gate | Result |
| --- | --- |
| Typecheck | pass |
| Vitest | 470 pass, 10 skipped |
| Playwright, Chromium (Pixel 7), production build | 211 pass; the changed insight-cards spec also 12 of 12 repeated |
| Playwright, Chromium, staging build | 8 pass |
| Playwright, WebKit (iPhone 15) | not run: WebKit is not installed in this build environment |
| Production build | no seed code in its output |
| Bundle budget | shell JS 140.8 KB gz of 150 (was 140.2) |
| Lighthouse CI, 3 runs | assertions passed: performance 0.91, accessibility 1.0 |

## Build checks

- Plain staging zip: `release/mi-pwa-v1.10.0-alpha.24-staging.zip`, SHA-256 begins 385161c7ecf54abf.
- With the baseline: `release/mi-pwa-v1.10.0-alpha.24-staging-baseline.zip`, SHA-256 begins e097c796bde98597. The seed was made
  again from the same two pages by `release/_tools/staging-seed.mjs`, rebuilt from this release's code: 2 import
  batches, 55 values, the 63-item protocol, Health Score's data and the Metabolic snapshot, as in alpha.23. Against the
  plain zip, every file is unchanged but UPLOAD.md, and the seed is the one added file.

## Upload

`release/mi-pwa-v1.10.0-alpha.24-staging-baseline.zip` into `/staging/`, folder 1 then folder 2. Your current staging
install has data, so it does not take the seed; the seed is only for a first install.

## On the phone

- [ ] Settings › App version 1.10.0-alpha.24 · staging.
- [ ] Today › Bio-age: no "NaN" and no "undefined". If the 3 Nov 2026 DEXA CSV is on the phone, DEXA shows that scan;
      if it shows no DEXA value, import that CSV again.
- [ ] Markers › Inputs › Import a file › Past imports: the import with the impossible date has an amber line under it.
      Tap Undo, then Tap again; the line goes and Bio-age is unchanged.
- [ ] Today and Markers › Bio-age show the same DEXA age.
