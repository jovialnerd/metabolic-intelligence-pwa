# Release v1.10.0-alpha.17 (staging only)

Date: 2026-12-13. Production stays on v1.8.0. Android app: 1.0.3 (GitHub run 5, installed; curves arrive).

## Why

After the Android app 1.0.3 and alpha.16, the 12 Dec beach-volley workout had its curve and zones, but its
calories still had no "active" or "total" label. Settings showed 1.10.0-alpha.16. The label is written when
Health Connect sends a stored workout again, which only a full sync does, and the one full sync for curves
most likely ran while the phone still had alpha.15 open (a new version takes over only once every app window
has closed). Undo was not available, as the last sync had brought nothing new.

## What changed

- When workouts from Health Connect have calories but no label, the next sync asks the Android app for
  everything once, and the label is written in place (no new batch, nothing to keep or skip). It is asked
  for at most once; a phone with every workout labelled is not asked.

## Gates

| Gate | Result |
| --- | --- |
| Typecheck | pass |
| Vitest | 385 pass, 10 skipped (new: one full sync when an unlabelled workout is stored and none when all are labelled, which fails without the change; the first full sync from 1.0.3 stores the curve and writes the label) |
| Playwright, Chromium (Pixel 7), production build | 182 pass |
| Playwright, Chromium, staging build | 4 pass |
| Bundle budget | shell JS 133.4 KB gz of 150; CSS 14.8 of 15 |
| Lighthouse CI, 3 runs | assertions passed |

## Upload

`release/mi-pwa-v1.10.0-alpha.17-staging.zip` into `/staging/`: folder 1 first, then folder 2.

## On the phone

- [ ] Close every window of the app (staging), open it again; Settings › App version: 1.10.0-alpha.17 · staging.
- [ ] Markers › Inputs › Health Connect: Sync now (it reads everything once, so it takes a little longer).
- [ ] Train › Workouts › 12 Dec beach volley: Calories now say "active, as Polar sent them" or "total, …".

## Results on the phone (2026-12-13)

- Settings: 1.10.0-alpha.17 · staging. One sync read everything again.
- 12 Dec beach volley: curve, zones and "1,200 kcal, active, as Polar sent them". The calories Polar sends to
  Health Connect are active ones; Polar Flow's 1,369 for the session also counts resting energy.
