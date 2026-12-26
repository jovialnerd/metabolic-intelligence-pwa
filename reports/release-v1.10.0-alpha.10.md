# Release v1.10.0-alpha.10 (staging only)

Date: 2026-12-12. Production stays on v1.8.0. Android app unchanged (1.0.2, GitHub run 4).

## Spike result so far (Android, alpha.9)

| Measure | Android phone | Mark |
| --- | --- | --- |
| Detector | MediaPipe on the GPU | GPU wanted |
| Model load | 215 ms | fast |
| First face | 233 ms | fast |
| Per frame | 37 ms | under 60 ms |
| Camera | 960 × 1280 | enough for the 512 × 512 crop |
| Offline (airplane mode) | works | must work |
| Backup photo tick box | shown, unticked, counts 1 photo | as designed |

Android passes. The iPhone run is still to come, on this build.

## What changed

- **Skin check, "Offline copy" line:** on Android it said "not yet: open once online" although the
  model was saved and the check worked offline. The lookup behind the line now ignores the Vary
  header that some hosts send, as the service worker's own lookup does. The line is also checked
  again whenever Spike measures is opened. A new end-to-end test stores a copy that varies on a
  header: without the fix it fails, with it it passes.
- **Data & backup:** the "Restore file" button's label sat at the top of the button. It is now
  centred, level with "Export .json". This was older than the Skin check.

## Gates

| Gate | Result |
| --- | --- |
| Typecheck | pass |
| Vitest | 346 pass, 10 skipped |
| Playwright, Chromium (Pixel 7), 3 workers | 176 pass (new: the offline line with a Vary header) |
| Bundle budget | shell JS 149.4 KB gz of 150 |
| CSS budget | 14.7 KB gz of 15 |
| Lighthouse CI, 3 runs | assertions passed |

## Upload

1. `release/mi-pwa-v1.10.0-alpha.10-staging.zip` into `/staging/`: folder 1 first, then folder 2.
   The face model in it is the same file already on the server.
2. On each phone, tap **Update**. Settings › App version then shows 1.10.0-alpha.10 · staging.
3. Android: open Skin check › Spike measures. "Offline copy" should now read "model saved on this phone".
4. iPhone: run the spike checklist from the alpha.8 notes.
