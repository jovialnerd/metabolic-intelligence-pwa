# Release v1.10.0-alpha.16 (staging only)

Date: 2026-12-13. Production stays on v1.8.0. Android app: 1.0.3 source unchanged since alpha.15, not yet built.

## Why

Nova's screenshot of the 12 Dec beach-volley workout on alpha.15 (13:02–15:06, 2 h 04 min, 125 bpm average,
159 highest, 1,200 kcal "as Polar sent them", no curve). The calories carried no "active" or "total" label:
workouts stored before alpha.15 have no label, and a sync that sends the same workout again counted it as
already stored and left it without one.

## What changed

- A workout that comes again with the same values now gets the label of its calories (active or total) in
  place. It is a label, not a value: no new batch, no "workout new" in the sync line, nothing to keep or skip.
- Health Connect sends a stored workout again only on a full sync. The first sync from the Android app 1.0.3
  is a full one, so the labels come with the curves.

## Gates

| Gate | Result |
| --- | --- |
| Typecheck | pass |
| Vitest | 383 pass, 10 skipped (new: a workout stored without a label gets "active" on the next sync, with no batch; the test fails without the change) |
| Playwright, Chromium (Pixel 7), production build | 182 pass |
| Playwright, Chromium, staging build | 4 pass |
| Bundle budget | shell JS 133.3 KB gz of 150; CSS 14.8 of 15 |
| Lighthouse CI, 3 runs | assertions passed |

## Upload

`release/mi-pwa-v1.10.0-alpha.16-staging.zip` into `/staging/`: folder 1 first, then folder 2.
