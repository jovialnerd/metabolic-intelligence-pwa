# Release v0.2.0

Data pack: v08 (unchanged, sha256 3973839439…707b9c).

## What changed

- Markers › Import a file: Withings export ZIP (or one of its CSVs), Polar account-export ZIP, and a custom morning check-in CSV (`polar_daily.csv` template, downloadable on the Import screen). Steps: choose, recognised, check, done with Undo; past imports can be undone.
- Today › Morning check-in: Polar Nightly Recharge and sleep numbers, readiness 1–5 and a note, typed by hand; Today shows the morning's values.
- Duplicates are skipped; changed values, out-of-range values and readings the scale flags are held for Keep or Skip. Values typed in the morning and the same night in a later Polar export count as the same reading.
- Large archives: only the needed entries are unpacked, in a Web Worker (Polar's export is 331 MB zipped, 4.4 GB unpacked).
- Fix: on a first visit the page no longer reloads when the service worker takes control; it reloads only after an accepted update.

## Gates

| Gate | Result |
|---|---|
| Typecheck | pass |
| Vitest: unit, data pack, engine parity (PhenoAge 56.5 vs old dashboard 59.1, KDM) | 80 pass, 2 skipped (real-export tests, need local paths) |
| Importers over the real exports (local, `tests/real`) | Withings 1,327 values + 10 held; Polar 17,069 values + 689 workouts; second import adds nothing |
| Playwright, Chromium, Pixel 7 size: tabs, offline reload, imports through all 4 steps with Undo, morning check-in, CSV template | 10 pass (localhost) |
| Playwright, WebKit, iPhone 15 size | pass (GitHub Actions, commit bcfbeb4) |
| Backup round trip | not built yet (no backup/restore feature) |
| Pack swap keeps personal rows | not built yet |
| axe-core accessibility | not built yet |
| Lighthouse budgets and installability audits | not built yet |
| Bundle budget | no budget set; main JS 190 KB (62 KB gzip), CSS 8 KB, import worker 29 KB, sw.js 17 KB |

## Build checks (staging build)

- `dist/` has `sw.js`, `manifest.json`, `index.html`, hashed assets, icons, self-hosted fonts, `data/datapack-v08.json`, `data/version.json`, `.htaccess`.
- `version.json`: app 0.2.0, mode staging, pack v08; the pack file's SHA-256 matches.
- Outside origins in code: none that are requested. The only URLs in JS/HTML are XML namespaces and links inside library error messages; the 475 URLs in the data pack are evidence sources shown as text. CSP `<meta>`: self only.
- Staging isolation: base `/staging/`, worker at `/staging/assets/…`, database and cache names `mi-staging-*`, manifest "MI staging".

## Staging upload and phone checks

Uploaded to `/staging/` by the user on 2026-12-09; checked on the user's phone (results as reported):

- [x] Installed from the staging URL to the home screen.
- [x] Morning check-in saved and shown on Today.
- [x] Airplane mode: the app works.
- [x] Withings ZIP imported, fast.
- [x] Polar ZIP imported; reading took a while (331 MB archive, default of two years of workouts).
- [ ] Headers (`sw.js`, `index.html`, a hashed asset, the pack, `manifest.json`) and `staging/data/version.json`: not checked yet.
- [ ] Second phone (the plan is iPhone and Android): not reported yet.

Finding: choosing a file that is still only in cloud storage (not downloaded to the phone) fails with "Not a file this app reads". The phone hands the browser something other than the ZIP, so the app cannot read it; files must be saved on the phone first. Follow-up: say so plainly in the app (v0.2.1).

## Production

Not released. Before the first production upload: backup/restore, an About screen with the version, and the missing gates above.
