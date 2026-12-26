# Release v1.10.0-alpha.1 (staging only) and the Android app 1.0.0

Date: 2026-12-11. Production stays on v1.8.0. Phase 1 plan, steps 2 to 4.

## What changed

**Web app (staging)**

- Health Connect adapter (`src/import/sources/healthconnect.ts`): records from the Android app become
  the same rows a Polar or Withings export makes, by the data dictionary's rules. Workouts and sleep
  from Polar Flow, body scans and blood pressure from Withings; Polar profile values, Fitbit and the
  phone's own tracking are skipped, each with its reason.
- Import pipeline: rows keep Health Connect's record id; a workout from an export and from Health
  Connect within a minute of each other is stored once (the export's row wins); edits and deletions
  at the source are held for Keep or Skip; a kept deletion leaves a tombstone, which every screen hides.
- New metric `fat_free_mass` (Withings lean body mass), in Profile › Body.
- Bridge protocol v2 (`src/app/shell.ts`): `sync`, `records`, `syncDone`, `ack`, `acked`. A sync is
  stored as one import batch, then acknowledged; a broken sync stores nothing.
- Inputs › Health Connect card, inside the Android app only (loaded on demand): last sync, what came
  in, Sync now, Undo last sync, what the rules skipped, changes waiting for you.

**Android app 1.0.0** (`android/`, replaces the spike)

- Builds: `prod` (com.intelisoftconsulting.mi, opens the site root) and `staging`
  (com.intelisoftconsulting.mi.staging, "MI staging", opens `/staging/`), signed with the app key made
  on 2026-12-11 (`private/mi-app.jks`, fingerprint 43:64:4E:02…5B:B1:F4).
- Opens straight into the web app; long-press the icon › Diagnostics for the spike's checks.
- 14 read permissions, no history and no background permission.
- Reads changes since the last acknowledged sync (the first sync: the 30 days before it), adds each
  workout's heart-rate average and maximum, calories and distance, and sends them in batches.
- Asks Chrome for the message channel only after the site link is confirmed (the spike's failed first hello).

## Gates

| Gate | Result |
| --- | --- |
| Typecheck | pass |
| Vitest | 275 pass, 10 skipped (26 new: adapter, pipeline matching, sync over a real MessageChannel) |
| Playwright, Chromium (Pixel 7), 3 workers | 146 pass (6 new: a fake Android app syncs; Inputs, Today, Train, Insights and Profile agree; Undo; a held change; axe light and dark) |
| Bundle budget | shell JS 148.8 KB gz of 150; the sync code is two chunks loaded only inside the Android app (3.4 and 1.4 KB gz) |
| Lighthouse CI, 3 runs | assertions passed; accessibility 100, best practices 100, CLS 0.002 |
| Android JVM tests | 8 pass (JSON writer, message batches); compiled and run in the cloud workspace with Gradle's Kotlin 2.0.21; GitHub runs them again with the build |

Browser tests and Lighthouse ran in the cloud workspace with its installed Google Chrome.

## Upload

1. `release/site-root/.well-known/assetlinks.json` to `/.well-known/assetlinks.json` at the site root
   (now lists the app, the staging app and the spike).
2. `release/site-root/privacy.html` to `/privacy.html` at the site root (the app's rationale screen links to it).
3. `release/mi-pwa-v1.10.0-alpha.1-staging.zip` into `/staging/`: folder 1 first, then folder 2.

## Phone checklist

- [ ] Uninstall MI spike (its site entry stays, harmless).
- [ ] Install `mi-staging-<run>.apk` from the GitHub run; it is named "MI staging".
- [ ] Open it: staging opens full screen, no address bar.
- [ ] Inputs › Health Connect: SYNCED, with what came in (first time: allow access when asked).
- [ ] Today, Train, Insights and Profile show the same workout, night and weigh-in.
- [ ] Sync now: nothing new, already stored.
- [ ] A Polar export imported beside the sync stores no workout twice; a night lands on the same date.
- [ ] Long-press the icon › Diagnostics: sync state shows a kept token.
