# Release v1.10.0-alpha.9 (staging only)

Date: 2026-12-12. Production stays on v1.8.0. Android app unchanged (1.0.2, GitHub run 4).

## Why

A fix to alpha.8. Its Skin check refused Google's real face model and said "The face model is not on
this site yet", even with the model uploaded. The check that tells a model file from a host's "not
found" page expected the file to start with a zip header. Google's `face_landmarker.task` starts with
two padding bytes before that header. The tests in alpha.8 used a stand-in detector and never saw the
real file.

## What changed

- **Model check:** a model file is accepted when the zip header appears within its first 64 bytes,
  and refused when it is HTML or under 1 KB. There is a unit test for both, including the two-byte padding.
- **Offline copy:** the Spike measures line updates once the model has loaded, instead of only when
  the screen opens.
- **A test with the real detector:** the end-to-end suite now runs Google's model when it is in
  `public/models`. In headless Chrome it loads, runs (GPU delegate on the test machine's software graphics, 50–150 ms a frame; a phone's GPU should be faster), finds no face
  in the made-up frame and says so, and the service worker keeps the model for offline use. No
  request leaves the app's own site, and the built Skin check code holds no Google metrics address.
- **The face model is in the package** under `models/`, because it is now in your project folder.
  Your copy already on the server is the same file (SHA-256 64184e22…bc9ff), so uploading it again is harmless.

Everything else is as in alpha.8.

## Gates

| Gate | Result |
| --- | --- |
| Typecheck | pass |
| Vitest | 346 pass, 10 skipped |
| Playwright, Chromium (Pixel 7), 3 workers | 175 pass (new: the real face detector) |
| Bundle budget | shell JS 149.4 KB gz of 150 |
| CSS budget | 14.6 KB gz of 15 |
| Lighthouse CI, 3 runs | assertions passed |

## Upload

1. `release/mi-pwa-v1.10.0-alpha.9-staging.zip` into `/staging/`: folder 1 first, then folder 2.
2. On the phone, tap **Update**. Settings › App version then shows 1.10.0-alpha.9 · staging.

## Spike checklist

As in the alpha.8 notes (`reports/release-v1.10.0-alpha.8.md`), on Android Chrome and iPhone Safari.
