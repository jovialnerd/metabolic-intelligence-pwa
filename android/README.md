# Metabolic Intelligence for Android

A small Android app that opens the Metabolic Intelligence web app full screen (a Trusted Web
Activity in Chrome) and reads Health Connect for it. Phase 1 of the Health Connect plan; the spike
it grew out of answered on 2026-12-11 that the route works.

- **Two builds.** `prod` (`com.intelisoftconsulting.mi`, "Metabolic Intelligence") opens the site
  root; `staging` (`com.intelisoftconsulting.mi.staging`, "MI staging") opens `/staging/`. Both
  can be installed together. The site is set in `gradle.properties` (`miSiteOrigin`).
- **Reads 14 Health Connect types**, read access only, no history permission (no backfill: the
  first sync reads the 30 days before it). See `Hc.TYPES`.
- **Sends nothing anywhere.** No INTERNET permission. Records go over Chrome's postMessage channel
  to the web app, which stores them in its own database on the phone. The app keeps only the
  change token and when the last sync ran (`SyncStore`).
- **Bridge protocol v2** (`Bridge.kt`), written out at the top of the web app's
  `src/app/shell.ts`: `sync` → `records` batches → `syncDone`, then `ack` → `acked`. The token
  moves on only after an ack with ok.
- **Record shape** (`RecordJson.kt`) matches `HcRecord` in the web app's
  `src/import/sources/healthconnect.ts`, which holds the import rules.
- **Workout heart-rate curves** (`HrCurve.kt`, 1.0.3): a workout's own heart-rate series is too
  long for one message, so the app reads it over the workout's window, from the app that wrote the
  workout, and sends a 5-second curve inside the workout's record. The hello lists
  `features: ["hrCurve"]`; the web app then asks once for a full sync to fill in older workouts.
- **Launch shortcuts** (`ShortcutLinks.kt`, 1.0.4): long-press the app icon › Log a meal, Doses now or
  Morning check-in opens the web app full screen at the same address as its own manifest shortcuts
  (`#/today/food/now`, `#/today/doses`, `#/today/checkin`). They are published when the app starts,
  so they appear after its first launch. Only addresses inside the app's own site are opened.
- **Message channel** (`ChannelGate.kt`): asked for once per page load, after the page loads and
  Chrome confirms the site link. Chrome confirms the link again on every channel request, so asking
  on each confirmation looped (1.0.1 and earlier) and replaced the page's port mid-sync.
- **Diagnostics**: long-press the app icon › Diagnostics. Health Connect status, access, a probe
  of the last 30 days (counts and structure, no values), the sync state, and a log. The log is
  also saved in the app's private storage (`bridge-log.txt`, about 256 KB at most), so it survives
  Android ending the app; it holds message types, ids, counts and timings, never readings.

## Build

GitHub Actions builds both on every push to `android-spike` that touches `android/`
(`.github/workflows/android-app.yml`), signs them with the app key from the `MI_APP_*` repository
secrets, runs the unit tests, and writes `android/build-report/last-build.txt` back to the branch.
The APKs are the run's artifact `mi-android-<run>`.

The key was made on your computer on 2026-12-11 and lives in `private/` (never committed):
`mi-app.jks`, `mi-app-keystore.properties`, `mi-app-fingerprint-sha256.txt`, and
`mi-app-github-secrets.txt` with the four secrets to paste into GitHub.

## The site file

Chrome lets the app speak as the site only when the site's
`/.well-known/assetlinks.json` lists the app and its key's SHA-256 fingerprint
(`release/site-root/.well-known/assetlinks.json`, uploaded to the site root).
