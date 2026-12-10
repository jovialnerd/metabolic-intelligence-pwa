# Metabolic Intelligence PWA

A daily wellbeing dashboard for a competitive 55+ indoor beach-volleyball player: markers, supplement stack, training and recovery, built on the MetabolicMarkers & Superfoods/Supplements workbook.

- **Offline-first.** Installs to the Home Screen and opens with no network.
- **Your data stays on the phone.** No accounts, no server database, no analytics. Personal logs live in IndexedDB on the device, with JSON backup and restore.
- **Evidence comes as an immutable data pack.** Each workbook version (v08, v09…) becomes one versioned JSON file, loaded into its own read-only database. A new pack never touches your personal data.

Design reference: the Claude Design canvas *Metabolic Intelligence PWA — UI Mockups & Workflow* (screens, Inputs hub, Import CSV flow, Sources board, Architecture board).

## Stack

| Concern | Choice |
|---|---|
| Build | Vite 8, TypeScript 7 |
| UI | Preact 11 with signals |
| Offline | vite-plugin-pwa 2 (Workbox 7, `injectManifest`), custom `src/sw.ts` |
| Storage | Dexie 4.4 over IndexedDB; dexie-export-import for backup |
| Validation | Valibot |
| Tests | Vitest 5 + fake-indexeddb (unit), Playwright (Chromium and WebKit) |
| Fonts | Inter and Space Grotesk, self-hosted (Fontsource), so they work offline |

## Getting started (Windows, macOS or Linux)

Needs Node.js 22 or newer.

```bash
npm install
npm run dev          # http://localhost:5173, no service worker in dev
```

To try the real offline app on your computer:

```bash
npm run build
npm run preview      # http://localhost:4173, service worker on
```

Localhost counts as a secure context, so install, offline mode and storage all work there without HTTPS.

## Checks

```bash
npm run typecheck
npm test                    # unit tests
npm run e2e                 # browser tests against the preview build
npm run budget              # gzip sizes of the built shell, worker, CSS, data pack and service worker
npm run lighthouse          # Lighthouse CI on dist/ (performance, accessibility, best practices)
npm run verify              # typecheck, unit tests, build, budget and browser tests
```

The browser tests include an axe-core accessibility check of every screen (WCAG 2.1 A and AA; no serious or critical issues allowed). The first browser run needs `npx playwright install chromium webkit`. If Playwright's browsers can't be downloaded, set `PW_CHANNEL=chrome` to use an installed Google Chrome (Chromium tests only).

GitHub Actions runs the same checks on every push and pull request (`.github/workflows/ci.yml`). CI never deploys.

## Project layout

```
src/
  main.tsx              entry: fonts, styles, router, install watch, service worker
  sw.ts                 service worker: precache, offline navigation, update on request
  app/                  shell, hash router, service-worker registration, install prompt
  data/                 Dexie databases, data-pack types and loader, version.json check, storage persistence
  engine/               stack totals, PhenoAge, KDM, unit conversions
  import/               file import: ZIP/CSV readers, Withings, Polar, morning CSV and old-dashboard adapters, pipeline, worker
  legacy/               old-dashboard snapshots: literal parser (never runs scripts), v08 mapping
  stack/                active stack, dose windows, limit flags, protocol audit, timing rules
  today/                readiness rule
  metrics/              metric registry
  screens/              Today, check-in, Data & backup, Stack (builder, timing, audit, change a dose), Markers, Import
  ui/                   icons
public/
  data/pack.json        pointer to the current data pack (written by the data-pack skill)
  icons/                app icons
  .htaccess             optional server rules (see Hosting)
scripts/release.mjs     packages dist/ into a two-batch upload zip
tools/build-datapack.mjs  workbook → data pack converter (tools/lib/xlsx-read.mjs reads .xlsx)
schema/                 JSON schema of the data pack
reports/                data-pack build reports
docs/adr/               architecture decision records
tests/unit/             Vitest
tests/real/             importers over real exports (local only, skipped without paths)
e2e/                    Playwright
```

## Two databases

| Database | Contents | Changes when |
|---|---|---|
| `mi-pack-vNN` | the evidence data pack: ingredients, composition, categories, graded rows, ledger, limits | a new pack version is released; replaced whole |
| `mi-personal` | check-ins, marker logs, sessions, nutrition, stack history, dose log, import batches | you add or import data; never touched by a pack |

Schema changes to `mi-personal` add a new `db.version(n)` block in `src/data/db.ts`; old blocks are never edited.

## Hosting

The app is static files on an existing subdomain. It is built not to depend on server configuration:

- the service worker is registered with `updateViaCache: 'none'`, so a new `sw.js` is always picked up;
- `data/version.json` is fetched with `cache: 'no-store'` and never precached;
- the manifest is `manifest.json`, which any server sends as JSON;
- the Content-Security-Policy is a `<meta>` tag in `index.html`;
- routing uses `#/tab` URLs, so no rewrite rules are needed.

`public/.htaccess` adds HTTPS redirect and cache headers if the server is Apache or LiteSpeed; nothing breaks if it is ignored. **The subdomain must serve HTTPS**: service workers and installing need it.

## Releasing (manual upload)

```bash
npm run verify
npm run release      # release/mi-pwa-v<version>.zip
```

The zip holds `1-upload-first/`, `2-upload-last/` and `UPLOAD.md`. Upload folder 1, then folder 2, over SFTP or FTPS, so a phone never gets a service worker that points at files not yet on the server. Keep every zip: rolling back means uploading the previous one the same way. The full checklist is the **mi-release-verify** skill.

### Staging

```bash
npm run build:staging
npm run release      # release/mi-pwa-v<version>-staging.zip
```

Staging is uploaded into the `staging/` folder of the same subdomain and opened at `/staging/`. It has its own service-worker scope, its own database and cache names (`mi-staging-*`) and installs as a separate app, so it cannot read or change your real data. The production service worker ignores `/staging/`.

## Data packs

A data pack is the workbook turned into one JSON file, built with the **mi-datapack-release** skill:

```bash
npm run datapack -- --workbook "C:\Users\<you>\Documents\Claude\TrainingProtocol\MetabolicMarkers_and_SuperFoodsSupplements_v08.xlsx"
```

`tools/build-datapack.mjs` reads the values Excel last calculated (it never writes to the workbook; if a formula has no saved value it asks you to open and save the file in Excel), then checks:

- every sheet and header it needs, every ID and name, verdicts, grades, tiers and NSF statuses;
- the ≥5 qualifying 2024–26 sources rule for every Keep / Keep, fix dose / Conditional ingredient;
- the stack flags against verdict and NSF status, and **every stack total recomputed from composition × dose against Excel's own totals** (core and full, with and without the NSF gate);
- the JSON schema in `schema/datapack.schema.json`.

On success it writes `public/data/datapack-vNN.json`, the pointer `public/data/pack.json` and a report in `reports/datapack-vNN.md`; on any error it writes only the report. Packs are immutable: never edit a published one, build vNN+1 instead. The build is deterministic: the same workbook always gives the same file.

The app ships the pack named in `pack.json`, verifies its SHA-256 and loads it once into its own database (`mi-pack-vNN`); older pack databases are then removed. The personal database is never touched.

## Calculations (`src/engine`)

| Module | What it does | Checked against |
|---|---|---|
| `stack.ts` | daily nutrient totals for any stack (composition × grams), % Daily Value, UL status (Within / Near ≥80 % / Above, diet added when the UL covers total intake) | Excel's Stack Totals & Limits: all totals and statuses, all four stacks |
| `phenoage.ts` | PhenoAge (Levine et al. 2018, doi:10.18632/aging.101414) in the paper's units; counts as measured only when all nine markers are routine lab values from one blood draw | the paper's Table 1 units and weights; the old dashboard's result, which used the wrong units (59.1 vs 56.5 for the same inputs) |
| `kdm.ts` | KDM biological age (Klemera & Doubal 2006, doi:10.1016/j.mad.2005.10.004), parameters passed in | the old dashboard's result (56.2). Its parameter set has no traceable source, so it is marked `validated: false` and not shown in the app |
| `units.ts` | lab unit conversions (albumin, creatinine, glucose, CRP, BUN) | |

## Device data (Withings, Polar)

Device data comes in as the vendors' own export files: Markers › Inputs › Import a file takes the Withings ZIP (or one Withings CSV) and the Polar account-export ZIP. Each morning, Polar's Nightly Recharge and sleep numbers and a readiness score can be typed (Today › Morning check-in) or imported as a CSV made from the `polar_daily.csv` template, which the Import screen downloads. The app does not read Apple Health or Health Connect: a web app cannot, and the hubs drop most of the measures this app uses. Details: [ADR 0001](docs/adr/0001-device-data-by-file-import.md).

| Piece | Where |
|---|---|
| Metric ids, canonical units, conversions, plausible ranges | `src/metrics/registry.ts` |
| ZIP index and entry reader, CSV parser | `src/import/zip.ts`, `src/import/csv.ts` |
| Source adapters (recognise, summarise, parse) | `src/import/sources/` |
| Shared pipeline: duplicates skipped, changed and out-of-range values held, one batch per import, Undo | `src/import/pipeline.ts` |
| Parsing off the main thread | `src/import/parse.worker.ts`, `src/import/run.ts` |
| Morning check-in: fields, template, form | `src/import/morning.ts`, `src/import/sources/morning.ts`, `src/screens/CheckIn.tsx` |
| Screens | `src/screens/Import.tsx`, `src/screens/CheckIn.tsx` |

To check the importers against real exports on your own machine (counts only are printed; the files stay where they are):

```
MI_REAL_WITHINGS=/path/Withings_data.zip MI_REAL_POLAR=/path/Polar-data.zip npx vitest run tests/real
```

## Health information

Flags and comparisons in this app are points to discuss with a clinician, not medical advice.

## Markers (v0.4)

| Piece | Where |
|---|---|
| Lab, DEXA and diet metrics, cited unit conversions | `src/metrics/labs.ts` |
| KDM engine and the CALERIE men's parameters | `src/engine/kdm.ts`, `docs/research/kdm-parameters.md` |
| PhenoAge and KDM unlock rules (one real draw) | `src/markers/bioage.ts` |
| Dashboard values as undated rows | `src/legacy/values.ts`, `src/markers/dates.ts` |
| Usual diet, input status, flags, cell systems | `src/markers/` |
| labs.csv, dexa.csv, nutrition.csv | `src/import/sources/labs.ts`, `src/import/sources/wide.ts`, `src/import/templates.ts` |
| Screens | `src/screens/Markers.tsx`, `Systems.tsx`, `BioAge.tsx`, `Inputs.tsx`, `Profile.tsx`, `EntryForm.tsx` |

## Train and Library (v0.5)

| Piece | Where |
|---|---|
| Day types, match-day plan, caffeine limits, field-test baselines | `src/train/plan.ts` |
| Week, match, recovery and caffeine settings | `src/train/store.ts` |
| Field-test metrics | `src/metrics/labs.ts` (FIELD_DEFS) |
| Screens | `src/screens/Train.tsx`, `src/screens/Library.tsx`, Today plan line in `src/screens/TodayCards.tsx` |

## Insights and release checks (v0.6)

| Piece | Where |
|---|---|
| Weekly review (12 pillars, KPIs, trend chart, bio-age status, marker coverage) | `src/screens/Insights.tsx`, `src/markers/coverage.ts` |
| Network of 20 cell systems, links from the BioAge dashboard's snapshot | `src/markers/network.ts` |
| Stack items whose ingredient left the data pack | `src/stack/active.ts` (`missingFromPack`), Stack builder |
| Typed entries with Undo | `TypedEntries` in `src/screens/Data.tsx`; Undo beside field tests and recovery logs |
| Bundle budget | `scripts/budget.mjs` |
| Lighthouse CI budgets | `lighthouserc.json` |
| Accessibility on every screen | `e2e/a11y.spec.ts` |

Insights is the sixth tab on screens 1024 px wide or more (a tablet in landscape, a laptop); on a phone it stays out of the tab bar and opens from the Weekly review card on Today.

## Look and Today (v0.7)

| Piece | Where |
|---|---|
| Palette B "Coastal" (design board 29) as CSS tokens; text pairs pass 4.5:1 | `src/styles.css` (`:root`) |
| Greeting, welcome line, readiness hero, feeling, this week's momentum, dose windows | `src/screens/TodayCards.tsx`, `src/screens/Today.tsx` |
| Greeting and welcome wording (follows the readiness rule, nothing more) | `src/today/greeting.ts` |
| This week's counts and the one win the data supports | `src/today/week.ts` |
| "What should I call you?" | Markers › Profile, stored with the profile on the phone |
| Shared reads for screens that show the same rows | `shared()` in `src/data/settings.ts` |

Today paints with this morning's result remembered on the phone (localStorage, this app only) and then reads the stored rows, which always win. The feeling you pick is kept for the day on the phone and is not part of the readiness rule.

## Warm look across the app (v0.8)

| Piece | Where |
|---|---|
| Warm white ground, cards with a soft shadow, gold pills, an orange-to-coral gradient for main actions, tinted active tab | `src/styles.css` (`:root` and the v0.8 block at the end) |
| Today: date pill, photo or initial, "Welcome back", readiness gauge, check-in button, baseline progress, tiles with coloured icons, body card, daily line | `src/screens/TodayCards.tsx` |
| Words (greeting, welcome line by verdict and day type, daily line, check-in scales in words) | `src/today/greeting.ts` |
| Profile photo (centre crop, 160 px JPEG, kept on the phone) | `src/markers/photo.ts`, Markers › Profile |

Main buttons use dark text on the gradient: white on that orange measures about 2.3:1, below the 4.5:1 the app keeps for text. Icons are drawn, not emoji, so they follow the palette and look the same on iPhone and Android.

