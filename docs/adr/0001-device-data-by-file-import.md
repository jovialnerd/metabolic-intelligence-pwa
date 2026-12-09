# ADR 0001: Device data comes in by file import, not through Apple Health or Health Connect

- Status: accepted
- Date: 2026-12-09

## Context

- The app is a static PWA served from a subdomain. All personal data stays on the phone (IndexedDB); there is no backend.
- Apple Health (HealthKit) and Android Health Connect are on-device stores that only native apps can read. Neither has a web API, so a PWA cannot read them, installed or not.
- The hubs carry only generic signals. Withings does not send bone mass, muscle mass, hydration, visceral fat, pulse wave velocity or vascular age to Apple Health, and Health Connect has no types for most of these. Polar sends neither HRV nor Nightly Recharge to either hub; its resting heart rate, VO2 max and weight in Health Connect come from profile settings, not measurements.
- Withings accounts created on or after 13 Oct 2026 need a paid Withings+ membership to sync to Apple Health or Health Connect, and on Withings' free API plan. Manual export stays free.
- The vendor cloud APIs (Withings Public API, Polar AccessLink) need an OAuth client secret, which a static PWA cannot hold, so they would need a server.

## Decision

Vendor file exports, imported in the app (Markers › Inputs › Import a file), are the main path for device data. No native wrapper, no server and no aggregator service.

Both layouts were confirmed against real exports on 2026-12-09:

| Source | Export | Read by the importer |
|---|---|---|
| Withings app or web dashboard, "Export All Health Data" | ZIP of CSV files | `weight.csv` (weight, fat, bone and muscle mass, hydration; body fat % derived as fat ÷ weight), `other.csv` (visceral fat, extracellular and intracellular water, BMR, metabolic age, vascular age, nerve-health scores, segmental muscle and fat), `pwv.csv`, `bp.csv` (readings, and the scale's standing heart rate on rows with no pressure), `height.csv` |
| Polar account export (account.polar.com) | ZIP of JSON files | `nightly_recovery` (Nightly Recharge: overnight RMSSD, mean beat interval → heart rate, mean breath interval → breathing rate, ANS charge, status), `sleep_result` (sleep time, stages, efficiency, continuity), `sleep_score`, fitness, orthostatic and jump tests, `training-session` files (workout summaries) |

Polar's support page says its export leaves out data derived by its algorithms, such as activity and sleep; the real export (exportVersion 2.7) does include Nightly Recharge, sleep results and sleep scores.

The export is a monthly or occasional catch-up. Day to day, the morning numbers come in by hand (Today › Morning check-in) or as a custom CSV made from the `polar_daily.csv` template (Markers › Import a file). Values read off the Polar app are stored as Polar's readings for that morning, so a later export import treats the same night as the same reading (within each metric's step: 1 bpm, 0.1 ANS charge, 1 minute of sleep) and skips it; a real difference is held for the user to decide.

Left out on purpose, and listed on the Check step: raw sensor samples (Withings `raw_*`, Polar 24/7 heart rate and beat-to-beat samples), ECG waveforms, minute-level activity and steps, Withings sleep (Polar is the sleep source), account details.

## Consequences

- Each importer reads only the archive's index and the entries it needs, so Polar's export (331 MB zipped, 4.4 GB unpacked) is never unpacked whole. Parsing runs in a Web Worker.
- Measured on the development PC: Withings 1,337 values in under 0.1 s; Polar 17,069 values and two years of workouts (689) in 3.5 s, all 2,800 workouts in 14 s. Phones will be slower, so the first import defaults to two years of workouts and later imports start a week before the newest stored workout.
- The importer tests use synthetic files with the real names, headers and keys; real files stay out of the repo. `tests/real/` runs the importers over real exports on a local machine when their paths are given, and is skipped otherwise.
- The Withings+ change does not affect this path.
- Polar sport names are not in the export: workouts are stored as `polar:<sport id>` until sports are named in the app.
- Parked, to revisit if file imports prove too much:
  - an importer for Apple Health's "Export All Health Data" archive;
  - on Android, a share target so a CSV from a Health Connect exporter app can be shared into the app;
  - a Capacitor wrapper with a HealthKit / Health Connect plugin (two signed native apps, still only the hub subset);
  - Polar AccessLink through a small server function.

## Sources

- Withings data export: https://support.withings.com/hc/en-us/articles/360001391287-Privacy-How-can-I-export-my-data
- Withings and Apple Health: https://support.withings.com/hc/en-us/articles/203934573-Partner-Apps-What-is-Apple-Health
- Withings+ FAQ (export without membership): https://www.withings.com/eu/en/landing/withings-plus
- Withings+ for new accounts: https://tryterra.co/blog/withings-apple-health-sync-subscription-new-accounts
- Polar data download (its note on derived data is out of date): https://support.polar.com/en/how-to-download-all-your-data-from-polar-flow
- Polar Flow and Health Connect: https://support.polar.com/en/flow-app-health-connect
- Polar Flow and Apple Health: https://support.polar.com/en/support/connecting_polar_flow_with_apple_health
- Health Connect data types: https://support.google.com/android/answer/13770320
- Mobile-only sources have no web API: https://docs.tryterra.co/faq/help-topics/data-api-sdk/mobile-sdk-setup-permissions-and-crashes/mobile-only-sources-need-sdk-not-web-or-rest
- Polar AccessLink: https://www.polar.com/accesslink-api/
