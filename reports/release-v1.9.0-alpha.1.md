# Release v1.9.0-alpha.1 (staging only): Android app link for the Health Connect spike

Phase 1 of the Health Connect plan. Staging only: production stays on v1.8.0 until the spike is done.

## What changed

- `src/app/shell.ts`: listens for the Android app's first message (it carries a MessagePort),
  accepts only this site's origin or the Android app's, and speaks protocol v1 (hello, ping,
  status, requestPermissions). Started on the first line of `main.tsx`.
- Today › Settings: an **Android app** card, shown only once the Android app has connected.
  Version, Health Connect state, data types allowed, and buttons to test the link, refresh and
  ask for access. Nothing changes in a browser tab or on an iPhone.
- No data is read, written or sent: the link carries status only.
- `android/`: the spike app (Kotlin), built by `.github/workflows/android-spike.yml` on the
  `android-spike` branch. No internet permission; the probe shows counts, codes and metadata,
  never measured values.

## Gates (localhost)

| Gate | Result |
| --- | --- |
| Typecheck | pass |
| Vitest | 249 pass, 10 skipped (6 new in `tests/unit/shell.test.ts`) |
| Playwright, Chromium at Pixel 7 size, 4 workers | 140 pass (4 new in `e2e/shell.spec.ts`, axe light and dark on the card) |
| Lighthouse CI, 7 runs | performance 93–96, accessibility 100, best practices 100, CLS 0–0.002 |
| Bundle | shell 147.9 KB gz of 150, CSS 13.1 of 15 |

The Android app itself is not built here: this workspace cannot reach Google's Android servers.
GitHub Actions builds it.

## Before the phone test

1. Upload `release/site-root/.well-known/assetlinks.json` to the **root** of the site, so it
   opens at `https://<site>/.well-known/assetlinks.json` as JSON with no redirect. It names the
   spike app `com.intelisoftconsulting.mi.spike` and its certificate
   `4A:A0:7D:1A:4A:D9:0B:98:1C:3E:B9:64:26:B1:69:7D:98:92:07:7E:42:73:CA:0F:82:69:C7:CC:36:3B:EF:EF`.
2. Upload `release/mi-pwa-v1.9.0-alpha.1-staging.zip` to `/staging/`, folder 1 first, then folder 2.
3. Add the four signing secrets from `private/github-secrets.txt` to the repository, then push
   the `android-spike` branch. Download the APK from the run's artifacts and install it.

## Phone checklist

- [ ] Staging in Chrome: Settings shows no Android app card; everything else as in v1.8.0.
- [ ] MI spike › **Check Health Connect**: version, features (history, background).
- [ ] **Grant read access**: Health Connect's permission screen opens for a sideloaded app.
- [ ] **Probe the data**: per type, which app wrote how many records, codes and metadata.
- [ ] **Open the web app**: staging opens full screen, no address bar; your staging data is there.
- [ ] Settings › **Android app** card: Connected; **Test the link** answers in a few ms.
- [ ] **Ask for access** from the web app (experiment: Android may block it while Chrome is in front).
- [ ] Screenshot the spike's log after each step.
