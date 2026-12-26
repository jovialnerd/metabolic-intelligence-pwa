# Release v1.10.0-alpha.3 (staging only)

Date: 2026-12-11. Production stays on v1.8.0. Replaces alpha.2 (same Android app, 1.0.1 from
GitHub run 3); everything in `release-v1.10.0-alpha.2.md` still applies.

## Why

On the phone the card was already at SYNCING when opened and stayed there. alpha.2's 3-minute limit
and Stop only cancelled a request waiting for the Android app. A sync stuck anywhere else, such as
while storing records in the phone's database, could still keep the card at SYNCING.

## What changed

- The 3-minute limit and Stop now end the card's SYNCING wherever the sync is stuck. A stuck sync
  is let go after 2 seconds (at once while it is storing).
- The message says where the sync was when it stopped, for example "It was storing the records on
  this phone (40 records)" or "It was waiting for the Android app to read Health Connect".
- A sync that was let go and finishes later still stores its records and confirms them to the app.
  The card shows what it stored under the last sync, but does not go back to SYNCING.

## Gates

| Gate | Result |
| --- | --- |
| Typecheck | pass |
| Vitest | 282 pass, 10 skipped (2 new: stuck while storing, let go after 3 minutes and finishing later; Stop while storing) |
| Playwright, Chromium (Pixel 7), 3 workers | 148 pass |
| Bundle budget | shell JS 149.0 KB gz of 150 (the sync code is a chunk loaded only inside the Android app) |
| Lighthouse CI | not rerun: the change is only in that chunk; alpha.2 passed |

## Upload

1. `release/mi-pwa-v1.10.0-alpha.3-staging.zip` into `/staging/`: folder 1 first, then folder 2.
   (alpha.2 need not be uploaded.)
2. On the phone, the app keeps the old page until you tap **Update** under "A new version is ready" on
   the Settings tab. Settings › App version then shows 1.10.0-alpha.3 · staging.

## Android app 1.0.2 (GitHub run 4)

The phone's log at 14:48:33 showed the cause of the stuck syncs: the app asked Chrome for a new message
channel each time Chrome confirmed the site link, and Chrome confirms it again on every channel request.
A dozen channels opened in one second, each replacing the page's port, and the sync request the page had
sent was lost (no `web → app` line). 1.0.2 asks once per page load (`ChannelGate.kt`, 6 new JVM tests,
15 in all), and logs each page load and each channel with its number.

## On the phone (2026-12-11, 15:05–15:06, app 1.0.2-staging, web 1.10.0-alpha.3)

- One message channel for the page: Chrome confirmed the site link a second time right after the
  channel request, and the app ignored it ("no new channel: one per page"). Moving between screens
  caused no page loads.
- Sync on opening (w1): 0 records and 1 deletion read in 21 ms, acknowledged, token moved on.
- Sync now, twice (w3, w5): nothing new, read in 5 and 6 ms, acknowledged.
- Health Connect: available, 14 of 14 permissions.
- Still to check: Today, Train, Insights and Profile agree; a Polar export beside the sync stores
  nothing twice and nights land on the same date.
