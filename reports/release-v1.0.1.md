# Release v1.0.1 (cards and tab dock that stand out)

Replaces v1.0.0, which was packaged but not uploaded. Data pack: v08. Personal data: no change.

## What changed (from the user's design notes)

- **Elevation and depth:** a deeper warm ground (#F5F3ED) so the white cards lift off it; a soft ambient shadow (0 4px 12px, warm neutral, low opacity) and a 1 px warm hairline border on every card; 16 px between cards instead of 10.
- **Colour signatures on Today:** readiness has a gold top strip and a warm cream badge in the middle of the gauge; HRV a coral left strip (#FF6B6B), Night HR an indigo one (#3B66F5), Sleep a lavender one (#7C5CFF), each with a status chip tinted in its colour (ink text on the tint, 13.5:1 or more). A below-band or over-baseline chip stays amber so a warning still reads as one.
- **Card geometry:** 18–20 px corners throughout.
- **Tab dock:** the tab bar is now five separate rounded buttons with gaps; the open tab has a gold border, a warm tint and bold blue text (5.9:1); the others are white with a hairline border.
- Splash colour follows the new ground.

## Gates

| Gate | Result |
|---|---|
| Typecheck | pass |
| Vitest | 167 pass |
| Playwright, Chromium, Pixel 7 size | 63 pass |
| Accessibility | axe-core 4.14: no serious or critical issues on 24 screens |
| Lighthouse CI (3 runs, best run) | performance 89 (runs 89, 83, 82); accessibility 100; best practices 100; SEO 100; CLS 0.02 |
| Bundle budget (gzip) | shell JS 129.0 KB of 150, CSS 7.2 of 15, others unchanged |

## Upload

Staging first: `mi-pwa-v1.0.1-staging.zip` into `staging/`. Once it looks right on the phone: `mi-pwa-v1.0.1.zip` into the root, with the checks listed in `release-v1.0.0.md` (they apply to 1.0.1 unchanged).

## Results (to fill in)

- [ ] Staging on the phone: cards and tab dock as designed.
- [ ] Production: the v1.0.0 after-upload checks.
