# Release v1.5.0 (MI app icon; splash held 1.5 s longer)

Replaces v1.4.0, which was packaged but not uploaded. Data pack: v08. Personal data: no change.

## What changed

- **New app icon:** your “MI” artwork (the silver waveform M and the glowing cyan I on dark slate).
  - `mi-icon-192.png`, `mi-icon-512.png`: rounded square with transparent corners, for desktop installs and the browser tab.
  - `mi-maskable-512.png`: full-bleed, the mark at 82 % so it stays inside Android's safe circle under any mask shape (round, squircle, teardrop).
  - `mi-apple-touch-icon.png`: full-bleed 180 px; iOS rounds the corners itself.
  - The background is a smooth gradient fitted to the artwork's own inside, and the mark and its glow are carried over from the artwork, so the outer frame, shadow and rim of the source image are not part of the icon.
  - New file names, so phones and browsers fetch the new icon instead of a cached old one. The source artwork is in `design/mi-icon-source.png` and `scripts/make-icons.py` rebuilds all four.
- **Splash:** the locked waveform and the words now hold until 3.7 s (was 2.2 s); the hand-off ends at 4.35 s. A tap still skips straight to the hand-off. Today › Data now says “about four seconds”.

## Gates

| Gate | Result |
|---|---|
| Typecheck | pass |
| Vitest | 206 pass |
| Playwright, Chromium, Pixel 7 size | 71 pass (the splash test now checks it is still holding at about 3 s) |
| Accessibility | axe-core 4.14: no serious or critical issues |
| Lighthouse CI (3 runs, best run), splash playing | performance 91 (runs 87, 91, 90); accessibility 100; best practices 100; SEO 100; CLS 0.01 |
| Bundle budget (gzip) | shell JS 138.3 KB of 150, CSS 9.0 of 15, others unchanged; icons 313 KB in all (precached, not counted in the budget) |

About the Lighthouse number: it went up, not down, because Lighthouse stops recording once the page is loaded and idle, which is now before the hand-off at 3.7 s. Its Speed Index therefore ends on the held splash and no longer counts the hand-off. In use, Today is under the splash for 4.35 s unless you tap.

## Icon on phones after upload

- Android: Chrome refreshes an installed app's icon when it sees the new manifest, which can take up to a day and may ask you to confirm the update.
- iPhone: iOS keeps the icon from when the app was added to the Home Screen. Remove it and Add to Home Screen again to get the new one (your data stays: it belongs to the site, not the icon).

## Upload

Staging first: `mi-pwa-v1.5.0-staging.zip` into `staging/`. Once it looks right on the phone: `mi-pwa-v1.5.0.zip` into the root, with the after-upload checks in `release-v1.0.0.md`. The old icon files on the server (`icons/icon-192.png`, `icons/icon-512.png`, `icons/maskable-512.png`, `icons/apple-touch-icon.png`) are no longer used and can be deleted after production is checked.

## Results (to fill in)

- [ ] Staging on the phone: new icon in the browser tab and, after re-adding, on the Home Screen; the splash holds about 3.7 s, then hands off; a tap skips.
- [ ] Production: the v1.0.0 after-upload checks.
