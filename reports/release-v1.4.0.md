# Release v1.4.0 (opening splash: “Your Biology, Decoded.”)

Replaces v1.3.1, which was packaged but not uploaded. Data pack: v08. Personal data: no change. Today itself is unchanged.

## What changed

- **Opening splash** when the app opens on Today, after the design reference `your_biology_decoded_splash_prototype.html`, in the app's own colours (deep navy, sea cyan, gold):
  - 0–0.8 s: two organic strands, cyan and gold, drift like a double helix; from 0.35 s they morph into one crisp geometric waveform with calibration ticks.
  - 0.8 s: harmonic lock, a cyan pulse ring and a gold one 120 ms later (the double “heartbeat”); the words sharpen in from a blur.
  - 0.8–2.2 s: the locked waveform breathes while you read.
  - 2.2–2.85 s: hand-off. The words dissolve, the waveform glides up into Today's header and the splash fades; Today, rendered underneath all along, settles 14 px into place.
  - A tap or any key skips straight to the hand-off. “Tap to skip” sits at the bottom.
- **Contextual words, from what the app knows this morning,** never invented numbers. Eyebrow and line under the title follow, in order: first visit (WELCOME, until a name is set), an Easy-day verdict, match day (with or without a verdict), a green verdict (READY TO TRAIN, or REST DAY on a rest day), an amber verdict (GO STEADY), a weekly review waiting on Sunday or Monday, then GOOD MORNING / AFTERNOON / EVENING with your Profile name. The prototype's sample telemetry (readiness index, ketones, glucose, “longevity pace”, autophagy) is not shown: the app has no measurement behind it.
- **When it plays:** once per app session (closing and reopening plays it again; a reload does not), only when the app opens on Today (not on a deep link), never when the phone asks for reduced motion.
- **Today › Data › Opening animation:** turn it off on this device, or Play it now.
- **Status bar and launch colour:** the browser theme colour turns navy while the splash shows; the installed app's launch colour (manifest `background_color`) is now navy #0B1626, so an Android launch goes navy → splash → Today without a flash of sand.
- **No vibration:** browsers block vibration until the person has tapped, and iPhone does not support it, so the “haptic” double tap is visual only (the two pulse rings).

## Gates

| Gate | Result |
|---|---|
| Typecheck | pass |
| Vitest | 206 pass (8 new: timeline, words for each state, when it plays) |
| Playwright, Chromium, Pixel 7 size | 71 pass (4 new in `e2e/splash.spec.ts`: plays and hands off to a usable Today; tap skips and a reload does not replay; your name, Play it now, turned off; not on a deep link or with reduced motion). Other tests run with reduced motion, so they start on Today at once. |
| Accessibility | axe-core 4.14: no serious or critical issues, also with the splash on screen (it is `aria-hidden`; text contrast on navy 5.6:1 or more) |
| Lighthouse CI (3 runs, best run), splash playing | performance 87 (runs 84, 87, 82); accessibility 100; best practices 100; SEO 100; CLS 0.01 |
| Lighthouse, same build with reduced motion (no splash) | performance 89 (runs 89, 89, 89) |
| Bundle budget (gzip) | shell JS 138.3 KB of 150, CSS 9.0 of 15, others unchanged |

The splash costs about 2–5 Lighthouse points: Speed Index roughly doubles (about 2.5 s → 5 s) because the screen keeps changing for 2.85 s by design, and Total Blocking Time rises by about 30–60 ms for the waveform frames. The glow is drawn as faint wide strokes rather than canvas shadow blur, which cut the blocking time by about a third.

## Upload

Staging first: `mi-pwa-v1.4.0-staging.zip` into `staging/`. Once it looks right on the phone: `mi-pwa-v1.4.0.zip` into the root, with the after-upload checks in `release-v1.0.0.md`. An installed app picks up the new launch colour the next time the phone refreshes its install (Android), or on a reinstall.

## Results (to fill in)

- [ ] Staging on the phone: close the app fully, reopen: the splash plays with your name, hands off to Today; a tap skips; Data › Opening animation turns it off and Play it now replays it.
- [ ] Production: the v1.0.0 after-upload checks.
