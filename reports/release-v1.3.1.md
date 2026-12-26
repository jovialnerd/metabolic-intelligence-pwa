# Release v1.3.1 (weekly review on phones)

Replaces v1.3.0, which was packaged but not uploaded. Data pack: v08. Personal data: no change.

## What changed

The Insights tab stays a wide-screen tab (1024 px and up): a phone dock holds five tabs, and the review is a weekly task. On phones:

- **Today header:** a chart button beside the data/backup button opens the Weekly review from any day. The Sunday/Monday nudge and the “Weekly review ›” link on This week’s momentum stay.
- **Dock:** while the Weekly review or Network is open on a phone, Today stays lit, so the screen reads as part of Today rather than a dead end.
- **Network:** below 1024 px a line says it is best on a wider screen and to tap a system in the list for its details.

## Gates

| Gate | Result |
|---|---|
| Typecheck | pass |
| Vitest | 198 pass |
| Playwright, Chromium, Pixel 7 size | 67 pass (1 new: header button, dock highlight, Network note; the note hidden on a wide screen) |
| Accessibility | axe-core 4.14: no serious or critical issues |
| Lighthouse CI (3 runs, best run) | performance 92 (runs 87, 92, 88); accessibility 100; best practices 100; SEO 100; CLS 0.02 |
| Bundle budget (gzip) | shell JS 135.5 KB of 150, CSS 8.5 of 15, others unchanged |

## Upload

Staging first: `mi-pwa-v1.3.1-staging.zip` into `staging/`. Once it looks right on the phone: `mi-pwa-v1.3.1.zip` into the root, with the after-upload checks in `release-v1.0.0.md`.

## Results (to fill in)

- [ ] Staging on the phone: the review from the Today header, Today lit in the dock, the guided review as in v1.3.0.
- [ ] Production: the v1.0.0 after-upload checks.
