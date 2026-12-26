# Release v1.5.1 (icon border; splash 0.5 s shorter)

Replaces v1.5.0, which was packaged but not uploaded (its notes on the MI icon, its file names and updating it on phones still apply). Data pack: v08. Personal data: no change.

## What changed

- **Icon border:** 2 px on the 180 px iPhone icon and the same share of the size on the others (about 2 px on the 192 px icon, about 6 px on the 512 px one, so it looks the same wherever it is shown). A gradient from the M's silver at top left to the I's cyan at bottom right.
  - iPhone: drawn along Apple's icon outline, a little inside the edge, so iOS's rounding keeps it whole.
  - Desktop install and browser tab: along the rounded square.
  - Android: no border. Android cuts the icon to a shape set by the phone (circle, squircle, teardrop), which would clip a border away on most phones.
  - `scripts/make-icons.py` builds the border too.
- **Splash:** the words and the locked waveform now hold until 3.2 s (was 3.7 s); the hand-off ends at 3.85 s. Today › Data says “about three and a half seconds”.

## Gates

| Gate | Result |
|---|---|
| Typecheck | pass |
| Vitest | 206 pass |
| Playwright, Chromium, Pixel 7 size | 71 pass |
| Accessibility | axe-core 4.14: no serious or critical issues |
| Lighthouse CI (3 runs, best run), splash playing | performance 89 (runs 85, 89, 87); accessibility 100; best practices 100; SEO 100; CLS 0.01. As in v1.5.0, Lighthouse stops recording before the hand-off. |
| Bundle budget (gzip) | shell JS 138.3 KB of 150, CSS 9.0 of 15, others unchanged |

## Upload

Staging first: `mi-pwa-v1.5.1-staging.zip` into `staging/`. Once it looks right on the phone: `mi-pwa-v1.5.1.zip` into the root, with the after-upload checks in `release-v1.0.0.md`. On iPhone, remove the app from the Home Screen and add it again to see the new icon. The old icon files on the server (`icons/icon-192.png`, `icons/icon-512.png`, `icons/maskable-512.png`, `icons/apple-touch-icon.png`) can be deleted after production is checked.

## Results (to fill in)

- [ ] Staging on the phone: the icon with its border after re-adding; the splash holds about 3.2 s, then hands off; a tap skips.
- [ ] Production: the v1.0.0 after-upload checks.
