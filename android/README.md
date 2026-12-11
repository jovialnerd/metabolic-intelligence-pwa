# Health Connect spike (Phase 1)

A throwaway Android app that answers the Phase 1 questions of the Health Connect plan before any
production code is written:

1. Does Health Connect's permission screen open for an app installed outside Google Play?
2. What do Polar Flow and Withings actually write (codes, metadata, time zones)? This fills the
   remaining gaps in the data dictionary.
3. Does the web app, opened as a Trusted Web Activity (TWA), see the data already stored in
   Chrome?
4. Can the web app and this app talk over Chrome's postMessage channel?

The app has no internet permission and never writes to Health Connect. The probe shows record
counts, codes and metadata, never measured values.

## Build

GitHub Actions builds it on every push to the `android-spike` branch
(`.github/workflows/android-spike.yml`). The APK is an artifact of the run, and
`android/build-report/last-build.txt` records the result and the signing certificate.

The signing key comes from four repository secrets (`MI_KEYSTORE_B64`, `MI_KEYSTORE_PASSWORD`,
`MI_KEY_ALIAS`, `MI_KEY_PASSWORD`). The key itself is kept outside git, in `private/`. Without the
secrets the build still works, with a one-off key that cannot pass the TWA check (test 3).

The site the app opens is `miSiteOrigin` in `gradle.properties`, and the path is `miLaunchPath`
(`/staging/`).

Local build, with Android Studio or the Android SDK installed:

```
cd android
gradle assembleDebug -PmiSiteOrigin=https://your-site
```

## The site file

Chrome only trusts the app once the site names it. Upload `.well-known/assetlinks.json`
(prepared in `release/site-root/`) to the **root** of the site, so that it is served at
`https://your-site/.well-known/assetlinks.json` as JSON, with no redirect.

## On the phone

1. Install the APK (allow installs from your browser or file manager when Android asks).
2. Open **MI spike** and tap the four buttons in order:
   1. **Check Health Connect**: version and features.
   2. **Grant read access**: Health Connect's own permission screen should open. Allow all.
   3. **Probe the data**: per type, which app wrote how many records, with their codes and
      metadata.
   4. **Open the web app**: opens the site's `/staging/` full screen. Your staging data should be
      there, with no address bar. Settings › This device shows **Android app: connected** once
      the channel works.
3. Screenshot the log after each step and send the screenshots.
