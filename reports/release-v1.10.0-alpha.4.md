# Release v1.10.0-alpha.4 (staging only)

Date: 2026-12-11. Production stays on v1.8.0. Android app unchanged (1.0.2, GitHub run 4).

## Why

On the phone, Polar's export of 1 Nov to 8 Dec, imported beside the sync, put 62 sleep values up
for a decision. Polar's own totals and the stages it writes to Health Connect differ by a minute or a
few for the same night (16 Nov: sleep time 22,350 s synced, 22,560 s in the export).

The same check confirmed two things:
- **Nights land on the same date.** All 120 sleep values of the 24 shared nights were either already
  stored (58) or held as changed (62); none appeared as new on another date. The date rule (the local
  date the night ended) also matches the export's `night` field for every recent night.
- **Workouts match.** 9 workouts were new (1–11 Nov, before the sync's 30 days), and the other 29
  matched their synced copies.

## What changed

- **A night that both routes bring follows the workouts' rule: the export wins.** This was decided on
  2026-12-11. An export's sleep time, light, deep, REM and awake values take the place of the synced
  ones without asking. A synced value for a night already stored from an export counts as already
  stored. Undo of the export brings the synced values back.
- Only nights follow this rule. A changed value from the same route is still held for Keep or Skip,
  and so is a weight that differs between a Withings export and the sync.
- The Check step has a new row, **Replace what the sync stored**, which counts workouts and sleep
  values. Before, the replaced workouts were counted on no row.

## Gates

| Gate | Result |
| --- | --- |
| Typecheck | pass |
| Vitest | 285 pass, 10 skipped (3 new: an export's night replaces the synced one and Undo restores it; a synced night after an export is not stored again; weights are still held) |
| Playwright, Chromium (Pixel 7), 3 workers | 149 pass (1 new: a sync, then a Polar export of the same workout and night 3 minutes off; Check shows "1 workout, 2 sleep values", none held; Today, Train and Insights show the export's night and one workout) |
| Bundle budget | shell JS 149.1 KB gz of 150 |
| Lighthouse CI, 3 runs | assertions passed |

## Upload

1. `release/mi-pwa-v1.10.0-alpha.4-staging.zip` into `/staging/`: folder 1 first, then folder 2.
2. On the phone, tap **Update** under "A new version is ready" on the Settings tab. Settings › App
   version then shows 1.10.0-alpha.4 · staging.

## Phone checklist

- [ ] Import `Polar-data-2026-11-on.zip` again, from 11/01/2026. Expected: Replace what the sync
      stored "29 workouts, 62 sleep values" (or fewer if the earlier import was saved), Need your
      decision 0.
- [ ] Train shows the 8 Dec 21:31 workout once; Today or Insights show one night per date.

## On the phone (2026-12-11, 16:12, web 1.10.0-alpha.4, app 1.0.2-staging)

- [x] `Polar-data-2026-11-on.zip` imported from 11/01/2026: the Check step showed what was expected
      (29 workouts and 62 sleep values replacing the synced ones, none waiting for a decision).
- [x] Train, week from 7 Dec: Mon 1 workout (40 min), Tue 2 workouts (08:45, 106 min; 21:31, 103 min),
      Thu 1 (108 min, from the sync). 4 workouts, 5.9 h: each one once.
- [x] Today and Insights: one night per date.
