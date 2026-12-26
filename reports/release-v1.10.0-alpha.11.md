# Release v1.10.0-alpha.11 (staging only)

Date: 2026-12-12. Production stays on v1.8.0. Android app unchanged (1.0.2, GitHub run 4).

## Spike result so far (alpha.10)

| Measure | Android | iPhone | Mark |
| --- | --- | --- | --- |
| Detector | MediaPipe, GPU | MediaPipe, GPU | GPU wanted |
| Model load | 215 ms | 2,199 ms | a few seconds at most |
| First face | 233 ms | 15,566 ms | see below |
| Per frame | 37 ms | 70 ms | under about 60 ms |
| Camera | 960 × 1280 | 960 × 1280 | enough for a 512 × 512 crop |
| Offline | works, model saved | model saved | must work |

Android passes. On the iPhone two numbers need a second look. The panel measured them badly:

- "First face" counted from the camera's first frame to the first face found, so it included any time
  the face was out of the frame. It also included the first detection calls, which on Safari may
  compile the GPU programs and take seconds.
- "Per frame" was the mean of every detection call, the slow first calls included. A few seconds of
  warm-up spread over a few hundred frames adds tens of milliseconds to that mean.

So the iPhone may be as smooth as the Android once it has warmed up, or it may not. alpha.11 measures
the two apart.

## What changed

- **Spike measures, measured apart:**
  - **First detection:** how long the very first detection call took (the warm-up).
  - **Face found after:** from the camera's first frame to the first face found.
  - **Per frame, typical:** the median detection time over the last 60 frames with a face. The
    first frame with a face is left out, since the landmark model first runs there.
  - **Slowest recent frame:** the slowest of those 60.
  - **Whole frame, typical:** the median of all the work on a frame (detection, light, sharpness).
  - The numbers are taken again at the moment the photo is taken, so they are never stale.
- **While the detector warms up,** the camera says "Getting the face detector ready…" (any detection
  call over 400 ms), instead of "Show your whole face inside the oval".

## Gates

| Gate | Result |
| --- | --- |
| Typecheck | pass |
| Vitest | 347 pass, 10 skipped (new: median) |
| Playwright, Chromium (Pixel 7), 3 workers | 177 pass (new: a slow-start detector shows "Getting the face detector ready…", and its warm-up stays out of the typical time) |
| Bundle budget | shell JS 149.4 KB gz of 150 |
| CSS budget | 14.7 KB gz of 15 |
| Lighthouse CI, 3 runs | assertions passed |

## Upload

1. `release/mi-pwa-v1.10.0-alpha.11-staging.zip` into `/staging/`: folder 1 first, then folder 2.
2. On the iPhone, check Settings › App version reads 1.10.0-alpha.11 · staging (Today's bell, or
   close and reopen the app, if it does not yet).

## iPhone re-run

1. Close the app fully, then open it. This makes the next start a cold one, as it is each week.
2. Markers › Bio-age › Skin check. Hold your face in the oval first, then tap Start camera.
3. Let the photo take itself, keep it, open Spike measures and take a screenshot.
4. Tap Start camera again straight away and do the same: a warm start.
5. Delete the test checks.

**Spike gate for the iPhone:** "Per frame, typical" under about 60 ms. A long first detection is
acceptable if the camera says "Getting the face detector ready…" while it lasts.
