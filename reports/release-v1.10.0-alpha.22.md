# Release v1.10.0-alpha.22 (staging only): Health Connect's export, read by the web app

Date: 2026-12-15. Production stays on v1.8.0. Android app: 1.0.3 (unchanged, not needed for this). Builds on alpha.21.

## Why

- 15 Dec: the installed PWA no longer received Health Connect data. That data had come through the Android app
  (the TWA wrapper), which bridges Health Connect to the web app; a PWA installed from Chrome cannot read Health
  Connect at all. Decision the same day: "No Android app yet please. Only PWA for now", then "let's create a new
  PWA release with the Health Connect importer".
- The route a web app does have: Health Connect's **scheduled export** (Android 14 and later), a ZIP holding
  Health Connect's own database, saved daily, weekly or monthly to the phone's cloud drive.
- Built from a real export, as the import rule asks: your `Health Connect.zip` of 15 Dec, read on your computer
  in `local-data/` (never committed; `local-data/` and `Health Connect*.zip` are now in `.gitignore`). The tests
  use a synthetic export made with the real table definitions and invented values.
- One decision taken by default: a Withings weigh-in on 12 January 2026 is 20 kg below all the others (someone
  else on the scale). Such weigh-ins are now held for Keep or Skip, for every source. Say if you would rather
  import them as they are.

## What changed

**Import Health Connect's export** (Markers › Inputs › Import a file)
- The ZIP is recognised from its index ("Recognised: Health Connect export", with the size once unpacked, what is
  read and what is not), before anything is unpacked.
- Reading it shows "MB unpacked", then "kinds of data read". The database is unpacked into the browser's private
  file storage (OPFS) inside the import worker and read page by page, so a database of hundreds of MB never sits
  in memory; the file is deleted as soon as it has been read. Without that storage it unpacks into memory, up to
  600 MB. Nothing leaves the phone.
- What is read: workouts (with their average and highest heart rate, active and total calories, distance and the
  5-second heart-rate curve), nights with their stages, weight, fat, lean mass, bone, water and BMR, the scale's
  heart rate, blood pressure, and VO₂max from a fitness test. Not read: routes (GPS), speed, steps, all-day
  calories, resting heart rate (Polar writes its profile value there).
- An empty export (Health Connect's first can be) says so; one whose newest record is over a week old asks
  whether the scheduled export is still on.

**The same rules as the Android app's sync** (`src/import/sources/hc-export.ts`)
- The export's tables are turned into the records the Android app sends, then go through the same parser:
  one source for each kind (alpha.21), Polar's profile values skipped, Fitbit's and the phone's own data skipped,
  naps not stored, each row keeping its app as its source and Health Connect's record id.
- What the Android app worked out on the phone is worked out here from the same rows: a workout's totals over its
  window from the app that wrote it, and its curve by the same rule (`HrCurve.kt`).
- The source choice and the count of records per app are shared with the sync; a second export of the same data
  counts once. A phone set up through onboarding settles "most data" on the apps with the most records.
- A phone that synced through the Android app gets no duplicates: the record ids are the same. Totals worked out
  from the samples may differ from Health Connect's own by a beat or a calorie; a difference that small is not
  counted as a change. A curve the sync did not bring is filled in.

**A weigh-in far from your own is held** (`src/import/pipeline.ts`, every source and the entry forms)
- A weight more than 15% from the median of your other weigh-ins within 90 days (at least three) waits for Keep or
  Skip with the rest of that scan. For example: "64 kg is 24% below your other weigh-ins around then (84.7 kg). Someone else on
  the scale, or a typo?"; the scan's other readings say "From the same weigh-in as the weight of 64 kg."

**Screens**
- Markers › Inputs, in a browser (not on an iPhone, not inside the Android app): a "Health Connect · scheduled
  export" card with when it was last imported (fresh for a week), how to turn the export on, and Import the export.
- Onboarding, step 3 on an Android phone: "A web app can't read Health Connect directly, but it can read Health
  Connect's own export", the same steps, and Import the export.
- Import: the file list names Health Connect's export; "1 file inside" (was "1 files").
- From after alpha.21 (already in your folder): the onboarding card no longer mentions the Android app, and a
  synced workout without a curve explains why.

**New code**: `src/import/sqlite.ts` (a read-only SQLite reader, no library), `src/import/unpack.ts`,
`src/import/sources/hc-export*.ts`, `src/screens/HcExport.tsx`, `scripts/hc-export-check.ts` (runs an export
through the importer in Node and prints counts only).

## Checked against your real export (on your computer; only counts left it)

| | SQLite's own count | The importer |
| --- | --- | --- |
| Polar workouts | 548 (19 written twice by Polar) | 548 read, 529 stored, 19 kept once |
| Workout totals (avg/max HR, kcal, distance, minutes) | summed by SQLite | 0 disagreements in 548 workouts |
| Heart-rate curves | | 540 |
| Polar nights with stages | 442 (442 mornings) | 442 |
| Withings weigh-ins / full scans / scale HR / BP | 24 / 21 / 21 / 9 | 24 / 21 / 21 / 9 |
| Skipped by the rules | | 56 Withings workouts, 13 Withings nights, 3 Polar profile weights, 2 Polar profile VO₂max, 1 Fitbit weigh-in, 3,107 non-scale heart-rate records |
| Held on a fresh phone | | the 12 Jan 2026 scan (7 readings, 23% below) and 1 night whose deep sleep is out of range |
| A second import | | adds nothing |

Timing on your computer: 1.8 s to unpack 208 MB, 0.6 s to read. A phone is slower; the Import screen says a large
archive can take a minute.

## Not in this release

- Deletions: an export is a snapshot, so a record deleted in Health Connect stays here (with the Android app, the
  sync still offers removals).
- Automatic import: a browser cannot fetch the file from Drive; download it and import it when you like.
- The design canvas: the Sources board row and the Inputs hub card for the export are still to be drawn.
- CSV templates for workouts, sleep, body and blood pressure (milestone 4), Apple Health import, milestone 6.

## Gates

| Gate | Result |
| --- | --- |
| Typecheck | pass |
| Vitest | 458 pass, 10 skipped (new: 8 for the SQLite reader against Node's own SQLite, including the export's virtual columns and overflow pages; 11 for the export: ids, offsets, units, totals and curve, the rules, most data, a second import, a phone that synced, two years of data, an empty export; 2 for the weigh-in hold) |
| Playwright, Chromium (Pixel 7), production build | 209 pass (new e2e/hc-export.spec.ts: the import end to end with the held scan and every screen agreeing, and most data on a new phone; the onboarding card's new text) |
| Playwright, Chromium, staging build | 4 pass |
| Playwright, WebKit (iPhone 15) | not run: WebKit is not installed in this build environment |
| Bundle budget | shell JS 140.2 KB gz of 150 (the reader loads only when an export is read); import worker 27.4 of 30; CSS 14.6 of 15; onboarding CSS 0.9 of 5 |
| Lighthouse CI, 3 runs | assertions passed: performance 0.81–0.91, accessibility 1.0 |

## Build checks

- Zip: `release/mi-pwa-v1.10.0-alpha.22-staging.zip`, SHA-256 begins 9b8970f6359c53ec.

## Upload

`release/mi-pwa-v1.10.0-alpha.22-staging.zip` into `/staging/`, folder 1 then folder 2.

## On the phone

- [ ] Settings › App version: 1.10.0-alpha.22 · staging (close every window of the app first).
- [ ] Drive: download the newest `Health Connect.zip` to the phone.
- [ ] Markers › Inputs › Health Connect · scheduled export › Import the export, then choose the file:
      "Recognised: Health Connect export", about 208 MB once unpacked. Read file (keep the app open).
- [ ] Check: most of it "Already stored" (your Android app synced it), new values and workouts from before the
      sync started, the 12 Jan scan held (leave it unticked), one night held for its deep sleep. Save.
- [ ] Train › Workouts: older workouts with their curves; Profile: your latest weight; Inputs: the card says FRESH.
- [ ] The same file again: nothing new.
