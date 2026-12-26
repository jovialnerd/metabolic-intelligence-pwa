# Release v1.5.2 (icon border on Android)

Replaces v1.5.1, which was packaged but not uploaded (its border and splash notes still apply). Data pack: v08. Personal data: no change.

## What changed

- **Android icon border:** the maskable icon now has the same silver-to-cyan border, drawn as a circle for round Android icons (Pixel-style, as on your phone).
  - Where it sits: Chrome draws a maskable icon at 83 dp inside Android's 108 dp adaptive icon (Chromium, `installable_icon_fetcher.cc`: “The ideal icon size is 83dp”), and a round launcher shows a 72 dp circle of it. That circle is 72/83 = 86.7 % of the icon's width, so the ring's outer edge sits just inside it (1 % in, as on the iPhone icon) and the outer part of the image stays plain background.
  - Width: 2 px for every 180 px of what is shown, like the iPhone icon.
  - On a phone with rounded-square icons (Samsung's default) the ring would show inside the icon rather than on its edge.
- `scripts/make-icons.py` builds it; the other three icons are unchanged from v1.5.1 (pixel for pixel).

## Gates

| Gate | Result |
|---|---|
| Typecheck | pass |
| Vitest | 206 pass |
| Playwright, Chromium, Pixel 7 size | 71 pass |
| Lighthouse CI (3 runs, best run), splash playing | performance 89 (runs 89, 84, 88); accessibility 100; best practices 100; SEO 100 |
| Bundle budget (gzip) | shell JS 138.3 KB of 150, CSS 9.0 of 15, others unchanged |

## Upload

Staging first: `mi-pwa-v1.5.2-staging.zip` into `staging/`. Once it looks right on the phone: `mi-pwa-v1.5.2.zip` into the root, with the after-upload checks in `release-v1.0.0.md`.

- Android: Chrome updates an installed app's icon when it sees the changed manifest (can take up to a day, may ask to confirm). To see it at once, uninstall the app from the home screen and install it again from Chrome; your data stays with the site.
- iPhone: remove from the Home Screen and Add to Home Screen again.

## Results (to fill in)

- [ ] Staging on the phone: the round border on the Android home screen; the iPhone border after re-adding.
- [ ] Production: the v1.0.0 after-upload checks.
