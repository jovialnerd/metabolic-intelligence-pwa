# Release v1.9.0-alpha.2 (staging only)

Date: 2026-12-11. Production stays on v1.8.0.

## What changed

- **Android app link.** The web app now accepts the Android app's messages when they come from
  `android-app://<this site's host>`. On the phone, Chrome sent the spike's first message from
  `android-app://pwastaging.intelisoftconsulting.com`. Chrome uses the site's host only after it has
  checked the app against `/.well-known/assetlinks.json` (use_as_origin). v1.9.0-alpha.1 expected
  the app's package name there, so it refused the link.
- **Tighter check.** A package name is no longer accepted at all: any app can take one. Only this
  site's own origin and `android-app://<this site's host>` are trusted.
- Unit tests and the browser tests now send the app's messages from `android-app://<host>`, and check
  that a package-name origin is refused.

No data-related change: no database, import, engine or screen other than the Android card.

## Gates

| Gate | Result |
| --- | --- |
| Typecheck | pass |
| Vitest | 249 pass, 10 skipped |
| Playwright, Chromium (Pixel 7), 4 workers | 139 pass, 1 fail: the opening-splash timing test, which then passed on its own (8 of 8 with the bridge tests). A timing flake on a 2-core machine, not a change in this release |
| Bundle budget | shell JS 147.8 KB gz of 150; CSS 13.1 of 15; service worker 5.9 of 10 |
| Lighthouse CI, 3 runs | assertions passed; accessibility 100, best practices 100, CLS 0 to 0.002; performance 83 to 91 (best run counts) |

The browser tests and Lighthouse ran in the cloud workspace with its installed Google Chrome
(`PW_CHANNEL=chrome`), because Playwright's own browser could not be downloaded in the VM.

## Upload

`release/mi-pwa-v1.9.0-alpha.2-staging.zip` into `/staging/` on pwastaging.intelisoftconsulting.com:
folder 1 first, then folder 2. Nothing else changes: the site file and the Android app stay as they are.

## Phone checklist

- [ ] Staging in Chrome: Data › About shows 1.9.0-alpha.2 after the update prompt.
- [ ] MI spike › **Open the web app**: full screen, no address bar.
- [x] Settings › **Android app** card: Connected, Android app 0.1.0, Health Connect ready, 21 of 21 data types (2026-12-11).
- [x] **Test the link**: ping answered with pong over the channel.
- [x] **Ask for access**: with Steps turned off in Health Connect, the button in the web app opened Health Connect's own permission screen over Chrome, listing only Steps (2026-12-11). With everything allowed, it answers at once with no screen.
- [ ] Screenshot the card and the spike's log.

## Seen in the spike's log (2026-12-11)

- `use_as_origin for https://pwastaging.intelisoftconsulting.com verified: true`.
- The app's first `hello` failed (postMessage result -3) because it went out before Chrome had finished
  that check; a second channel opened right after it and the `hello` went through. Phase 1: send only
  after the check succeeds.
