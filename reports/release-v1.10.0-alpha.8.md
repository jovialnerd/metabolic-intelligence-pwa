# Release v1.10.0-alpha.8 (staging only)

Date: 2026-12-12. Production stays on v1.8.0. Android app unchanged (1.0.2, GitHub run 4).

## Why

Skin age for Bio-age, after the doc "Skin Age for Bio-age: feasibility and strategy". All five
decisions were ticked as recommended: no age number until Phase 4 passes its gate; face crops stay
on the phone and out of the backup unless ticked in; one check a week at a fixed time and place; the
profile selfie later; sleep as context only. This build is the spike plus Phase 1: capture, protocol
and baseline. It measures nothing on the skin yet and shows no score or age.

## What changed

- **Markers › Bio-age › Skin check** (staging builds only; the production build has no entry).
  - **Protocol card:** same place, time and light each week; glasses off, no cream; phone at eye level.
  - **Live camera** (front camera, mirrored on screen only) with an oval and six gates, each in words:
    face found; distance (eye span 28–42% of the frame width); head turn and tilt within 10°; neutral
    face (no smile, mouth closed, eyes open); light (left and right cheek within 15% of each other, not
    too dark or bright); sharpness. The first thing to fix shows large on the camera, and a screen
    reader hears it.
  - **The photo takes itself** once every gate holds for 12 frames in a row.
  - **Review:** the face is cut to a 512 × 512 crop with the eyes always on the same two points, so
    weeks line up. Keep it or retake.
  - **Your checks:** a thumbnail, date, light ratio, sharpness and turn for each; "Baseline: N of 3"
    (the first three checks form the baseline that later checks are compared with). Delete takes two
    taps and removes the photo too.
  - **Spike measures** (folded): detector and GPU or CPU, model load time, time to the first face,
    detection time per frame, camera resolution, and whether the model is saved for offline use.
- **Face detector:** Google's MediaPipe Face Landmarker (tasks-vision 1.4.0, Apache-2.0), run on the
  phone. Its runtime ships with the app; the model is served from the site at
  `models/face_landmarker.task`. Both are loaded only when the Skin check opens, and the service
  worker keeps them after first use for offline checks. They are not part of the app's install.
- **No outside requests.** MediaPipe 1.4.0 sends usage metrics to Google every minute. The build now
  removes that logger from the library (a 3-line patch; the build stops if the library changes), and
  the page's security policy blocks any such request as well. No image or landmark ever leaves the phone.
- **Security policy:** `'wasm-unsafe-eval'` was added to script-src, so the phone may compile
  MediaPipe's WebAssembly. It does not allow JavaScript eval.
- **Database version 2** adds two tables: skin checks and their face crops. Your existing data is
  untouched (tested on a version 1 database).
- **Backup:** photos are left out by default. When there are any, Data & backup shows "Include
  skin-check photos (N)", unticked. Restoring a file without photos now keeps the photos on this phone
  that the restored checks use. Before this fix, any restore would have deleted them; the unit test
  caught it before release.
- **Data & backup** lists "Skin checks" among your data.
- `.htaccess` (if your server reads it): `.wasm` is served as `application/wasm` and cached as an
  immutable hashed asset.

## Gates

| Gate | Result |
| --- | --- |
| Typecheck | pass |
| Vitest | 345 pass, 10 skipped (new: 15 skin tests: gates, pose, light, sharpness, crop alignment, baseline, store, database upgrade, backup with and without photos) |
| Playwright, Chromium (Pixel 7), 3 workers | 174 pass (new: the full check flow in light and dark, uneven light, dark room, camera refused, model missing, no entry on production Bio-age, accessibility of the Skin check screen) |
| Outside requests during the flow | none |
| Bundle budget | shell JS 149.4 KB gz of 150; the Skin check (MediaPipe included) is a separate 51 KB gz chunk |
| CSS budget | 14.6 KB gz of 15 |
| Lighthouse CI, 3 runs | assertions passed |

The tests use a made-up camera image and a stand-in detector, so no face photo is used. The real
detector can only be judged on your phone: that is the spike checklist below.

## Upload

1. `release/mi-pwa-v1.10.0-alpha.8-staging.zip` into `/staging/`: folder 1 first, then folder 2.
2. **The face model**, once: download `face_landmarker.task` from Google's Face Landmarker page (it is
   about 3.6 MB) and upload it to `/staging/models/face_landmarker.task`. Also put a copy in your
   project folder at `public/models/face_landmarker.task`, so later builds include it.
3. On the phone, tap **Update** under "A new version is ready". Settings › App version then shows
   1.10.0-alpha.8 · staging.

The wasm file is 14.7 MB. Some file managers limit upload size; if the upload stops, use SFTP.

## Spike checklist (Android Chrome and iPhone Safari, each installed to the Home Screen)

- [ ] Markers › Bio-age shows a "Skin check · In development" card below Vascular age. Open it.
- [ ] Start camera: the phone asks for the camera once. Allow it.
- [ ] The face is found, and the words change as you move closer, turn, smile or tilt the phone.
- [ ] With the light from one side, it says "Light uneven" and waits.
- [ ] Facing your usual window or lamp, the photo takes itself within a few seconds.
- [ ] The crop has your eyes level and in the same place each time. Retake once and compare.
- [ ] Spike measures: note the detector (GPU or CPU), model load, per-frame time and camera size.
      Under about 60 ms a frame is fine.
- [ ] Airplane mode, close and reopen the app: the Skin check still starts (model saved on this phone).
- [ ] Data & backup: "Skin checks 1" and the unticked "Include skin-check photos (1)".
- [ ] Delete the test checks if you do not want them in your baseline.

**Spike gate:** both phones pass the list, and per-frame time is fine on both. Then Phase 2 (four
skin signs and the noise from repeat captures) can start.
