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
  lifestyle/            lifestyle engine ported from workbook v03, input adapter, app view, pack loader (staging only)
  stack/                active stack, v08 default windows, limit flags, protocol audit, timing rules
  today/                readiness rule
  metrics/              metric registry
  screens/              Today, check-in, Data & backup, Stack (builder, timing, audit, change a dose), Markers, Import
  ui/                   icons
staging-data/           lifestyle pack and its pointer, built into staging builds only (npm run lifestyle)
public/
  data/pack.json        pointer to the current data pack (written by the data-pack skill)
  icons/                app icons
  .htaccess             optional server rules (see Hosting)
scripts/release.mjs     packages dist/ into a two-batch upload zip
tools/build-datapack.mjs  workbook → data pack converter (tools/lib/xlsx-read.mjs reads .xlsx)
tools/build-lifestyle.mjs workbook v03 → lifestyle pack converter (tools/lib/xlsx-formulas.mjs reads formulas)
schema/                 JSON schemas of the data pack and the lifestyle pack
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
| DEXA age: the dashboard's 3-pillar heuristic, ported unchanged; unlocks on one real scan plus a height (v1.1) | `src/engine/dexa.ts`, `src/markers/bioage.ts` (dexaStatus) |
| Dashboard values as undated rows | `src/legacy/values.ts`, `src/markers/dates.ts` |
| Usual diet, input status, flags, cell systems | `src/markers/` |
| labs.csv, dexa.csv, nutrition.csv | `src/import/sources/labs.ts`, `src/import/sources/wide.ts`, `src/import/templates.ts` |
| Screens | `src/screens/Markers.tsx`, `Systems.tsx`, `BioAge.tsx`, `Inputs.tsx`, `Profile.tsx`, `EntryForm.tsx` |

## Train and Library (v0.5)

| Piece | Where |
|---|---|
| Day types, caffeine limits, field-test baselines | `src/train/plan.ts` |
| App icons from the MI artwork (`design/mi-icon-source.png`): rebuild with `python3 scripts/make-icons.py` (v1.5) | `public/icons/mi-*.png` |
| Opening splash "Your Biology, Decoded.": timeline, states from the morning's data, when it plays (v1.4) | `src/today/splash.ts`, `src/screens/Splash.tsx`, Today › Data › Opening animation |
| Guided weekly review: four steps, week navigation, reviewed weeks kept in settings (v1.3) | `src/today/review.ts`, `src/today/review-store.ts`, `src/screens/Insights.tsx` |
| Week, match days (a list; one first serve per date), today's day change, recovery and caffeine settings | `src/train/store.ts` |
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
| Greeting, welcome line, readiness hero, feeling, this week's momentum | `src/screens/TodayCards.tsx`, `src/screens/Today.tsx` |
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


## Day plans by day type and the Evening look (v1.6)

| Piece | Where |
|---|---|
| Day-plan engine: windows from wake, bedtime, the session or first serve; v08 timing per day type; your choices per day type; merges within 45 min; caffeine off within 8 h of bedtime; beetroot and caffeine off on rest days | `src/today/dayplan.ts` |
| Food targets with their sources (DOIs checked): protein per meal and day, carbs and refuelling in play, fluids, sodium | `src/today/food.ts` |
| Your imported Metabolic Intelligence dashboard's day plans, read from its snapshot; items matched to v08 | `src/legacy/dayplan.ts` |
| Plan settings (anchors, session time per weekday, rest-day eating window, dashboard items on or off, usual meals, choices per day type, today's day type) | `src/today/plan-store.ts`, kept in the personal database |
| Today plan card, Train › Match day plan | `src/screens/DayPlan.tsx` |
| Stack › Timing: Your day, By day type, Rules | `src/screens/StackTiming.tsx` |
| Session time per weekday | Train › Week |
| Evening (dark) look: tokens under `[data-theme='dark']` and `prefers-color-scheme`; Light, Dark or Auto in Today › Data | `src/styles.css` (end), `src/app/theme.ts` |

Dashboard items show only where your stack does not already cover them, in the dashboard's own windows, each tagged with its v08 grade ("not in your stack", "held out by the NSF gate") or "not in v08". The plan never shows a dashboard item's mechanism claims, only its timing notes. Auto follows the phone with CSS alone, so nothing flashes at start; Light or Dark is a device setting kept in this browser.

### One source for day types and match days (v1.6.1)

Every screen asks `dayType(date, sources)` in `src/train/plan.ts`: Today's change for the date wins, then a saved match, then the usual week. Match days are one list (`train.matches`), edited from Train › Match day or from Today's "Change day type", so a first serve set in either place is the one both show. `migrateDays()` moves v1.6.0's data (a match set on Today, Train's single match) into the list at start, and reads agree before it runs.

`e2e/regression.spec.ts` is the cross-screen regression: each data change made on one screen is checked on every screen that shows it, plus an upgrade from v1.6.0's stored data. Add a case with every data-related change.

## Today's tabs, My focus and the Health Score (v1.7)

| Piece | Where |
|---|---|
| Top tabs on Today: My focus · Health Score · Readiness · Plan · Body · Bio-age · Week (`#/today/<tab>`) | `src/screens/Today.tsx`, `src/today/focus.ts` |
| My focus: the cards you choose, in your order (`today.focus` in the settings table, so a backup carries it; a copy on the device draws them with the first frame) | `src/screens/FocusCards.tsx`, `src/today/focus.ts` |
| Edit → choose and order the cards (`#/today/focus`): tick, drag ≡ or arrow keys on it, Reset to default, Confirm | `src/screens/FocusEdit.tsx` (loaded on first use) |
| Health Score: the BioAge dashboard's Performance Impact tab from its imported snapshot, labelled as a dashboard estimate, with "As entered" and "No supplements"; a capacity's detail (`#/today/health/<n>`) | `src/screens/HealthScore.tsx` (loaded on first use) |
| The dashboard's scoring, ported line for line (20 system scores, 8 capacities) | `src/engine/capacity.ts`, `src/health/model.ts` |
| Withings-style dark look (replaces Evening; Coastal stays the light look); the dock floats as a pill in the dark look | `src/styles.css` (dark tokens and the v1.7 section) |

The Health Score shows the dashboard's own numbers and says so: its scores add points for supplements, and the age-33 and age-65 values have no source in v08. "No supplements" re-runs the same scoring with every dose at 0. Each capacity shows what this app has measured (a Polar VO₂max test, night HRV and heart rate, a jump, a DXA scan) or the v08 test that would measure it; an old dashboard estimate (its DXA values) is never counted as measured. `tests/real/real-health.test.ts` checks the port against the dashboard's own code on the real page (402 input sets) when given `MI_REAL_BIOAGE`.

## Settings tab, one place for warnings, Withings-style cards and type (v1.8)

| Piece | Where |
|---|---|
| Warnings and notifications: one list (stack over an upper limit, backup due, inputs due, the phone may clear your data, a new version, a newer data pack, the weekly review on Sunday and Monday), most urgent first | `src/today/alerts.ts` (rules), `src/screens/Alerts.ts` (reads them) |
| The bell at the top of Today (dot when anything waits, opens Settings), the count on the Settings tile and the card all show that one list | `src/screens/Today.tsx`, `src/screens/SettingsTab.tsx` (loaded on first use) |
| Settings tab: Warnings and notifications, Your data (Profile & inputs, Inputs: what is due, Import a file; moved from Markers), Data & backup, Setup, Install | `src/screens/SettingsTab.tsx` |
| Data & backup: the one Backup card, first, with "Due" or "Up to date" | `src/screens/Data.tsx` |
| Top of Today: photo 42 px, no greeting, no date pill, no flag chip, no update banner, no backup card | `src/screens/Today.tsx` |
| One type family: Inter as one variable-weight file (latin, 48 KB, SIL OFL), in place of three Inter weights and Space Grotesk | `src/fonts/`, top of `src/styles.css` |
| No coloured or thick borders in either look; the current tab and dock item show by a fill | `src/styles.css` (v1.8 section) |

Warnings that explain what is on a screen stay there: the deload advice on Readiness, out-of-range lab values on Markers, notices inside the day plan, and the STAGING banner. `e2e/alerts.spec.ts` checks that the bell, the Settings count and the card agree as warnings come and go.

## Android app link, Health Connect spike (v1.9.0-alpha.1, staging only)

Phase 1 of the Health Connect plan (see the feasibility doc and the data dictionary). A small
Android app in `android/` opens this site as a Trusted Web Activity and talks to it over
Chrome's postMessage channel. It is a test, not the product.

- `src/app/shell.ts` listens, from the first line of `main.tsx`, for the Android app's first
  message, which carries a MessagePort. Only this site's origin, or the Android app's, is
  accepted. Protocol v1: JSON strings with `"v": 1`, an `op` and, on requests, an `id`.
- You (Today › Settings before 1.10.0-alpha.30) shows an **Android app** card only once the app has connected: its version,
  Health Connect's state, how many data types are allowed, and buttons to test the link, refresh
  and ask for access. In a browser tab or on an iPhone nothing changes.
- No health data crosses the link yet, only status.
- The Android app is built by GitHub Actions on the `android-spike` branch
  (`.github/workflows/android-spike.yml`). Its signing key stays in `private/`, which git ignores;
  `release/site-root/.well-known/assetlinks.json` goes to the root of the site.

## Navigation build 1: the bar, Add, You and Inbox (1.10.0-alpha.30)

The first of four navigation builds from the design's Phase 5 (boards 93–102). The structure follows the data's two loops:
Today and Plan carry the daily one, Map and Library the slow one.

| Piece | Where |
|---|---|
| The bar: Today, Plan, Map, Library in a floating bar, the same for every profile, and a round **Add** button beside it. Each place lights for its own screens (Plan for Train and Stack, Today for You, Inbox and, on a phone, Insights) | `src/app/nav.ts` (places, what each covers, moved addresses), `src/app/App.tsx` |
| Plan: Day (the day plan, Today › Plan before), Training (Train) and Stack, one switch on all three; Train and Stack keep their addresses | `src/screens/Plan.tsx`, `src/screens/PlanHead.tsx` |
| Map: the Markers screen under the bar's Map; its sections are unchanged until navigation build 3 | `src/screens/Markers.tsx` |
| Add: one sheet with every way a reading goes in (morning check-in first, then a quick test, sessions, stack, lab results, body and scans, import, what is due), each saying where it lands. Back, Escape, the scrim and Close shut it; a tile replaces its history entry, so Back returns to where Add was opened. The sheet and its styles load on first use | `src/app/add-state.ts`, `src/app/AddSheet.tsx`, `src/app/AddSheet.css` |
| You: the avatar opens your data, setup, this device and install (the Settings tab before) | `src/screens/You.tsx`, `src/screens/SettingsTab.tsx` |
| Inbox: the bell opens the warnings and notifications, and nothing else | `src/screens/You.tsx` (`Inbox`) |
| Today: six tabs (Plan and Settings left); the header keeps the avatar, the bell and the weekly review; the + went to Add | `src/screens/Today.tsx`, `src/today/focus.ts` |
| Old addresses: `#/today/settings` opens You and `#/today/plan` opens Plan, replacing the old entry so Back skips it | `src/app/router.ts` |
| A one-time "The app has a new layout" card on My Focus, only on a phone that already holds data; Got it hides it for good | `src/screens/Today.tsx` (`MovedCard`), setting `nav.movedSeen` |
| Storage persistence is asked once at start (it was asked by Today), so the bell, Inbox and You agree whichever screen opens first | `src/app/App.tsx` |

Checks: `tests/unit/nav.test.ts` (the bar, one place per screen, moved addresses) and `e2e/nav.spec.ts` (the bar and its lit place, Plan's switch, old addresses and Back, the Add sheet's ways to close and its tiles, the one-time card, accessibility in both looks).

## The welcome and the first days (1.10.0-alpha.31)

The design's boards 68–78. A new phone opens four welcome screens, then onboarding's three steps, then a blueprint built
from the answers; My Focus, a capacity's page and the morning check-in carry it through the first week.

| Piece | Where |
|---|---|
| Welcome (boards 68–71): four screens before Step 1 on a new phone. Screen 1's map redraws for the capacity tapped (by touch or Enter); every picture draws itself in, then a slow light runs along its lines; reduced motion shows them still. The pictures are the design's SVG markup. Skip goes to Step 1, Back from Step 1 returns to screen 4. You › Your setup › Replay the welcome shows them again and writes nothing | `src/screens/Welcome.tsx`, `Welcome.css`, `src/screens/welcome/art.json`; route `#/today/welcome` |
| Step 1 (board 72): each goal's one-line promise; Back to the welcome | `src/screens/Onboarding.tsx`, `src/setup/goals.ts` (`tagline`) |
| Step 2 (board 73): "Your Sports and You": the age band your values come from, and three lists of Polar Flow's 18 sport groups and 81 single sports (the first is main). The main sport's kind picks the quick test and the capacity your map starts at; the app's own sports (match days, plans) follow from the Polar picks. Sex, wake and sleep times and Show the science stay | `src/setup/polar.ts`, `Setup.polar` |
| Step 3 (board 74): "What Does Your Data Already Know?": watch, scale, labs or nothing yet; the Health Connect card and file import show for what you pick; a preview of your first three bars; Decode My Baseline | `Setup.has` |
| Blueprint (board 75): what leads My Focus, your sports, the capacity you watch, your quick test, your first three bars and your day pairs; Unlock My Playbook opens Today | `Onboarding.tsx` (`Blueprint`), `src/setup/blueprint.ts` |
| My Focus, days 1–7 (board 76): the blueprint card in the words of the welcome screen that fits the main goal, and the quick test with its mornings count | `src/screens/DayOne.tsx` (lazy), `setupDay` in `src/setup/rules.ts` |
| A capacity's page (board 77): "The capacity Tennis leans on", How It Connects (the capacity, its categories, their cell systems; a category fills once a reading lands in it), Light Your First Node | `src/screens/CapacityMap.tsx`, `src/screens/HealthScore.tsx` |
| Morning check-in (board 78): the quick test first (the best of three tries is saved; a jump typed in cm is stored in metres), How You Feel with energy first, Yesterday from your logs, Save and See My Morning | `src/screens/QuickTest.tsx` (lazy), `src/screens/CheckIn.tsx` |
| "Power Output" is now **Athletic Drive** | `src/health/capacities.ts` |
| The profile accent marks what is yours on these cards (the main goal's colour) | `src/screens/FirstDays.css`, `<html data-accent>` |

The first days' styles load with their screens (`FirstDays.css`), so the start-up CSS does not grow. Checks:
`tests/unit/firstdays.test.ts` (the Polar list, what the answers pick, the headlines, the first week, the welcome's
pictures) and `e2e/onboarding.spec.ts` (the whole path from the welcome to the first check-in, accessibility in both looks).

## Three focus tags (1.10.0-alpha.32)

Step 1 now lets each pick take up to three focus tags (it was two): the athlete's and the coach's three can all be on,
and longevity and energy and fitness, which have four, take any three. All of them shape My Focus's cards and insight
order (`MAX_TAGS` in `src/setup/goals.ts`). The one-time "new layout" card now hides once its Got it is saved.

## Three goals (1.10.0-alpha.33)

Step 1 now takes up to three of the four goals (it was two); the first is main and a fourth waits. My Focus starts
with the main goal's cards, then each other goal's first two not already there, in the order picked, then the insight
cards of all of them (`MAX_PICKS` and `focusFor` in `src/setup/goals.ts`). Step 2 asks what any of the goals needs;
the setup line reads "Set up for: athlete (main), with longevity, plus energy and fitness."; the blueprint lists all
three. The headline, quick test, capacity and accent still follow the main goal.

## Welcome headlines (1.10.0-alpha.34)

The four welcome headlines reworded by Nova (commas and brackets instead of dashes; "hence"; "defense, signaling";
"the studies behind it"). The blueprint card's headlines in My Focus use the same sentences.

## Cardio Load (1.10.0-alpha.35)

Polar's Training Load Pro metric, worked out on the phone (`src/train/cardio.ts`):

- **Per workout:** Banister's TRIMP, summed over the stored 5-second heart-rate curve from resting heart rate, maximum
  heart rate and one of Banister's two weighting curves (A 0.64·e^1.92x, B 0.86·e^1.67x). Polar's own number wins when
  its account export carried it. On Nova's 38 Polar sessions since 1 Nov 2026 the formula gave Polar's value within
  0.9% (median; 90% within 3.1%), from Polar's 1-second samples and from the curve Health Connect brings.
- **Settings** (Train › Workouts › Heart-Rate Settings): typed values first, else Polar's physical settings from the
  newest export workout (maximum, resting, and the curve its sex setting selects; nothing else is read), else the
  highest heart rate on record (maximum only). Re-importing an export adds them, and Muscle Load, to stored workouts.
- **Strain and Tolerance:** daily averages over 7 and 28 days; Polar's words by the ratio method (under 0.8
  Detraining, or Recovering within 14 days of a day over 1.3; to 1.0 Maintaining; to 1.3 Productive; over 1.3
  Overreaching), needing 3 workouts in 28 days. No injury or illness claims: the acute:chronic ratio predicts injury
  close to chance.
- **Five steps and today's range:** a workout against the average workout of the 90 days before it (under 0.5× very
  low, 0.75× low, 1.25× medium, 2× high, above very high). Today's range is the step readiness points to: train as
  planned → medium, cut volume → low, recovery → very low.
- **Where:** a Cardio Load card in My Focus (after Latest Workout; athletes get it by default), each workout's row and
  detail (with where the number came from), and every screen that reads workouts (`useSessions`), so the numbers agree.

## Inputs: Phase 6, build A (1.10.0-alpha.36)

The first of the four Phase 6 builds (design boards 103–115): the inputs the morning briefing will read. The briefing
itself comes in build B.

- **Morning check-in (board 105), about 45 seconds:** energy, muscle soreness, joints and now **stress** (1 calm to
  5 high), each with **your usual** under it: the median of one value a day over the 28 days before, shown from 5 days
  on (`src/today/usual.ts`). The morning CSV template gains `stress_1to5` before `note`.
- **Feeling unwell?** No or Yes, then what fits (`src/today/symptoms.ts`). Chest pain or pressure, breathless at rest,
  dizzy or fainted, a racing or uneven heartbeat, a head knock and pain at rest or at night open **Talk to Someone**
  (`#/today/talk`, board 113) as soon as the check-in is saved: what you noted, who to talk to, the local emergency
  number from the phone's region (911, 999, 000, 111, else 112) and "I've spoken to someone". A fever: skip training
  and talk to your doctor or medical staff. A sore throat or cold: an easy day only. Today shows a card for each, and
  Cardio Load's range for today shows rest (very low for an easy day). The app never names a cause. Sources: AHA/ACC
  screening history (Maron 2015), ESC sports cardiology (Pelliccia 2021), Amsterdam concussion consensus (Patricios
  2023), IOC illness consensus (Schwellnus 2022). Stored on the check-in (`unwell`, `symptoms`); saving the same
  morning again compares them too.
- **Quick test (board 105):** after the first week, tests with several tries (jump, balance) are on Monday and
  Thursday, with "Do It Today" on other days. The **average** of all the tries is saved beside the best
  (`cmj_height_avg`, `single_leg_stance_ec_avg`), with the tries kept, so an edit shows them again. The best still
  feeds every screen that used it.
- **Weekly health check (board 107, `#/today/weekly`):** four questions about the past 7 days, in plain words after
  OSTRC-H2 (Clarsen 2020), scored as the paper scores them: 0, 8, 17 or 25 an answer, "no problems" ends at 0, "not
  at all" counts 100; substantial when training or performance was cut moderately or more. Today shows it from Monday
  until it is answered that week. The same place on 3 weekly checks in a row opens "have it checked"
  (`#/today/talk/weekly`). Stored as a check-in of its own (source `weekly`). The questions are reworded, so a total
  is close to, not the same as, a published OSTRC-H2 score; the questionnaire's licence does not allow commercial
  re-use of its exact wording.
- **Workout effort (board 106):** "How Hard Was It?" on each workout's detail: 0–10 (Foster's CR-10 words) and the
  minutes give **Perceived Load**, changeable for 24 hours after the workout (`src/train/effort.ts`). Until then Polar
  Flow's own rating counts: in its export, perceived load is the rating times the minutes (checked on Nova's 7 rated
  workouts), so the number is read back from the two. Latest Workout shows "Rate it" while a rating is still open;
  "This Week's Load" compares this week, last week and the 4 weeks before, from rated workouts only, with monotony
  as context and no forecast.
- **Start-up:** the check-in, talk and weekly screens load on first use; `localDay` moved to `src/ui/day.ts`.

## Navigation build 4: Search, Calm mode, Inbox, the rail (1.10.0-alpha.44)

The last of Phase 5's four navigation builds (boards 98 to 101, and the wide-screen rail).

- **Search and ask** (`src/search/search.ts`, `src/screens/Search.tsx`, board 98):
  - **Where:** the search button in the header of Today, Plan, Map and Library, and on the rail; `#/search/<words>`.
  - **What it searches**, all on this phone:
    - your data (your values, or "No reading yet" with Add; what is in your stack);
    - the Map's categories;
    - the Library (ingredients, cell systems, foods);
    - the studies of the evidence ledger.
  - **Chips:** All, Yours, Library, Studies narrow it.
  - **The answer card:** when the words name an ingredient, it is put together from the data pack, never generated:
    - verdict;
    - qualifying studies out of those screened;
    - best grade and its categories, with the workbook's reason;
    - upper limit;
    - timing;
    - what to check it with.
  - **Later:** questions in your own words, through the Android app first.
- **Calm mode** (You › Your App, `src/app/prefs.ts`):
  - **Hides daily scores:** the numbers on the briefing, and the Readiness, Night Signals and Cardio Load cards.
  - **Shows instead:** Your Four Weeks.
  - **No streaks:** the "weeks in a row" line goes.
  - **Always shows:** the briefing's status, guardrails, values to watch and staff cards.
  - **Kept on this device**, like Light or Dark.
- **Your Four Weeks** (`fourWeeks` in `src/today/action-log.ts`, board 101): each of the last four weeks as days on
  plan, mornings checked in and workouts, out of the week. On Today › Week always, and on Today in Calm mode.
- **Inbox** (`src/today/inbox.ts`, board 100):
  - **Grouped by time scale:** Warnings, Today, This Week, Long Term.
  - **The bell:** every warning lights it. Reminders light it for at most two a day, and not in quiet hours (22:00 to
    07:00 unless changed in You). The ones held back still wait in Inbox.
  - **The header** says how many are new and how many in all.
- **The rail** (wide screens, 1024 px and up): the bar becomes a side rail with Add on top, then Today, Plan, Map,
  Library, Insights and Search.
- **What the build measures** (`src/app/usage-log.ts`, Data › Your Use of the App), counted on this phone only:
  - when the app was first opened, and the time to a first check-in;
  - whether it was opened on day 7 and day 30;
  - Map opens this week and last;
  - taps from opening a lab panel to saving it.
- **Start-up bundle:** Data & backup loads on first visit, which keeps the start-up bundle at 148.2 KB.

## Phase 4's leftovers: openings by profile, next best reading, coach mode (1.10.0-alpha.45)

What the design page's Phase 4 still had open (boards 86 to 92), now that Phase 5's navigation is in place.

- **Where each screen opens** (`src/setup/opens.ts`; You › Your App › Where each screen opens, `#/you/opens`):
  - **Only the first view changes.** Every tab stays in the same place, one tap away. An address that names a tab
    always opens that tab: `#/library/ingredients`, `#/train/week` and `#/stack/builder` are new for the first tabs.
  - **By main goal:**

    | Place | Sport | Biomarkers and ageing | Energy and fitness | Coach only |
    |---|---|---|---|---|
    | Map | Your capacity | Your capacity | Your capacity | All 8 capacities |
    | Map › Categories | Yours, those that measure it first | Yours, lab panels first | Yours, home tests first | All 32 |
    | Library | Ingredients | Evidence map | Ingredients | Evidence map |
    | Plan › Training | Power, Workouts or Week, from the main sport's kind | Recovery | Week | Week |
    | Plan › Stack | Timing | Audit | Builder | Audit |

  - **Without a profile**, or with a setup kept from before onboarding, every place opens as it always did.
  - **Start-up bundle:** the sport list stays out of it; an athlete's Training looks up the main sport's kind on first
    use (`src/setup/opens-of.ts` for screens outside the bundle).
- **Your next best reading** (`src/health/next-best.ts`, board 87): on Map › your capacity, the marker to add next.
  - **Rule:** of the markers behind the capacity that the app records and you do not measure yet, easiest first
    (home 3, routine lab 2, specialty 1), +2 for a category that measures the capacity directly, +1.5 for published
    values by age, −2 for a reading that needs a watch, strap or meter when you have not said you have one. Ties keep
    the category order.
  - **Never:** research-only markers (tier X), or a marker with a measured reading (an estimate does not count).
  - **The card:** the marker, its category, three reasons, and Light This Node (a home test) or Add It When You Have
    It, each to the form its category page uses (`src/markers/add-href.ts`). Then the next two, and how it picks.
  - **Before any reading** the first-node card leads and the list follows it.
- **The Library for your capacity** (`src/screens/LibraryFor.tsx`, `src/content/graded.ts`, boards 89 and 92):
  - Ingredients: Graded for your capacity, the top eight by grade, then verdict, then qualifying sources.
  - Evidence map: Evidence Behind your capacity, each of its categories with its best grade; The Evidence, every
    verdict and the ledger behind them; By category (`#/library/categories`), the 26 graded categories, best grade
    first, and the ones not graded.
  - Biology: Cell Systems Behind your capacity.
  - Grades, verdicts and source counts are the data pack's: only sorted and counted.
- **Coach mode** (`src/screens/Explore.tsx`, boards 90 and 91), for a setup whose only pick is Coach:
  - **Today:** the Coach Mode card, opening Explore, and Playbooks by Profile.
  - **Explore** (`#/today/explore`): the 8 capacities, the playbooks by profile, The Evidence, the playbooks
    themselves, and Client Tools (coming later: the app holds only your own data).
  - **See It As** (`#/today/see`, `src/setup/samples.ts`): six sample profiles from the design (not real people).
    Each preview shows what they see first, their blueprint, their next best readings and where each screen opens
    for them. A preview only reads: it never writes a setup or any data.
- **Start-up bundle:** 149.1 KB of 150.

## Fixes from the board audit (1.10.0-alpha.46)

The audit of boards 68–116 (`reports/audit-boards-68-116.md`) found two bugs in what was already in staging. Both are
fixed; the rest of the audit is still open.

- **Links that mean a tab name it** (finding 1, an alpha.45 regression):
  - **To the Builder:** Add › Your stack, Inputs › Supplements, the Inbox warning about upper limits, the weekly
    review's Open Stack, Insights' Superfoods & Supps.
  - **To Training › Week:** the weekly review's Plan next week, Set your week and Change, Today's training-day line,
    Insights' Training Protocol, and the Aerobic Fitness, Training Week and Match Exposure insight cards.
  - **To Library › Ingredients:** Insights' Item Explorer.
  - **Only three places use the bare address on purpose:** the bar, the Plan switch, and You › Where each screen
    opens. `tests/unit/links.test.ts` fails on any other bare `#/stack`, `#/train` or `#/library` in the source.
- **The hero look loads with every screen that shows it** (finding 2, since alpha.43):
  - **The cause:** the profile accent and the hero card lived in the first-days stylesheet. On a fresh start after
    the first week, the Map's next best reading and first-node cards showed as plain cards, and the check-in's and
    weekly check's Save buttons lost their size.
  - **The fix:** they now live in `src/screens/hero.css`, which the Map, the check-in, the weekly check and the first
    days each import. It has its own 2 KB budget (0.6 KB).
- **Tests:** `e2e/audit-probes.spec.ts` has the links and a fresh-start style check, beside the audit's corner cases
  (dark mode, a wide screen, offline, a goal change).

## Day pairs and the two-week test (1.10.0-alpha.47)

Design Phase 2 (boards 79–81) and Phase 5's "Patterns and tests" (boards 93, 97, 101). Each morning's measure sits
beside what came before it; after 14 mornings one line says what came before your best days, and its action is a
two-week test. Three decisions, made with Nova on 2026-12-20:

- **The rule is Phase 2's:** the last 14 mornings, the best 5 against the other 9. Phase 5's "7 with and 7 without"
  is not used.
- **A daily measure leads:** morning HRV with a watch, otherwise energy from the check-in. Jump height (the quick test,
  Monday and Thursday since Phase 6) is a switch at the top for profiles that test it.
- **One engine:** Today, Day pairs and Today › Week show the same pattern (`src/today/pairs.ts`). The Week's old
  28-day energy pattern is gone.

What is built:

- **Yesterday → Today** (board 79), a My Focus card, first for personal profiles: last night's sleep and yesterday's
  doses, training and ticks beside this morning's value and its 14-morning median; then the pattern line, the running
  test, or "n of 14 so far".
- **Day pairs** (`#/today/pairs`, board 80): the 14 mornings, the best 5 marked, each with chips for what came before
  it; the pattern on top ("Your 5 best HRV mornings all followed nights of 7 h 30 or more. So did 1 of the other 9.").
- **What came before your best days** (`#/today/before`, board 81): best against the others, row by row (sleep, every
  dose taken, HRV inside your band, a hard session the day before, Lights out, carbohydrate timed, protein at four
  meals); "Lined Up, Not Proven"; your value beside the values for your age; and "Test It for Two Weeks".
- **The pattern rule:** a condition that came before every one of the best mornings and before fewer than half of the
  others with it recorded (at least 5 of them). Ties at the fifth best bring their equals in; more than 7 "best", or
  all 14 alike, gives no line. A condition counts only on days it was recorded: doses only on days with a tick, a hard
  session only once efforts are logged.
- **The two-week test:** one at a time, on Plan › Day, Today › Week and Today. Nothing is concluded before day 14.
  After it, the card says what you kept and the measure's middle value during the test and in the 14 mornings before
  it, and nothing more: no "worked", no threshold. You close it to start another; you can stop it early.
- **Under 18** (board 115): sleep counts from 8 hours; doses, carbohydrate and protein are left out of the pairs, the
  rows and the tests.
- **Wording that promised this:** My Focus's day-one count, the quick test and the blueprint now say day pairs line up
  from day one and the pattern comes after 14 mornings (it said "after 7 mornings" before).
- **Speed:** only the mornings a screen reads in full (the last 14 of each measure, today and a running test's days)
  get the briefing and Plan's doses worked out. With two years of daily data, Today's longest task went from about
  460 ms to about 100 ms.
- **Not built:** the test as a row on Plan's timeline (it is a card at the top of Plan › Day); carbohydrate as g/kg
  (the app logs the "Carbohydrate timed" tick, not daily grams); board 81's age bars (the age line is used); board
  101's five stepped cards (the Week keeps board 110's layout).
- **Tests:** `tests/unit/pairs.test.ts` (board 80's and 81's numbers reproduced exactly, ties, under 18, the test's
  days and result); `e2e/pairs.spec.ts` (8: one pattern on every screen, doses only on ticked days, months of older
  mornings, the test from start to close, under 14 mornings, dark mode, under 18, the jump switch).

## Insights on the day-pairs engine (1.10.0-alpha.48)

Insights › Cards' "Seen in Your Data" now shows the day-pairs pattern, the same line and the same "lined up, not
proven" as Today, Day pairs and Today › Week (decided with Nova on 2026-12-20). Before 14 mornings it says how many so
far, as the Week does.

- **Gone:** the old rule in `src/insights/engine.ts` (30 paired days and a correlation of 0.3 or more) and its two
  lines: "after harder training days, your next-morning HRV was lower" and "after nights you went to bed later than
  usual". No "r =" figures are shown anywhere now. The rule pack drops its pattern thresholds and becomes 2026.12-4.
- **Covered by day pairs:** a hard session the day before is one of the day-pairs conditions. **Not covered:** bedtime
  against your usual from the watch; day pairs use the Lights out tick instead.
- **One card, two places:** `PatternCard` in `src/screens/Pairs.tsx` draws both the Week's "One Pattern" and Insights'
  "Seen in Your Data"; Insights loads it with Day pairs' own chunk rather than adding the engine to the insight cards' chunk, which Today
  loads too.
- **Tests:** the old engine's unit test is removed; `e2e/pairs.spec.ts` now checks Insights › Cards beside Today, Day
  pairs, What came before and the Week, including before 14 mornings and with months of older mornings.

## A welcome that persuades (1.10.0-alpha.77)

Nova, 25–26 December (Phase 18, boards 183–185): the welcome as one arc, you today and you tomorrow, for everyone.

- **The opening animation** says "Science, modeled for your life. Goals, built for your future." (each sentence on its
  own balanced lines, "future." in the gradient) and holds the words to 4.2 s (`SPLASH.exit`), about 4.9 s in all.
- **Four screens** (`src/screens/Welcome.tsx`), one headline and one sentence each, the rest in a How it works fold:
  1. "Decode your biology. Direct your tomorrow." The map starts from You (the drawn map and, where it runs, the 3D
     map, which wears You above and the studies below);
  2. "Only what holds up." Studies screened, qualifying and graded, with the rules (2024–2026, independent of
     industry, five or more for a Keep);
  3. "Your morning, lined up." What came before and this morning, leading to today's plan;
  4. "What you'll know, and when." Today, after 14 mornings, with a lab panel, every year; then "On this phone only ·
     No account · No analytics", and **Make It Mine ›**.
- **The numbers are the pack's:** `scripts/welcome-art.py` writes `src/screens/welcome/art.json` and `numbers.json`
  from the pack `public/data/pack.json` points to (screen 1 from `scripts/welcome/w1-base.json`, alpha.31's maps);
  `tests/unit/welcome.test.ts` fails after a new pack until it is run again.
- **The day-one test:** on a first setup the blueprint offers the plan's quick test ("Optional · about a minute"),
  linking to the check-in; skipped, it waits in Your First Week. Open My Day stays the main button.
- **One voice for the buttons** (board 185): first person, a plain verb and what you get, Title Case: Make It Mine,
  Next, Build My Blueprint, Open My Day, Take My First Reading, See My Capacity, See Where I Stand, Add My Usual Diet,
  Set Up My Stack, See My First Category, See My First Week.

## The credit (1.10.0-alpha.76)

Nova, 25 December (Phase 17, boards 179–182): "Designed and built by" and the Intelisoft logo in You › Setup (the
card's last line, under the app version), Data (under the footnote) and the opening animation (above "Tap to skip").
The logo 15 px tall, no link. Every build.

- `Credit` in `src/ui/Credit.tsx` (styles `src/ui/credit.css`), loaded with each screen (`lazyPart`), not at start-up;
  budget lines "credit JS" (6 KB) and "credit CSS" (1 KB).
- The words are text in the app's grey; the logo is an inline SVG named "Intelisoft" (`role="img"`), the flat cut:
  letters in the theme's ink (`currentColor`), the i green (`--credit-i`, deeper on light). No animation, no link, no
  outside request.
- The outlines (`LETTERS`, `I`) are traced from the one-line credit Nova sent (on dark, 4×). When the logo kit's SVG
  is in the project folder, only those two strings change.

## The skin AGE reading and early signals (1.10.0-alpha.75)

Nova, 25 December (Phase 16, boards 177–178): step 4 of the workbook v05 work. Decided: staging and production;
"What it predicts" left out; early signal details in every build; the Not yet card as drawn.

- **The signals pack** (`public/data/signals-v05.json` and its pointer `signals.json`; `tools/build-signals.mjs`,
  `npm run signals -- --workbook <path>`; schema `schema/signals.schema.json`; loader `src/signals/load.ts`): the
  workbook's skin AGE table (Glycation Pathway section 6: the line 0.01895 × age + 1.016 AU, 10 age bands with their
  spread, 7 lines about the reading without "What it predicts") and Early Signals' 18 rows (7 labelled) with their
  PubMed IDs. 5 KB gz; the pointer is built in (`__SIGNALS__`), the file is precached and checked on load.
- **Entering a reading** (`#/markers/skinage`, `SkinAgeEntry` in `src/screens/SkinAge.tsx`): three readings, their
  average kept as metric `skin_af` (AU, 0.5 to 8, tier S, category 28), the arm, and the workbook's "Before a reading"
  as checks; what did not hold is saved with the reading (`conditions`) and shown with it. One batch, so Undo works.
  A source of its own in the Inputs hub, due once a year.
- **Rated as the workbook rates it** (`src/signals/view.ts`, Profile Input row 124): Usual for age, Above usual (over
  the band's spread), Well above usual (over twice the spread), Below usual; ages 18 to 70 only, otherwise Track only
  with the study's mean for orientation. Each reading is rated at the age on its own day. Checked against Excel:
  `scripts/skin-golden.py` recalculates a copy of the workbook for 13 made-up ages and readings
  (`tests/fixtures/signals/skin-golden.json`).
- **Where it shows:** Home › Body (`skinage`, after the Skin check; in Edit My Focus), its page (`#/today/skinage`:
  the reading on a bar with the usual range for your age, what it means, the marks, the history, the change against
  the smallest real change of about 0.6 AU, About this reading, your age band's source), Markers › Your Values, and in
  staging the Glycation Map's stage 4, whose word follows the workbook: Watch above usual, Good otherwise, No data
  without a reading. It never changes the Playbook's ranking.
- **Early signals** on a supplement's Library page (`EarlySignalCard` in `src/screens/EarlySignal.tsx`): the EARLY
  SIGNAL pill and card for the 7 labelled items (direction, counts, what they show, forms, safety, PubMed links), a
  Not yet card for the 11 others the sheet checked, nothing for the rest. It never changes the verdict.

## Cooking and buying (1.10.0-alpha.74)

Nova, 25 December (Phase 15, boards 175–176): step 3 of the workbook v05 work, decided as drawn. Every build.

- **The kitchen pack** (`public/data/kitchen-v05.json` and its pointer `kitchen.json`; `tools/build-kitchen.mjs`,
  `npm run kitchen -- --workbook <path>`; schema `schema/kitchen.schema.json`; loader `src/kitchen/load.ts`): Food
  Preparation's 183 rows for 101 foods, Composition per g's own row for each method of the 43 foods that have more
  than one (111 rows), Sourcing & Contaminants' 175 rows and Organic vs Conventional's six summary lines. A file apart
  from the data pack, which has no room left within its 450 KB budget; the pointer is built in (`__KITCHEN__`) and
  the file is precached and checked on load.
- **How you cook it** on a food's Library page (`CookingCard` in `src/screens/Kitchen.tsx`): your way among the
  methods with a composition row, starting as the workbook's own ("Preparation (choose)", its best everyday
  preparation); each method's AGEs as times the lowest for that food; heat and grill by-products, acrylamide,
  nutrients against raw and how to do it well for your way; a day's protein, potassium, zinc and vitamin B6 for your
  way. Your way is kept on the phone (setting `kitchen.ways`). Foods never enter a stack, so it changes only the food's
  own page. Checked against Excel: `scripts/kitchen-golden.py` recalculates a copy of the workbook with each other
  method chosen (68 methods), and `tests/unit/kitchen.test.ts` compares all 61 day amounts of each.
- **Buying it** on every item's Library page and on a stack item's page (`BuyingCard`), with the sources as links;
  a food whose organic priority matters links to **Organic or not** (`#/today/organic`).
- **Home › Nutrition** gets Buying your stack, Cooking and Organic or not (cards `buying`, `cooking`, `organic`).

## The Glycation Map (1.10.0-alpha.73)

Nova, 24–25 December (Phase 14, boards 173–174): the workbook's Glycation Pathway as a page in Home › Health. Decided:
the name is Glycation Map; keep the wording changes as drawn; gums out of the map too; stage 5 reads the home blood
pressure average; Take care shows to everyone. Staging only (it needs the lifestyle and glycation packs).

- **The card** (`GlycationCard` in `src/screens/Glycation.tsx`, id `glycation`, under the Health card in Home › Health
  and pickable in Edit My Focus in staging): your two lines, blood-sugar control (28a) and AGE exposure (28b), each the
  worst word of its numbers as the Playbook's engine gives it, and Look here first. Before the safety check it points
  to it.
- **The map** (`#/today/glycation`): the workbook's intro and "a map, not a score"; your two lines with their numbers,
  their three steps (grade and note) and the food line; Look here first; the five stages on a line, each with your word
  and how many steps were checked and held up; what has been shown (5 steps, 11 more mixed one tap away), supplements,
  what nobody has shown, what to do; Take care. Under 18, the "Under 18" line replaces the steps.
- **A stage** (`#/today/glycation/0` to `/5`): your numbers for it, what acts there by group (habits and exposure,
  cooking, food choice), what held up first and the rest counted by verdict, the supplements line with what was
  checked one tap away, how fast and what is not shown.
- **Words** (`src/glycation/view.ts`): eight rules put the workbook's words in the app's (no drugs, the Playbook in
  place of the workbook's sheet names, the first sentence of what nobody has shown, gums out), each tested to still
  match pack v05; then alcohol out (`appText`). Steps about gums or alcohol are not listed (166 of 170 shown).
- **Stage 5's blood pressure** is the Blood Pressure card's own 7-day home average, scored with the workbook's cut-offs
  for that input (`scoreInput`), and only on the map: the Playbook's ranking does not use it.
- The Playbook's state now carries the engine's result (`result`); its glycation steps leave out hidden actions and
  its food line goes through `appText`, as the Playbook's other lines do.

## Workbook v05 as data, no screens (1.10.0-alpha.72)

Nova, 24 December: the nutrition source is now `MetabolicMarkers_Nutrients_SuperFoods_Supplements_v05.xlsx`, with
the AGE layer (Glycation Pathway, AGE Methods, AGE Tests & Context, Food Preparation, Sourcing & Contaminants,
Organic vs Conventional, Early Signals). Decided: step 1 is the data with no screens; drugs stay out of the app
entirely; the skin AGE reading comes in a later build; cooking methods come with step 3.

- **Data pack v11** (`public/data/datapack-v11.json`, `tools/build-datapack-v2.mjs`): three optional Ingredient
  Master columns (`ageLinks`, `earlyCount`, `earlySignal`). Seven items lost qualifying sources (I09, I18, I20, I23,
  I46, I51, I70; 1053 → 1045 in all); I51's and I70's role and summary text changed; no verdict, grade or dose
  changed. Production builds carry it too (the data pack is shared); production itself stays on v1.8.0.
- **Lifestyle pack v05** (`staging-data/lifestyle-v05.json`): the engine is ported again (`PORTED_FROM` v05, new
  fingerprints): R5 reads PHQ-2 and GAD-2 too, the data count is capped by band, and a `glycation` line (category 28)
  is worked out but shown nowhere. The monthly check-in now counts: PHQ-2 and GAD-2 as answered, loneliness stored 0
  (never) to 4 (often or always) as the ONS answer 5 − answer. Checked against LibreOffice for seven made-up people.
  The wording filters (`appText`, `targetText`) moved to `src/content/wording.ts` so the converters can use them.
- **Glycation pack v05** (`staging-data/glycation-v05.json`, `tools/build-glycation.mjs`, schema
  `schema/glycation.schema.json`, loader `src/glycation/load.ts`): the map's stages and steps, 170 AGE methods, the
  AGE tests, the skin reading's table by age, 183 food preparations, 175 sourcing rows, organic vs conventional and 18
  early signals, every food mapped to its Ingredient Master ID. Left out: the 20 drug methods and the drugs section,
  ideas with no human data, and the map's example person. Staging builds only (`glycationPack` in `vite.config.ts`,
  `__GLYCATION__`); the budget fails a production build that carries it. Run `npm run glycation -- --workbook <path>`.

## Body Composition's six readings and the Health card (1.10.0-alpha.71)

Nova, 24 December (Phase 13, boards 171–172): Body Composition with the first six readings of the Withings list,
each with its history, and a Health card for blood pressure, arterial stiffness, lipids, glucose and inflammation.
Decided: fat-free mass as weight minus fat mass where the scale sends none (Withings' own definition); the visceral
fat row carries the Visceral Fat card's state dot.

- **Body Composition** (`FocusBody.tsx`): weight as the big number with its last 8 readings and the 30-day change,
  then five rows (`SRow` in `Spark.tsx`): body fat, visceral fat index, muscle mass, fat-free mass, bone mass, each
  its latest value and an 84 × 32 graph of its last 8 days (`metricPoints`, `fatFreePoints` in
  `src/insights/history.ts`). Fat-free mass worked out says so ("weight minus fat mass"). The visceral row shows the
  scale's index, with the Visceral Fat card's state as a dot and a word. Map › Body shows the same card with each
  row's day. The under-18 and weight-and-energy rules hide it as before.
- **The Health card** (`HealthCard` in `InsightCards.tsx`, card id `healthsum`, first in Home › Health, pickable in
  Edit My Focus): five rows, each that insight card's own state (dot and word), the reading's day, the value it
  judges and its last 8 readings; a row opens the card's page. No verdict or score for the five together.
- The Visceral Fat card's value line read "kg visceral fat, DEXA" (a source word alpha.67 missed); now "kg visceral
  fat, at the last scan".

## Home and its six groups (1.10.0-alpha.70)

Nova, 24 December (Phase 13, boards 171–172): the logical groups of cards as tiles at the top, My Focus below them,
and Home for Today in the bar. Decided: the tab is Home; the Playbook is a tile; Biological Age goes in Health;
Training Week, Match Exposure and Match Day go to Plan › Training; Health Score is Capabilities; tiles show an icon
and a name only, the name right under the icon; new lists leave the labs and scans to their groups.

- **Home** (`Today.tsx`, `src/screens/Groups.tsx`, `src/today/groups.ts`): the header says Home; under it six tiles
  in a row that scrolls sideways (Readiness, Health, Body, Nutrition, Capabilities, and Playbook in builds with the
  lifestyle layer), then Today · Week · Month, then "My Focus" with Edit (opens Edit My Focus, the card editor that
  was Edit Today). Layout › and the Your Cards card at the bottom stay. A setup for coaching only (no personal data) shows no tiles.
- **A group** (`#/today/group/<id>`): ‹ back to Home, the crumb "Home › Health", a line on what it holds, its cards in
  full (drawn as on Home), then the screens it leads to: Nutrition to Your Stack and Usual Diet, Playbook to Your
  Playbook. A card's details open the same page as before.
- **Where the cards are:** Readiness (Recovery Status, Feel vs Data, Sleep Time, Sleep Regularity, Orthostatic
  Test, Your Numbers, Night Signals, Yesterday → Today, How You Feel); Health (Biological Age, Glucose Control,
  Lipids, Inflammation, Blood Pressure, Arterial Stiffness, Metabolism); Body (Body Composition, Visceral Fat,
  Muscle Reserve, Skin); Nutrition (Today's Plan, Stack Check); Capabilities (the eight capacities, Aerobic Fitness,
  Jump Power); Playbook (Today's Priorities, Daily Line, Explore the Framework). Plan › Training › Week shows Training
  Week, Match Exposure and Match Day under "Your Training Cards".
- **The bar:** Home, Plan, Map, Library and Add. Home keeps `#/today`. Plan is Day and Training; the Stack
  (`#/stack`) and the Playbook (`#/plan/playbook`) keep their addresses, open with a header one level down (Home ›
  Nutrition › Your Stack, Home › Playbook › Your Playbook) and light Home.
- **Names:** Health Score is Capabilities; crumbs and back links say Home ("Home › Briefing", "Back to Home ›").
- **New lists:** the default list, the longevity pick's cards and the longevity layout's top no longer carry
  Biological Age (the top is Today's Priorities, Do Next and Night Signals). Lists already saved stay as they are.
- The one-time "new layout" card shows once more, with these moves.

## A history on every card, and Cardio Load's chart (1.10.0-alpha.69)

Nova, 24 December (Phase 12, boards 169–170): option B, the last 8 readings, and Cardio Load without its coloured
weeks and range bar.

- **Insight cards in My Focus** (`InsightFocusCard`, `src/insights/history.ts`, `src/screens/Spark.tsx`): three rows.
  The head with its state; the big value with a 150 × 56 graph of the card's last 8 readings (one a day, from the
  whole history); one line, the headline and the last reading's day. The big value is what the card judges where it
  has one (a 7-day home average, a 4-week average, named in small type), else the last reading. A line for most
  measures, one bar per blood pressure reading (diastolic to systolic, green under 120/80, amber above), two rows of
  dots for bedtime and wake; no graph under 2 readings. The card's page is unchanged.
- **Cardio Load** (`CardioCard.tsx`): the same three rows; its last 28 days as bars scaled to the highest of them
  (was Buildup's two-year scale, which drew them flat), today's range shaded, today's bar red; Strain and Tolerance
  on the last line; the card opens Buildup. The coloured weeks, the range bar, the "Cardio Load Buildup ›" line and
  the card's tinted glass fill are gone.

## Card titles in white (1.10.0-alpha.68)

Nova, 24 December: "Please change the cards header font color from blue to white." Every card title, You's card
heads and the Biological Age head are now in the text colour (white in dark, ink in light); the icon beside each
keeps the card's colour (the accent, Biological Age's teal, the profile's colour on hero cards).

## Cards without borders, icon heads, and no data sources on screen (1.10.0-alpha.67)

Nova, 24 December (Phase 11 on the boards page, boards 162–168): option A on every screen; each card head a leading
icon and a small-capital title; the slightly darker light ground; and no data source references on cards or detail
screens, nor text that says how to get the data.

- **The look** (`src/styles.css`, Phase 11 block): every card one flat surface, no outline; the Today frame of
  1.10.0-alpha.55/56 is gone; 24 px corners, 20 px inside; tiles inside a card a step of contrast, no outline; the
  briefing's numbers and plan line split by hairlines. Light ground `#eeece7` (was `#f5f3ed`); dark unchanged.
- **Heads** (`src/ui/head-icons.tsx`): one icon per family (sleep, heart, movement, strength, food, stack, time, blood
  work, age, evidence, insights, actions, safety, setup, sharing), given to the 106 card titles that had none and to
  You's card heads; titles in small capitals in the card's colour (its readable ink). Your Top Three and More for
  Today in the same form, "Layout ›" a pill.
- **No sources on screen:** the insight cards' source-and-date line (the date stays in "Last reading"), the detail's
  "Data:" note, the Biological Age tiles' "blood draw" / "scan" / "check", "Last night, from your watch", Values' and
  the categories' source words, Today in Motion's "Health Connect · Polar Flow" (now "Synced today 12:40"), By Sport's
  "Where These Come From", and Polar wording on the workouts screens. Waiting cards no longer say how to get the data.
  Kept: the screens about sources (Inputs, Import, Data and backup, Health Connect, onboarding), method names with
  their maker (Polar's Cardio Load words and zones, Withings' own vascular estimate), the first week's steps, Do Next.
  `e2e/sources.staging.spec.ts` checks the demo person's screens for source words.

## Your First Week in Edit Today and in You (1.10.0-alpha.66)

Nova, 24 December: "Let's keep Option B and separate "Your First Week" group under "Your Morning Card"", and earlier
"Let's try option 3" (a lasting way back to the first week).

- **Edit Today › Your First Week** (`src/today/first-week-prefs.ts`, setting `today.firstweek`): shown for the seven
  days after setup, under Your Morning Card. Two switches, on to start: *Your First Week* (today's small step; on day
  one, Your Blueprint) and the setup's daily test card (*Quick Jump Test*, or the test the setup chose). A coach-only
  setup has one switch, *Your Blueprint*. The two cards still sit above the layout's top while they show.
- With the test card off, the test is still logged in the check-in, and Do Next asks for it as it does after the week.
- **You › Your first week** (`#/today/first`): a lasting row for every setup but coach-only: "Day N of 7" during the
  week, then "The seven first steps and the week in short". The week's screens open as before (day 7 after the week).

## Opening Today, Option B: layouts by profile (1.10.0-alpha.65)

The second of Nova's two builds (board 160). Everything of Option A stays (the morning card, one line for one-time
cards, the pictures for a second open, Edit Today's morning switches, Your Cards at the bottom), except that a layout,
not the first three of your list, sets the top of Today (`src/today/layouts.ts`):

| Layout | For | The top, under the morning card |
|---|---|---|
| Athlete | main goal athlete | Three for Today, Cardio Load, Night Signals |
| Healthy long life | main goal longevity | Today's Priorities (staging builds), Biological Age, Do Next |
| Busy mornings | everyday, kept simple, or no setup | Three for Today |
| Coach | main goal coach | Explore the Framework, and no other cards |

- The layout comes from the answers at the start until you choose one: You › Today's Layout (`#/you/layout`), or
  "Start From a Layout" in Edit Today. Saved as `today.layout`, so a backup carries it.
- Within a layout the top stays as it is (locked in Edit Today); the cards under it follow your own order, and you
  hide them or move them there. Their places in your list are kept, so another layout finds them where they were.
- The morning card, and anything to do with safety, still comes first: on a day this morning's guardrail shows,
  Three for Today goes above the layout's top.

## Opening Today, Option A: the morning card and Your Top Three (1.10.0-alpha.64)

Nova, 23 December, on boards 157–161: show last night's numbers before the check-in; the week line only; the first
name in the greeting; "Let's do two builds one after the other, first with option A, second with option B. For both
the 'Your Cards' card should be moved at the bottom of the screen." This is Option A, in every build.

- **The morning card** (`BriefingCard` in `src/screens/TodayCards.tsx`, `src/today/morning.ts`): before the check-in
  it greets you by the hour, with your first name from Profile ("Good morning, Sam · 07:05"; "· Game prep" on a match
  day), names the day and its session ("Training day: 60 min at 17:30", "Rest day"), and puts the check-in button
  right under its line. Then last night's numbers from the watch, "N of K days on plan this week" (days before today,
  from Monday; nothing on a Monday; no streak) and the next timed step of the day ("Next: Breakfast · 07:30"; staging
  builds take it from the Playbook's timed rules). After the check-in it is the briefing, as before.
- **Your Top Three** are the first three of your cards, under their own heading; the rest follow under "More for
  Today". Any card can be one. Three for Today is now one of the cards (first by default, and always first on a day
  this morning's guardrail shows); it cannot be switched off, because the guardrail shows in it. Today in Motion is a
  card too (fourth by default) and is one line until the day's first workout.
- **Edit Today** (`src/screens/FocusEdit.tsx`): the cards that always come first when they apply (feeling unwell,
  values to watch, the guardrail) shown locked; switches for what the morning card shows (the session, the numbers,
  the week, the next step, the first name); your cards numbered 1–3, then "Then, More for Today".
- **One line for one-time cards:** what moved in the app, the weekly health check, the setup line and tailoring wait
  behind "N things for you".
- **No empty boxes on a second open:** each card's look today is kept on the phone (localStorage, `mi-<mode>-snap-`,
  no ids or test hooks in it) and drawn, inert and hidden from screen readers, for up to 4 s while the card loads
  (`lazyPart(..., { snap })` in `src/app/lazy.tsx`). Never yesterday's.
- **Your Cards** is the last card on Today.
- Stored card lists move once: Three for Today goes first and Today in Motion fourth (`withDayCards`,
  `today.focus.daycards`); coach-only lists are left as they are.

## Wording checks, who made the grades, and Baseline 2 restored on every build (1.10.0-alpha.63, staging)

Nova, 23 December: "Go ahead with alpha.63 as if everything checks in". Three items of the strategy document that the
earlier lifestyle builds had not done:

- **One list of wording rules** (`src/content/wording.ts`): no diagnosis said to you, no promised outcome, no 0–100
  score, no advice set by sex (targets only: evidence texts name the people a study enrolled), and causal words as a
  warning. The lifestyle converter (`npm run lifestyle`) now checks the workbook's own texts against it and stops the
  build on a hit, as on a formula error. On v03 it stops: 11 targets give amounts by sex (fibre, protein, potassium,
  water, energy availability), for workbook v04 to drop. The shipped pack is unchanged; `reports/lifestyle-v03-wording-check.md`
  is the check's report.
- **Targets on the screens** (`targetText` in `src/lifestyle/view.ts`): the parts that set an amount by sex are taken
  out, the way alcohol is ("EFSA: 25 g/day", not "US: 38 g male, 25 g female"). `tests/unit/wording.test.ts` checks
  everything the lifestyle screens show against the rules.
- **Who made the grades:** the Playbook and an action's page say that the lifestyle grades were made and rechecked by
  AI agents and that no human expert has reviewed them yet; Plan › Day, Train › Recovery and Map's lifestyle three
  carry the short form. Until the expert review is done.
- **Baseline 2 restored on every build** (`e2e/baseline2.staging.spec.ts`): the demo backup made by the Baseline 2 app
  (database version 5; `tests/fixtures/baseline-2/`, made-up data, plain squares for skin photos, SHA-256 pinned) is
  restored into a fresh install. Every row must come back, and the tiles, capacities and categories must read as in
  alpha.62 (`expected.json`). The demo kit's tile and map readers moved to `e2e/demo-helpers.ts`.

## The daily layer: Three for Today, Plan, Train and Map from the Playbook (1.10.0-alpha.62, staging)

Nova, 23 December: "Let's go with Phase 4", boards first; then "Go" on boards 151–155 with five answers. Lifestyle
phase 4 brings the Playbook's ranking into the day (staging builds only; `src/lifestyle/daily.ts`).

- **Your bedtime** (`src/today/anchors.ts`): the median sleep start of the last 14 nights from your watch, with at
  least 7 nights, rounded to 5 minutes; the wake time the median sleep end of the same nights. Otherwise Plan's own
  times. Plan › Day, Three for Today, Stack › Timing and the stack's day plan all use the times that apply
  (`anchorsOn` in `src/screens/DayPlan.tsx`). Stack › Timing shows the measured times beside Plan's.
- **Caffeine, one rule:** last caffeine 9 h before bed for every dose (Nova: "use only 9 h"); until alpha.62, 200 mg
  or more asked for 13 h. This holds in every build (`src/today/caffeine.ts`).
- **Three for Today** (board 151): the three slots stay. Train keeps the plan's session and names the Playbook workout
  it serves; Food leads with the best-ranked food action (the match-day meal first on a match day); the third with the
  best-ranked sleep or light action, timed from your bedtime. Each says where it comes from, with grade and rank, and
  Swap brings the next that fits. Guardrails still win: the sleep guardrail's action comes first, and a Recover
  morning keeps the easy session with no workout behind it.
- **The day fit** (boards 151 and 155, agreed by Nova): a rest day leaves the workouts for another day, a Recover
  morning keeps only easy actions, a match day puts the match first, an action that asks for a clinician first never
  fills a slot (`fitsDay` in `src/lifestyle/playbook.ts`). Today's Priorities uses the same rules, and while a
  guardrail shows it waits.
- **Plan › Day, Your Day, Timed** (board 152): your bedtime, then wake, daylight early, lunch (the day's largest meal,
  Nova) and a short walk, last caffeine, carbohydrate 1 to 4 h before a session and a meal with carbohydrate and 20 to
  40 g protein after it, lights dim 3 h before bed, finish eating 2 h before bed, lights out with your age's sleep
  target. Each row has the workbook's grade and opens its Playbook action.
- **Train › Recovery** (board 153): sauna, cold water and contrast carry the workbook's grade, source count, verdict,
  the trials' dose and the first safety line, or the gate for your age and safety check. Altitude joins the list.
- **Map › a category** (board 154): the workbook's three lifestyle actions for the category, with the category's grade
  and effect size, your rank, and whether it is adapted, before the foods and supplements.
- **The engine runs once** per data version and day for all of these (`loadPlaybook` in `src/lifestyle/use.ts`), in
  its own chunk.

## The Playbook, and Stack, Foods and Map on workbook v03 (1.10.0-alpha.61, staging)

Nova, 23 December: "Let's go with Phase 3", in one build with Phase 2. Lifestyle phase 2 builds the Playbook (design
boards 139–145, staging only); phase 3 moves Stack, Foods and Map to the merged workbook
`MetabolicMarkers_Nutrients_SuperFoods_Supplements_v03.xlsx` and adds its food and supplement rules to the Playbook.

- **Data pack v10, schema 2** (`npm run datapack2 -- --workbook <path> --pack v10`, `tools/build-datapack-v2.mjs`,
  `schema/datapack-2.schema.json`): 175 items (64 supplements, 13 food powders, 95 foods, 3 practices), the ten verdict
  words, stack roles, 422 graded rows, 368 specific markers with their clinical validity (13 the workbook removed are
  listed apart), 1,209 sources that pass the screen (of 3,220 screened; 1,053 counted), the 119 Lifestyle x Food &
  Supps rules. Checks: every item's 61 per-day nutrient columns against Composition per g × amount, stack parity
  (168 totals, largest difference 2.7e-16), flags against role and NSF status, the ≥5 rule for every verdict but
  Insufficient evidence. v09's 75 IDs name the same items. Fields no screen shows stay in the workbook (listed in
  `reports/datapack-v10.md`). Pack size: 408 KB gzipped, so schema-2 packs have a 450 KB budget (schema 1: 150 KB).
  `tools/build-datapack.mjs` still builds schema-1 packs.
- **Verdicts in one place** (`src/content/verdicts.ts`): order, words, pill colours, item types, the stack role.
- **Stack, Nova's choice "flag, keep as is"** (`src/stack/keep.ts`): when a schema-2 pack replaces an older pack on a
  phone, each stack item whose verdict, stack or daily amount changed keeps the previous pack's place and amount on
  every screen, and Stack shows its old and new verdict, stack and amount and why. "Use v10" or "Keep as it was" adds
  a dated stack row; a dose you set yourself stays yours. A fresh phone gets v10 as it is.
- **Library:** Supplements & powders, Foods and Practices; the verdict filters are those each list uses.
- **Map › a category:** every marker, with its clinical validity (Established, Useful with limits, Research only, Not
  recommended), research-only and not-recommended ones last and greyed (Nova's choice); "What it tells you" folds out.
  Schema-2 markers map to the app's metrics by name (`MARKER_METRICS_BY_NAME`); whole-blood NAD+ left the workbook.
- **Foods** on a category come from the pack's graded rows: grade A and B open, C and D folded, with the amount the
  studies used, the preparation and the main sourcing risk. Foods content v1 (workbook v10) stays for schema-1 packs.
- **The Playbook** (Plan › Playbook; `src/screens/Playbook.tsx`, `src/lifestyle/playbook.ts`, `use.ts`): the safety
  check first; then the top six in the engine's order with grade, status and your number, all ranked actions one tap
  away, the five aims, and what is not for now. One action: your number, the target for your age, how it is adapted,
  where it helps most, the workbook's food and supplement rules for items it recommends or stacks, or that are in your
  stack (Nova's choice), what to track, what to take care with, and 1 to 5 stars with a note. Rank and grade only. A
  reason that comes from one of your safety answers is never shown, only that the safety check led to it.
- **You:** Your two goals, Safety check, Habits check, Monthly check-in. **Inbox:** the monthly questions, once the
  safety check is done. **My Focus:** Today's Priorities (optional; Calm mode hides it).

## Welcome screen 1 in 3D, a trial; no alcohol anywhere (1.10.0-alpha.60)

Nova, 23 December: "lets have a build with only the first Welcoming card in 3D. If that will pass will go further or
reverse back." And: alcohol has no place in the app, so it is not mentioned anywhere.

- **Screen 1's map in 3D** (`src/screens/welcome/map3d.ts`, WebGL2, no library): the capacities, their cell systems
  and the biomarker categories as three rings of light; the chosen capacity's links glow, a slow light runs along
  them, the drawing turns gently and can be turned with a finger. The links come from the app's data
  (`src/health/capacities.ts`, `capacity-links.ts`, `src/markers/network.ts`), and a unit test checks that each
  capacity names exactly what the drawn map names (`tests/unit/welcome-3d.test.ts`).
- **Still buttons:** the six capacities are a fixed row of buttons above the drawing, never moving targets; tapping
  and the keyboard work as before. The drawing's labels are hidden from screen readers; the map's group label says
  what is linked, as before.
- **Where it shows:** only with WebGL2 and Reduce Motion off. Without WebGL2, with Reduce Motion, or if the drawing
  fails to start, the drawn map (board 68) shows as before. It draws only while on screen. Screens 2 to 4 and all
  wording are unchanged.
- **No alcohol:** the habits check has 7 questions; the workbook's alcohol action (A2) is dropped after ranking;
  `appText` (`src/lifestyle/view.ts`) removes every sentence or clause about it from workbook texts before a screen
  shows them; the night heart rate warning reads "travel or stress can do this".

## Lifestyle phase 1: the workbook's engine, ported and proven (1.10.0-alpha.59, staging only)

Nova, 23 December: "Let's go with Phase 1". The strategy (Claude Docs, "Lifestyle intelligence: strategy and integration with Baseline 2")
ports workbook `MetabolicMarkers_Nutrients_SuperFoods_Supplements_v03.xlsx` (sheets Lifestyle Engine, Lifestyle
Priorities, Profile Cut-offs, Scoring Rules, Lifestyle x Categories, Age & Safety Gates) and proves it before any
screen uses it. No screen changes in this build.

- **The pack** (`npm run lifestyle -- --workbook <path>`, `tools/build-lifestyle.mjs`): reads Excel's saved values
  (never writes to the workbook), checks every formula has a value, reads the habit links and target texts from the
  formulas, fingerprints each formula block, runs the engine on the workbook's saved example against Excel's own
  results, and validates against `schema/lifestyle.schema.json`. Output `staging-data/lifestyle-v03.json` (74 inputs,
  53 actions, 33 categories, 207 gates) and its pointer `staging-data/lifestyle.json`. Report: `reports/lifestyle-v03.md`.
- **The engine** (`src/lifestyle/engine.ts`): the workbook's ranking, value for value: need per category, habit gap,
  role and safety gate, the six largest need × points, the top 15, the aims, the category lists, the clinician and
  blocked lists. The leverage number stays inside; screens will show rank and grade only. `PORTED_FINGERPRINT` names
  the formulas it was ported from: a pack whose formulas differ is refused.
- **Proof** (`tests/unit/lifestyle-engine.test.ts`): the five example people A to E, every action's score, rank and
  texts, against LibreOffice's recalculation of the workbook (`scripts/lifestyle-golden.py` writes
  `tests/fixtures/lifestyle/golden-*.json`; LibreOffice matched Excel on example C, all 53 actions).
- **Inputs** (`src/lifestyle/inputs.ts`, pure; `src/lifestyle/read.ts` reads the phone's database): 41 of the 74
  inputs from labs, DEXA, Withings, Polar, workouts, sleep, HRV, nutrition and your answers, each from a window (labs
  12 months, sleep 14 nights, activity 28 days, HRV 7 nights against your previous 60…) and with where it came from.
  HOMA-IR (Matthews 1985) and FIB-4 (Sterling 2006) are worked out from the same draw. The other 33 are listed with
  the reason in `NOT_MAPPED`; they count as "No data", as in the workbook.
- **Answers** (`lifestyleAnswers`, personal database version 6): the 8-question habits check, the 6-flag safety check
  and the monthly check-in (set C). They go into backups. Restoring an older backup clears the answers it does not hold.
- **What the app shows** (`src/lifestyle/view.ts`): actions of "Microbiome & oral care" (B1–B4) are dropped after
  ranking (decision 9), so the others keep the workbook's order.
- **Staging only:** the pack goes into staging builds (`data/lifestyle-v03.json`, precached, 80 KB budget) and is
  loaded into memory with its SHA-256 checked (`src/lifestyle/load.ts`). Production builds carry neither, and
  `scripts/budget.mjs` fails one that does.
- **Demo kit:** `LIFESTYLE_ANSWERS` in `scripts/demo-kit.ts`, written into the demo backup like the skin checks.

## Calm mode in the card editor, a solid Confirm, tiles that fit, and tablet sizes (1.10.0-alpha.58)

Nova, 22 December, after Cardio Load went missing from Today on the iPad: "Cardio Load stay hidden in Calm mode.
Cardio Load, shows a load and a range, and a score." Calm mode (You) hid it as designed since alpha.44, but nothing in
the card editor said so. The test plan (Claude Docs, "Metabolic Intelligence PWA: test plan") lists the gaps this
build closes first.

- **Calm mode stays as it is:** it hides Your Numbers, Night Signals and Cardio Load, and shows Your Four Weeks
  (`CALM_HIDES` in `src/today/focus.ts`, now one list for Today and the editor).
- **The card editor says so** (`src/screens/FocusEdit.tsx`): with Calm mode on, a note at the top ("Your Numbers,
  Night Signals and Cardio Load stay off Today even when ticked"), a "Turn Calm mode off" button, and "Hidden while Calm
  mode is on" under each of the three cards, ticked or not.
- **Today names the hidden cards** (`src/screens/Today.tsx`): "Calm mode is on: Your Numbers, Night Signals and Cardio
  Load are hidden." in place of "3 daily-score cards hidden"; only the cards you ticked are named.
- **Confirm stays solid:** the editor's sticky Confirm, disabled until something changes, was see-through (opacity
  0.5) and showed the list scrolling under it. It now has a solid muted colour (`.pickbar__go.btn:disabled`).
- **Bio-age tiles fit:** the Skin tile spans two columns when its word has more than 10 letters ("Accomplishment"),
  and the demo-kit test now checks that nothing in any tile reaches past the tile's edge. Vascular's "about 47 y"
  reaches 4 px into its tile's padding at phone size (Pixel 7) but stops short of the edge, so it is unchanged.
- **Tablet and desktop sizes:** three Playwright projects in Chromium: `chromium-ipad` (820 × 1180),
  `chromium-ipad-pro` (1024 × 1366, side rail) and `chromium-desktop` (1280 × 800). They run `e2e/wide.spec.ts` (13
  screens fit the width; the tabs and Add keep clear of each other and of the content; Confirm on screen and solid;
  Calm mode on Today) and the My Focus, Calm mode, navigation and frame specs. Safari itself is still not run.
- **Tests:** `tests/unit/focus.test.ts` (+3), `e2e/focus.spec.ts` (+1), `e2e/build4.spec.ts` (the note's new
  wording; the phone-only test skips from 1024 px), `e2e/demo-kit.staging.spec.ts` (Skin spans two columns; no tile
  cuts its text), `e2e/wide.spec.ts` (3 tests at 3 sizes).

## Markers for seven more categories, and "No age reference yet" (1.10.0-alpha.57)

Nova, 22 December: "add the 7 testable markers and fix the "needs a test" wording". Map › Categories can now measure 30
of its 32 categories; 6 (Lymphatic Markers) and 35 (Angiogenesis & Capillary Density) have no test a person can get
(biopsy, research assays or clinical imaging only).

- **Nine markers**, each under the marker the data pack names (`src/metrics/labs.ts`, `MARKER_METRICS` in
  `src/markers/categories.ts`):

  | Category | Marker | Tier | Unit |
  |---|---|---|---|
  | 4 Gut Microbiome | Faecal calprotectin | R | µg/g (mg/kg) |
  | 9 Cell Homeostasis | NAD+ (whole blood) | S | µmol/L (µM) |
  | 10 Cytokines & Myokines (also 3 and 31) | IL-6 | S | pg/mL (ng/L) |
  | 17 Respiratory & Acid-Base | SpO₂ at rest; venous bicarbonate | F; R | %; mmol/L (mEq/L) |
  | 30 Antioxidant Defence | GSH:GSSG ratio (whole blood) | S | ratio |
  | 31 Cellular Senescence & SASP | GDF-15 (and IL-6) | S | pg/mL (ng/L) |
  | 33 Ocular & Visual Function | Visual acuity; eye pressure (IOP) | F; R | logMAR; mmHg |

  The units in brackets are other names for the same quantity, taken as they are, so no conversion factor is
  involved. Visual acuity is logMAR only: 0.0 is 6/6 (20/20), and no Snellen fraction is converted.
- **Where they come in:**
  - `labs.csv` takes all nine, by id or alias, and its template lists the seven lab ones.
  - The New lab panel gains four sections: Electrolytes, Gut, Eyes and Ageing tests. Sodium, potassium and the
    epigenetic clocks, which their category pages already sent there, can now be typed too.
  - SpO₂ and visual acuity are on Train › RFD & tests with the other field tests. Acuity's change from its baseline
    is shown in logMAR, not as a percentage of a value that is normally 0, and no change reads "−0%" any more.
- **Warnings** (Values to Watch, the bell, Inbox):
  - a lab test outside the lab's printed range is raised like any other;
  - a SpO₂ under 94% at rest (BTS 2017) or an eye pressure over 21 mmHg (Wang 2018, the Beijing Eye Study) is raised
    when no range was printed;
  - a home SpO₂ alone now loads the ranges, as a lab or scan does;
  - GDF-15, NAD+, GSH:GSSG and visual acuity have no agreed range, so they show as your own trend.
- **"Needs data first" is now "No age reference yet"** (the status pill and Map's count). The line of a measured
  category says what is still missing rather than asking for the test it has:
  - Genetic & Epigenetic: "shown as the clock reports it; no reference by age";
  - Neurotrophic Factors: "IGF-1 against your lab's printed range; no reference by age";
  - Brain Health & Cognition: "no sleep reference by age yet: your own trend".

  Before a first reading they still say what they need.
- **Tests:**
  - `tests/unit/new-markers.test.ts` (11): registration and placement, the unit names both ways, labs.csv, the add
    links, the two ranges and their warnings, the "needs" wording before and after a reading;
  - `e2e/train.spec.ts` (+1): SpO₂ and acuity typed on Train, the logMAR change, categories 17 and 33 measured;
  - `e2e/metabolism.spec.ts`: the new status name;
  - the demo kit now expects 30 of 32.

## The frame toned down (1.10.0-alpha.56)

Nova, 22 December: "My focus cards borders are getting too much of the user focus, instead of the data. Let's tone
them down, make them thinner, in terms of the number of pixels, next come up with a few options colour transitioning
towards light greys." Four options were drawn on a real My Focus card in the staging build (light and dark, with the
corners at twice the size); Nova chose A.

- **The edge (every card on Today, Week, Month and Today's own screens):** one 1-pixel line in place of the card's own
  1-pixel border, a soft coral at the top-left fading into light grey the rest of the way. Before: a 1.5-pixel line of
  coral, then clear, then slate, drawn over the beige border.
- **Unchanged:** the faint grid and the four corner marks, cards elsewhere in the app, and every card's tinted
  background (warnings show by their background, not their border).
- **Not chosen:** B (slate to grey), C (sand to grey, almost no colour), D (A on a half-pixel line, whose rounded
  corners break up in Chrome).
- **Tests:** `e2e/frame.spec.ts` now also checks, in both themes, that each Today card's edge is 1 pixel, ends in the
  light grey, has no clear stretch, and that the card's own border is clear under it.
- The demo kit below ships in this build too (scripts and test only; the app does not use it).

## The demo kit: every Biological age tile, all 8 capacities, 30 of 32 categories (22 December 2026)

For testing and demos (Nova, 21 and 22 December): `demo-data/` holds made-up files for one invented man, born 4 May
1961, who reads well younger than his 65.6 years. Nobody's real data; the skin "photos" are plain squares.
`demo-data/README.md` says how to use it.

- **Biological age:** PhenoAge 48.2, KDM 49.0, DEXA 45.0 (heuristic), Vascular about 47, Skin Accomplishment with fine
  lines down on the last 3 checks. The Skin tile still says "last 2 checks": the rule reads the last two (see Skin,
  Phase 3).
- **Map:** all 8 capacities measured, each above the published value at his age; 30 of the 32 categories measured
  (23 before alpha.57 added markers for seven more), each with an age reference reading younger than his age.
- **Every value is in range:** each lab, scan, field test and cuff value is inside its range, so the newest readings
  raise no warning. The draw a year earlier has total cholesterol 5.4 and vitamin D 70, just outside; the newer draw
  brings both back.
- **The 2 categories no file can light:** 6 and 35 have no test a person can get.
- **`scripts/demo-kit.ts`** writes the five files, dated back from a given day:
  - `labs.csv`: two routine panels a year apart (with bicarbonate and faecal calprotectin), a specialty draw (with
    IL-6, GDF-15, NAD+ and GSH:GSSG) and an eye check;
  - `field-tests.csv`: three rounds of field tests, in the labs.csv layout, with SpO₂ and visual acuity;
  - `dexa.csv`: two scans;
  - `Withings-demo.zip`: a year of weigh-ins with pulse wave velocity, cuff readings and height;
  - `Polar-demo.zip`: fitness, orthostatic and jump tests, and eight weeks of Nightly Recharge and sleep, with no
    workouts.
- **`e2e/demo-kit.staging.spec.ts`** imports them as a person would, sets the birth date and sex, and adds the skin
  checks and noise session straight into the staging database (they come only from the camera). It checks:
  - the five tiles and the methods;
  - 8 of 8 capacities, each reading;
  - 30 of 32 categories, with exactly 6 and 35 left, and no "needs a test" on 19 and 21.

  It then exports a backup with the photos, restores it into a fresh install and checks the same again. With
  `DEMO_OUT` (and `DEMO_END`), it writes the kit and the backup into a folder: that is how `demo-data/` was made.
- **No app change:** the kit only uses Import and Restore.

## The frame on Today, the dial and Cardio Load without legends (1.10.0-alpha.55)

Nova's choices of 22 December, from the Phase 7 "instrument look" drafts (boards 135–138): "1. The frame: on every
Today card. 2. The dial's legend: removed and moved behind the ⓘ. 3. The My Focus Cardio Load card: same, the legend is
removed and moved behind the ⓘ, and also gets the frame."

- **The frame (every Today card):** a coral-to-slate edge, a faint grid and four corner marks on every card of Today,
  Week, Month and Today's own screens (Cardio Load Buildup, the briefing and the rest), in light and dark. Two
  pseudo-elements draw it (`.screen--today .card::before`, `::after` in `src/styles.css`), so no card's markup changes
  and it takes no taps. Cards elsewhere in the app are unchanged.
- **The ⓘ sheets** (`InfoButton` in `src/ui/InfoSheet.tsx`): the browser's own modal dialog, so focus stays in it and
  Escape, the Android back gesture, a tap outside and Close shut it, giving focus back to the ⓘ.
- **Today in Motion (boards 135, 136):** the legend under the dial is gone; an ⓘ beside the title explains the 24
  hours, both rings with the four sleep-stage colours, the middle and your usual. The dial gets a thin bezel with a tick
  each hour (longer at 00, 06, 12 and 18). Workouts are drawn with square ends and thin spikes, one every five minutes,
  so a short workout stays a small notch instead of a round blob. With two or more workouts, the third tile has a bar,
  a segment per workout. The arrows are rounded squares (Week and Month too); a soft glow behind the dial and the pill
  in dark. Week's and Month's legends are unchanged.
- **Cardio Load Buildup (boards 137, 138):** no key under the chart and no swipe hint; the chart's panel has its title,
  an ⓘ (every mark, the band, the five words and what each means) and the two arrows. Each stem ends in a dot; the line's
  three dots glow. Strain and Tolerance take one line each ("Strain · 7-day average").
- **My Focus · Cardio Load:** the frame; the range's reason and the word's meaning move into its ⓘ (with "Today:" and
  today's reason); the card keeps today so far, the word, the range bar and sentence, the last 28 days, and Strain and
  Tolerance beside their colours. The card is a section with one link stretched over it, so the ⓘ is not a button
  inside a link. With no word yet, "Needs 3 workouts in 28 days for Polar's word" stays on the card.
- **Fixed: a swipe row moved by itself** (`src/ui/hands.ts`). A swipe row (Today, Week and Month in Motion, and the
  Buildup's strip) took any settled scroll as a choice, so a scroll the browser made by itself (a full-page capture)
  landed Today in Motion on yesterday. A landing now counts only within 1.5 seconds of a touch, a pointer press, a
  wheel turn or a key on the row, or its own arrows; otherwise the row goes back where it was. In alpha.53 and 54.
- **Budget:** CSS 14.8 of 15 KB; activity CSS 2.7 of 3; cardio load CSS 2.2 of 2.5; a new line for the sheet's
  styles, `info sheet CSS`, 0.7 of 1 KB.
- **Tests:** `e2e/frame.spec.ts` (2: every card framed on Today, Week, Month and the Buildup, none on Plan, light and
  dark); `e2e/motion.spec.ts` (+2: the dial without a legend, the bezel, square ends, the third tile's bar, the ⓘ with
  axe; a scroll the person did not make keeps today); `e2e/cardio-buildup.spec.ts` (+2: no key, the sheet with every
  word, closed three ways, focus back, axe; the scroll guard); `e2e/cardio.spec.ts` (the card's ⓘ holds the reason and
  the meaning).

## Cardio Load Buildup and the new Cardio Load card (1.10.0-alpha.54)

Nova's choices of 21 December, from the Phase 7 Cardio Load drafts (boards 129–134): "1. Draft A; 2. Polar Fixed;
3. Tolerance Band - ON 4. New My Focus Card".

- **Today › Cardio Load Buildup (Draft A, boards 129–131, 134):** opened from the My Focus card, from Week's Cardio
  Load line and from Plan › Workouts (`#/today/cardio`, `src/screens/CardioBuildup.tsx`).
  - **The chart** (`CardioPlot` in `src/screens/cardio-chart.tsx`): each day's Cardio Load as a stem, Strain (7 days)
    and Tolerance (28 days) as lines, a light band round Tolerance where Maintaining (0.8–1.0 of Tolerance) and
    Productive (1.0–1.3) fall, the first of each month as a dashed line named under the axis ("December 2026"), and
    each week (Monday to Sunday) as a bar coloured by its word, with a key. Lines and band run only through days that
    have a word (3 workouts with a load in 28 days), as every other screen shows Strain and Tolerance only then.
  - **Polar's fixed scale:** 0 to 300 in steps of 60, raised to the next hundred only when a day of the history is
    above 300 (`fixedTop`), so no stem is cut and the scale never moves while the days do.
  - **The line:** fixed two thirds across, as on Polar; 35 days across. The days move under it in a native horizontal
    scroller with one snap point per day; the values under the chart follow the line while the days move, and when
    they settle the tick plays (Settings › Your App › Vibrate on swipe) and the date and word are read out. Arrows step
    a day; the strip is a slider for the keyboard (← →, Page Up and Down for a week, Home and End). Quick presses add
    up. Days after today are hatched, "still to come". Two years back at most (`BUILDUP_DAYS`). The day under the line
    is kept while you open a workout and come back.
  - **Under the line:** the date in words ("Wed 7 Oct 2026"; today, "Today, Mon 21 Dec"), the word with its meaning
    (`WORD_MEANS`), the day's Cardio Load, Strain and Tolerance with what each is, and the workouts that made the
    day's load, each with Polar's five steps as dots and in words ("low for you · 21"), opening its own page.
  - **Waiting states:** with fewer than 3 workouts in 28 days, "Not enough yet" and how many so far, stems only; with
    workouts waiting for the heart-rate settings, a notice and the settings link, stems only; with no workout with a
    load, a notice and the settings link.
- **The numbers are the same everywhere:** `cardioDays` in `src/train/cardio.ts` works out every day with the same sums
  in the same order as `strainTolerance`, which My Focus, Week and Workouts use; `stepFor` gives each workout's step
  as Workouts does.
- **My Focus · Cardio Load (board 133):** the word as a pill beside the title, today so far, today's range as a bar
  with today's mark on it, the range sentence ending "Today so far is in it" (or above, or below), the last 28 days
  small on the same fixed scale, the word's meaning, Strain and Tolerance, and "Cardio Load Buildup ›". The whole card
  opens the Buildup (it opened Plan › Workouts before). Its waiting states are unchanged.
- **Budget:** a new line for the Buildup's and the card's styles, `cardio load CSS`, 2.5 KB (1.9 used).
- **Tests:** `tests/unit/cardio.test.ts` (+4: every day of 300 made-up days equal to `strainTolerance`, all five words
  seen; removed rows and workouts without a load left out; the fixed scale; the step as Workouts gives it);
  `e2e/cardio-buildup.spec.ts` (4); `e2e/cardio.spec.ts` and `e2e/evening.spec.ts` updated for the card.

## Swiping between days, weeks and months, and the week to share (1.10.0-alpha.53)

Nova's go of 21 December: "Build the Swiping to earlier days, weeks and months" and "Keep the share card".

- **Swiping (Today, Week, Month):** a swipe to the right brings the day, week or month before; to the left, the one
  after, never past today. Each card is a row of three pages (before, this one, after) in a native horizontal scroller
  with scroll snap, one page per swipe; where a swipe settles exactly on a page, that page becomes the one in view and
  the row re-centres on it with nothing moving (`Pager` in `src/screens/Motion.tsx`). `scrollend` tells when a swipe
  has settled where the browser has it, a pause in scrolling elsewhere. The row stays on its page through a width
  change (turning the phone).
  - **Arrows** under each card's title step the same way without a swipe, and a polite live region reads out the new
    day, week or month (WCAG 2.2: a way that needs no swipe and no drag). Two or more steps back, a "Back to today",
    "this week" or "this month" link jumps home.
  - **Only the page in view** can be reached by keyboard and screen reader: the others are `inert`. Its height sets
    the row's.
  - **How far back:** to the first stored workout or night (`firstDay`, `backTo` in `src/today/motion.ts`); the sync
    reaches 30 days back, older days come from imports.
  - **Past periods:** a past day is drawn whole (no hand, no hatching), titled "Yesterday in Motion" or by its weekday,
    with "No workout that day" and "asleep the night before". Your usual is as of that day. Weeks and months come from
    `weekAt` and `monthAt`; the week and month still open on last week or last month while this one has no workout
    yet (`startWeek`, `startMonth`). A week or month without workouts says so: "No workouts".
  - **The tick:** a short vibration when a swipe lands on another page, on Android (Chrome and the Android app);
    iPhone browsers cannot vibrate. On by default; Settings › Your App › Vibrate on swipe turns it off
    (`src/today/haptics.ts`).
  - **Not built:** dragging along the week's bars to scrub through its days; it would compete with the swipe on the
    same chart.
- **The share card (board 128):** "Share this week as a picture" under the week card opens Today › Week › Share: the
  week in view as a 1080-pixel square picture, drawn on the phone (`src/screens/share-card.ts`) from `shareCardOf`:
  the week's numbers and dates only, no name, no health record, no link back. Share opens the phone's share sheet
  with one PNG; where there is no share sheet, the picture is saved to downloads. Nothing leaves the phone otherwise.
- **Budget:** the activity styles went to 2.5 KB of a budget raised from 2.5 to 3 KB.
- **Tests:**
  - `tests/unit/motion.test.ts` (17): how far back, any week and month by offset (the same numbers as before), the
    share card's contents.
  - `e2e/motion.spec.ts` (13): swiping with touch events on Today (yesterday, the arrows, back to today, nothing past
    today, the tick, only the page in view reachable, axe); the tick switched off in Settings; weeks and months back
    to the first workout and no further; nothing to swipe with nothing stored; sharing with no share sheet (a
    1080 × 1080 PNG saved) and with one (one PNG handed over).

## Today's 24-hour dial and the week's chart (1.10.0-alpha.52)

Nova's visual upgrade of Phase 7, chosen on 21 December from the drafts on the design page (boards 122–128): Today in
Motion becomes the 24-hour dial (board 127), and the week a chart of plain bars (boards 122, 123). The numbers and the
rules are alpha.51's; only how they are drawn changes. The new look is on these two cards only.

- **Today in Motion (board 127):** today as a clock, midnight at the top.
  - The inner ring is last night by stage; the outer ring holds the day's workouts, with heart rate as spikes in
    5-minute steps (each step's highest, so the peak always shows), a heart at each workout's peak and the day's
    highest peak by number. The rest of the day is hatched, and a hand marks now.
  - The middle holds the day's number (kilometres, or the peak in bpm, or last night's sleep before a workout); below
    the dial, a pill with the difference from your usual opens By Sport.
  - Three tiles, each with a small picture: calories (in all and active), last night (by stage), the workout (from
    average to peak).
  - The peak's number goes outward, above, below or inward of its heart: the first place on the card that touches no
    spike (`peakLabel`).
- **The week (boards 122, 123):**
  - A labelled heart-rate scale in steps of 20 bpm, with room above the highest peak (`pulseScale`). Each day with a
    workout: a plain bar from the average to the peak of its highest-peak workout (`dayPulse`), the heart and the
    peak's value above the bar, apart from it, and your usual peak for that sport dashed. Nova's change: no rounded
    ends, no dot.
  - A distance lane above it only in a week with distance, with your usual for the sport dashed.
  - Under each day: its time moving, or "rest". The headline is the week's kilometres, or its workouts when none has
    distance; the line under it says what happened, never what is missing.
  - Tiles: the longest and the highest peak, each beside your usual; active kcal by day; time by sport; sleep by
    night. No tile shows a zero: the distance tile comes only with distance.
- **The look:** the two cards have their own surface (a warm glow in light, dark glass in dark) and a glow on the
  data in dark only. Colours use `light-dark()`, which the build turns into variables for older browsers.
- **Budget:** the activity styles' budget went from 2 to 2.5 KB (now 2.2 KB); they load only with these screens.
- **Not changed:** the month (board 119), By Sport (120), Health Connect's card (121) and the rules.
- **Tests:**
  - `tests/unit/motion.test.ts` (13): adds 5-minute heart rate, the day's highest-peak workout, and the scale.
  - `e2e/motion.spec.ts` (7, rewritten): the dial with its tiles; one number and one usual on Today, the week, the
    month and By Sport, light and dark; a day without distance (and the week without a distance lane); two workouts
    today; the morning before a workout; no watch; a peak at the dial's edge, its number on the card and off every
    spike.
  - `e2e/healthconnect.spec.ts`: Today's dial after a sync.

## Daily activity from the app's own sync (1.10.0-alpha.51)

Design Phase 7 (boards 117–121, revised 21 December): Polar Flow's Day, Week and Month, rebuilt from what the
Android app's Health Connect sync already brings. Nothing to do outside the app: it syncs on open, and Sync now brings
anything newer. Where Health Connect has nothing, the screens show nothing rather than an estimate.

- **No steps:** the app's sync does not read them, so they are not used. Staging alpha.50 read them from Health
  Connect's file export; that reader (`hc-steps.ts`) and its pipeline rule are gone. The `steps` metric stays in the
  registry, so steps stored by alpha.50 still show where they were.
- **The day's measure** (`src/today/motion.ts`):
  - **A workout with distance** shows its kilometres. Polar Flow writes distance for hiking, cycling, jogging and
    other outdoor sports.
  - **One without** shows its peak heart rate.
  - **A day:** its kilometres added up; with none, its highest peak; with neither, nothing.
- **Your usual, by sport:** the middle of that sport's 8 workouts before the day, once there are 3. Kilometres to
  0.1, peaks to the beat. The Today tile, the week, the month and Your Usual by Sport all take it from there, so
  they agree. A difference in words ("1.8 km more than your usual hike, 9.4"), never a percentage, a goal or a score.
- **Today › Today in Motion** (board 117): today as far as synced, under the morning briefing.
  - A strip of last night by stage, today's workouts with their heart rate, peak and kilometres, a "now" line and
    the hours still to come hatched. The labels move so that none sits on another.
  - Four tiles: kilometres or peak beside your usual (it opens By Sport), the workout's calories in all and active,
    last night's sleep with bed and wake times, and the workout's time with its peak and average.
  - Before a workout today: "No workout yet today". Without a watch and without data: "Comes with a watch".
  - The source line says when the app last synced.
- **Today › Week** (board 118) and **Month** (board 119): kilometres, or the peak on days without distance, day by
  day; the totals; sleep night by night and the week's workouts; the month week by week. With no workout yet this
  week, last week; on the 1st, last month.
- **Your Usual, by Sport** (`#/today/sport`, board 120): your latest workout with a measure against its 8 before,
  the month by sport with each usual, and where the numbers come from and what is not used.
- **Markers › Inputs › Health Connect** (board 121, in the Android app): What Came In Today (each workout with its distance or peak, and the
  night) and "Nothing to do outside the app".
- **Kept from alpha.50:**
  - workouts keep their total calories beside the active ones (`kcalTotal`);
  - when each sleep stage was (`sleepStages`, database version 5), for the strip;
  - Health Connect's file export can still be imported, without steps;
  - the import flow loads on first use (shell 131.6 KB).
- **Tests:**
  - `tests/unit/motion.test.ts` (10): the measure, kilometres adding up, your usual by sport (with fewer than 3),
    the wording, the strip, the week and last week, the month week by week, and By Sport with the same usual.
  - `tests/unit/hc-export.test.ts`: steps left out, stages stored once and undone, total calories joining stored
    workouts.
  - `e2e/motion.spec.ts` (6): board 117's tiles and strip; one number and one usual on Today, Week, Month and By
    Sport, in light and dark; a day without distance; before a workout; no watch; a workout that ended just before
    the app opened (labels kept apart).
  - `e2e/healthconnect.spec.ts`: What Came In Today after a sync and gone after Undo; Today in Motion from the sync.

## The guided first week and Do Next (1.10.0-alpha.49)

Design Phase 3 (boards 82–85) and Phase 5's Do Next (board 93) with the Add sheet's next best reading (board 94).

- **Your First Week** (board 82): from the first reading, or from day 2, My Focus's blueprint card gives way to a
  seven-step list, one small step a day, with today's step highlighted and its button below. The quick test card
  stays under it. A coach-only setup keeps the blueprint.
- **The steps**:
  1. **First category filled**: the first reading, from the watch or the quick test, and the category it landed in.
  2. **First age comparison**: the onboarding's first bars beside 25 and your age.
  3. **Third night** (watch) or **third check-in**.
  4. **Your usual diet**.
  5. **Fifth night** (watch) or the quick test's **second reading**.
  6. **Your stack**. Left out under 18 (board 115).
  7. **Your first week**.
- **Ticks:** steps 2 and 7 tick once their screen has been seen with something to show; the others tick from your
  data.
- **Day 1** (`#/today/first/1`, board 83): the category page, with a banner on top, the next day's step under the
  markers, and Back to Today.
- **Day 2** (`#/today/first/2`, board 84): the marker beside the value at 25 and for your age, worded as board 84
  does ("17.3 ms above the value for 55–64, and 3.3 ms below the value at 25"), with the study and a link to the
  category's foods and supplements. No verdict.
- **Day 7** (`#/today/first/7`, board 85 as built): the first week, not a first pattern, because the pattern needs 14
  mornings (decided with Nova on 2026-12-20). It shows the last seven mornings of the day pairs' lead measure, how many
  are left to 14, and the baselines the briefing builds. Without a watch, it shows what a watch adds.
- **The watch's steps follow the briefing:** the 7-day HRV starts at 3 nights and your usual range at 14. Board 82's
  "band set at 5 nights" predates that rule, so day 5 says the range builds.
- **Do Next** (board 93): a My Focus card, after Yesterday → Today, with your next best reading worked out the same
  way as Map › your capacity: the same rows, science, capacity and rule. Before anything behind the capacity is
  measured, it is the quick test. In the first week that is already the list's step, so Do Next waits. Saved card
  lists get it once, after Yesterday → Today; coach-only lists do not.
- **Add** (board 94): the sheet opens on the same next best reading, with the morning check-in under it. A coach-only
  or kept setup has none, so the check-in leads as before.
- **Styles:** the first week's and Do Next's styles load with them (`first-week.css`, new 2 KB budget line), including
  their own tier chip, so they never depend on the Map's styles being loaded.
- **Tests:**
  - `tests/unit/first-week.test.ts` (8): the steps with and without a watch and under 18, today's step, board 84's
    line, day 7's words, and the first bars' metrics against the science pack.
  - `e2e/first-week.spec.ts` (8): day 2 from list to comparison; day 1 from blueprint to category; no watch to day 7;
    day 7 with a watch in dark mode; under 18; coach only; Do Next, Add and Map naming the same reading before and
    after it is measured; the first node.

## Navigation build 3: Map with four lenses (1.10.0-alpha.43)

Build 3 of Phase 5's navigation blueprint (boards 88, 95 and 96): Health Score, Body, Bio-age, Markers, Systems,
Metabolism and Network become one Map tab, seen through four lenses. Sorted lists with a breadcrumb lead; the graph
is the overview.

- **Lenses** (`src/screens/MapHead.tsx`): Capacities, Categories, Bio-age and Body, under the header of Today and Plan.
- **Capacities** (`src/screens/HealthScore.tsx`):
  - **Opening Map:** it opens on your capacity, the one onboarding's plan leans on (`yourCapacity` in
    `src/health/capacity-links.ts`). Without one, it opens on all 8.
  - **Breadcrumb:** "Map › Athletic Drive". "Map" goes up to all 8 (Health Score until now, `#/markers/caps`).
  - **The overview graph** (`src/screens/MapGraph.tsx`): the 8 capacities across the top, the chosen one's cell
    systems in the middle, the categories that feed it at the bottom. A category is filled once one of its markers
    has a reading and dashed until then. Every node is a link: a capacity opens its list, a system its Library page,
    a category its page. The graph replaces "How It Connects" (board 77) and does the Network view's job of showing
    the links.
  - **The categories behind the capacity:**
    - order: measured first, then the easiest to measure (home, lab, specialty, research);
    - each row: how fresh it is, how it links (directly or through a cell system), and which other capacities it feeds.
  - **Kept from Health Score's page:** your measurement beside the values at 25 and at your age, with its source, now
    with where it came from; the systems behind it; "Light Your First Node".
  - **Systems:** Cell Systems is one level down (`#/markers/systems`, "All 20 ›").
- **Categories** (`src/screens/Map.tsx`):
  - **Which ones:** with a capacity of yours, "Your Categories" (the ones behind it) or "All 32". All 32 come in seven
    families (`src/markers/families.ts`) under the status counts.
  - **Each row:** how fresh it is, its headline (as the Metabolism list had it), and a chip for the easiest way to
    measure it.
  - **Your Values:** the old Markers list (`src/screens/Values.tsx`) is one level down, at `#/markers/values`. Each
    value says its source, its date and, when a new one is due, "due now" or "overdue".
- **A category's page** (`#/markers/cat/<id>`, board 96, `CategoryScreen` in `src/screens/Metabolism.tsx`):
  - **Breadcrumb and Back:** to the capacity or the Categories lens it was opened from.
  - **Where You Stand:** your readings beside the values at 25 and at your age, then three signals: the reference's
    source, who was studied, and the urgency from Values to Watch ("No alert" or what the alert says).
  - **Markers:** measured first, each with its tier and whether it has values by age, and Add where the app records it.
  - **Where It Came From:** each value's source, number of readings, last reading and freshness.
  - **What the Evidence Says:** the data pack's best grade, the number graded and how many at grade A. Then, as
    before: what moves it, the limits, what it reflects, and the cell systems.
- **Provenance and freshness** (`src/markers/provenance.ts`):
  - **Due dates:** they come from the Inputs hub's "due after" days for the value's source (watch 2 days, scale 10,
    labs 122, DEXA 365, diet 14).
  - **No due date:** field tests and check-in answers only show their age.
- **Body and Bio-age:**
  - **Body:** body composition, how your body feels today, and where to add a scale reading or a DEXA scan.
  - **Bio-age:** the Bio-age screen with the lenses.
- **Today:** "Also on Today" left Your Cards. The Health Score, Metabolism, Body and Bio-age cards open their places
  in Map.
- **Old addresses keep working** (`src/app/nav.ts`):

  | Old address | Leads to |
  |---|---|
  | `#/today/health` | `#/markers/caps` |
  | `#/today/health/<n>` | `#/markers/cap/<n>` |
  | `#/today/body` | `#/markers/body` |
  | `#/today/bioage` | `#/markers/bioage` |
  | `#/markers/metabolism` | `#/markers/cats/all` |
  | `#/markers/metabolism/<id>` | `#/markers/cat/<id>` |

- **Where things moved:** the one-time card shows once more for every phone with data, with build 3's moves.
- **Start-up bundle:** Map's lenses, the graph, the category pages and Your Values load on first visit, with their
  own styles (`src/screens/map.css`).

## Navigation build 2: one header, Today as one feed (1.10.0-alpha.42)

Phase 5 of the design page planned four navigation builds. Build 1 (the bar, Add, You and Inbox) shipped in alpha.30;
this is build 2, with the changes Phase 6 made to it (the briefing replaces the readiness ring; the switch holds Month).

- **One header** (`src/screens/MainHead.tsx`) on Today and on Plan's Day, Training and Stack: your picture opens You,
  the title says where you are, the bell opens Inbox. The weekly-review button left the header; the review is
  Today › Week. Search joins the header in build 4.
- **Today | Week | Month** (`TODAY_TABS` in `src/today/focus.ts`) replaces the row of seven tiles, under the header
  and today's date (boards 93 and 103).
- **Today, one feed:** what needs you first (feeling unwell, Values to Watch, the payoff), the briefing or Today So
  Far, Three for Today, then **Your Cards** in the order your profile set, with Edit. Health Score, Body and Bio-age
  are linked from Your Cards until build 3 takes them to Map.
- **One level down, at the old addresses** (`TODAY_SUBS`), each with a back link and where you are:
  - `#/today/readiness`: **Why this status** (board 104), its own screen. Before a check-in, or in the evening when
    Today So Far holds the top, the morning briefing comes first here.
  - `#/today/guardrail`: **the guardrail** (board 112): a short headline, the guardrail, your choice of Rest Day, Easy
    Session or Not Today, and how guardrails work with what was held back. Three for Today keeps the guardrail in
    brief with "Your Choice ›". One hook (`useActions`) serves both, so they always agree.
  - `#/today/health`, `#/today/body`, `#/today/bioage`.
- **The check-in** leads to "See My Briefing ›" on Today (board 105).
- **Where things moved:** the one-time card shows once more for every phone with data, listing both builds' moves.
- **The design page** keeps the old tile styles in its own stylesheet, for the earlier phases' boards.

## Today So Far and the Cardio Load settings (1.10.0-alpha.41)

From the phone on 19 December, after a beach-volley match: at 18:25 the top of My Focus still showed the morning
briefing ("Game prep"), Three for Today said 0 of 3 done, and Cardio Load read 0 with Strain 0 and "Recovering",
because the heart-rate settings were missing on that install.

- **Today So Far** (`src/today/evening.ts`, `src/screens/TodaySoFar.tsx`, design board 116):
  - **when:** once the day's main workout has ended (the longest of 30 minutes or more), or from 18:00 on a day
    without one. The card follows the clock without a reload. A paused morning stays paused.
  - **what:** each workout that has ended, with its Cardio Load against this morning's range, or "waits for your
    heart-rate settings ›", and "Rate it ›" until rated; tonight's next step of the day plan and lights out; tomorrow's
    day type and the next match; this morning's status as a line, with the morning briefing a tap away.
  - **labels:** after the match, "Match day · after the match"; the morning briefing on the Briefing tab says
    "Match day" instead of "Game prep".
- **Three for Today:** a logged workout of 20 minutes or more that has ended ticks the training action when it is "as
  planned", the key session or the match (not an easy session or rest), with the workout it came from. Tapping Done
  undoes it, and an undone tick does not come back that day.
- **Cardio Load settings:**
  - workouts with a heart-rate curve and no Cardio Load because a setting is missing are listed
    (`waitingForHr`). If any fall in the last 28 days, My Focus and Week say how many and link to the settings,
    instead of showing today, Strain, Tolerance and the status from part of the workouts;
  - the workout page has "Set Heart-Rate Settings ›" and `#/train/workouts/settings` opens Workouts at that card;
  - the status is labelled "Load status · Polar’s method", since the app works it out itself.
- **One range function** (`todayRange` in `src/train/cardio.ts`) for My Focus and Today So Far.
- **Tests at a fixed time of day:** `playwright.config.ts` runs the browser and the test process in a fixed-offset
  zone that puts the time at about 10:00 on the UTC date, so the morning cards are on top whatever hour the suite
  runs. Evening tests set the clock.

## Values to Watch and the build E gaps (1.10.0-alpha.40)

A warning system for values that may put the member at risk, and the gaps left after the four Phase 6 builds.

- **Values to Watch** (`src/today/watch.ts`, `src/screens/Watch.tsx`, `#/today/watch`): one list from every stored
  reading, shown at the top of Today (My Focus and the Briefing tab), as a row of the bell and Inbox (first, "Talk to
  your doctor today" or "N values to talk to your staff about"), and on its own screen. It cannot be dismissed: an item
  clears only when a newer reading is back in range, then "Back in Range" shows for 7 days. Three levels:
  "Talk to your doctor today" (role alert), "Talk to your staff or doctor", "Keep an eye on it".
- **Which range** (the screen's "How Ranges Are Chosen"):
  - labs: the lab's own printed range first; otherwise the science pack's sourced range (25(OH)D 50–125 nmol/L,
    Ross 2011; Omega-3 Index 8% or more, Harris 2004; eGFR 60 or more, KDIGO 2024; hs-CRP under 1 mg/L, Pearson 2003);
    ferritin under 35 µg/L, the athlete iron line (AIS 2022), even inside the lab's range;
  - DEXA: Z-score −2.0 or lower at any age (ISCD 2019); T-score under −1.0 only from 50 (WHO); trabecular bone score
    1.20 or lower (Silva 2014); ALMI under 7.0 (male) or 5.5 (female) kg/m² (EWGSOP2), only when sex and height are set;
  - blood pressure: one reading of 180 systolic or 110 diastolic or more in the last 3 days is "talk to your doctor
    today", with the emergency-services line for chest pain, breathlessness, a severe headache or changes in sight or
    speech; a 7-day average of 140/90 or more is for staff (ESH 2023);
  - resting pulse (7-day night heart rate): under 40 (under 50 below 18) or over 100;
  - weight down 2% or more against 2–4 weeks earlier while energy is a point or more lower over 2 weeks
    (`src/today/weight-energy.ts`);
  - stress 4 or 5 on 8 of 14 days, or sleep under 7 h (8 h under 18) on 8 of 10 or more nights: "talk to someone you
    trust or your staff", with the crisis line for the phone's region (`src/today/crisis.ts`: 988 in Canada and the
    US, Samaritans 116 123 in the UK and Ireland, Lifeline 13 11 14 in Australia, 1737 in New Zealand, elsewhere the
    local emergency number);
  - under 18: height each quarter ("Keep an eye on it" after 91 days), and growth of 7 cm a year or more over 8 weeks
    or more for staff.
- **Re-test reminders:** a lab reading out of range and older than 12 weeks, or a scan older than a year, says that a
  new one shows whether it is back in range.
- **Wording:** wellness words only, never a diagnosis; "a professional may help: share it with your staff or doctor",
  with Share With My Staff (the medical view). Never a supplement from a value. The staff card of build C is replaced.
- **The gaps closed:**
  - caffeine: one rule everywhere (`src/today/caffeine.ts`): the data pack's 8 h before bedtime, and the sleep studies'
    about 9 h (13 h at 200 mg or more), flagged on Plan › Day and in Today's guardrail;
  - Three for Today: the "last time" line, the guardrail's Rest Day and Easy Session buttons, and "held back today";
  - the briefing's "I Feel Better Than This" and "Add a Note" (opens the check-in at its note);
  - a workout can be tagged as a match or competition, and the week says how much of its load came from them;
  - Plan: "Ask My Staff ›" and where food values come from;
  - Week: this week, last week and the 4-week average, and the Cardio Load line;
  - joint pain of 4 or more on the check-in opens the talk-to-someone screen;
  - travel over 3 time zones (check-in › Travel): a guardrail for about a day per zone east, half a day west;
  - under 18: the week counts training and sleep actions only; no weight, fat, calories or protein per kg on Body,
    Profile or in a shared summary (also while weight and energy drop together); "No food streaks".
- **Start-up:** the list and the science pack load after the first paint, and only once a reading is stored (or the
  member is under 18). The Body and This Week's Momentum cards are now their own chunks, to keep the shell in budget.

## Payoff, Week, Month and Share: Phase 6, build D (1.10.0-alpha.39)

The last Phase 6 build (design boards 109, 110, 111 and 114).

- **The action log** (`src/today/action-log.ts`, setting `today.actions.log`, kept 180 days): each morning's Three for
  Today as shown, what was done or "not today", the guardrail and whether it was passed over. A day counts as on plan
  when one of its actions was done. It stays on the phone and goes into a backup with the other settings.
- **The payoff card** (`src/today/payoff.ts`, above the briefing): one to three mornings after a Recover morning on which
  you did an action, and once this morning is not Recover. What you did, what moved (only changes that cross your
  usual range: 7-day HRV, resting pulse, the check-in), the sleep of the nights after, 7-day HRV over 10 mornings, and
  how many recovery blocks were followed within 3 days by a morning that was not Recover. "Came before, not proof"; when
  nothing moved it says so. You › Proof cards turns it off.
- **Today › Week** (`src/today/week-plan.ts`): days on plan out of 7 (goal 5, a design default) with Primed and recovery
  days marked; the latest missed day of the week can still count with a 10-minute walk (one a week); weeks in a row at
  5 or more; the Primed days and the nights before them; this week's load against the weeks before; the weekly health
  check and guardrails this week; one pattern (what all your best mornings of 4 weeks had and under 60% of the others
  did: "lined up, not proven"); one target for next week, a step up from this week. No alert when a week falls short.
- **Today › Month** (`src/today/month.ts`): four weeks to this Sunday, the action that grew most beside a signal that
  moved by more than your spread ("After, not proof"); actions week by week; the latest lab panel against the lab's own
  printed range, "a professional may help" with a share button outside it. Never a supplement from a value.
- **Share a summary** (`#/you/share`, `src/share/summary.ts`, `src/share/pdf.ts`): coach or medical staff, 7, 14 or 28
  days, and ticks for food and stack, body measures, stress, the weekly health check (on for medical staff) and your
  notes. The PDF is written on the phone (Helvetica, nothing embedded or fetched) and goes out by the share sheet, or is
  saved where the browser has none. It says it is a member-generated wellness summary, not a medical record, shared for
  support and not for selection. Links from Month, the staff card and the talk-to-someone screen open the medical view.
- **Your use of the briefing** (Data & backup): check-ins on day 7 and day 30, actions done, "not today", guardrails
  passed over and summaries shared, counted on the phone and shown only there.
- **Start-up:** all of it loads on first use; the payoff card draws nothing while it loads.

## Three for Today, fuel and guardrails: Phase 6, build C (1.10.0-alpha.38)

The third Phase 6 build (design boards 103, 108, 112 and 115): up to three actions under the briefing each morning, fuel by the
day's work on Plan › Day, one guardrail a morning, staff cards and youth mode.

- **Three for Today** (`src/today/actions.ts`, `src/screens/Actions.tsx`): Train (or Move), Fuel and a third slot
  (Sleep, the quick test on a test day, or an item from your own stack), each with its why in your own numbers. The
  bank rotates its wording by day. Done, Swap and Not today are kept for the day (`today.actions`); a short-sleep
  guardrail puts Sleep first. No actions before the check-in; none while the briefing is paused.
- **Guardrails** (`src/today/status.ts`, `guardsOf`): feeling unwell; no rest day in 7; efforts of 7 or more on both of
  the last two days; this week's load over last week's by more than 10%; a session over 1.1 × your longest in the 30
  days before; 7-day sleep under 7 h (8 h under 18); night heart rate 3 over its middle two nights running; caffeine
  closer to bed than about 9 h (13 h at 200 mg or more). Any guardrail rules Primed out.
- **The budget** (`src/today/guard-budget.ts`): one a morning, kept for the day; a repeat waits 72 hours unless it
  gets worse; passed over twice ("Not today", one tap a morning), it steps back until it gets worse. Feeling unwell
  always shows. A design hypothesis: no study says how many flags a week people accept.
- **Staff cards** (`src/today/staff.ts`, always shown, naming no cause): ferritin under 35 µg/L, a routine lab value
  outside the lab's own range, a 7-day resting pulse under 40 (50 under 18). Iron food actions only for ferritin
  35–50 µg/L.
- **Youth mode** under 18 (board 115): food only (no stack or caffeine actions), no grams, weight or calories, sleep
  8 to 10 hours, growth and head-knock notes, set up with a parent or guardian.
- **Plan › Day fuel** (`src/today/fuel.ts`, `src/screens/Fuel.tsx`): carbohydrate in portions at four meals by the
  day's band (ACSM/AND/DC 2016: light 3–5, moderate 5–7, high 6–10 g/kg/day; portion counts are a design default),
  stepping down with the briefing and never below the light band; protein four times from the plan's windows; a
  "New to Your Stack?" note.
- **Start-up:** the actions, staff and youth cards and the fuel cards load on first use; the review engine left the
  start-up bundle (`src/today/review-day.ts` keeps the week helpers the shell needs).

## Morning briefing: Phase 6, build B (1.10.0-alpha.37)

The second Phase 6 build (design boards 103–104): one status each morning, replacing Ready / Caution / Easy day.

- **The status** (`src/today/status.ts`), set at the end of the morning check-in; no status before it:
  - **Recover** needs two separate signals at once: 7-day HRV under your usual range and a check-in below your normal
    spread; or efforts of 7 or more on both of the last two days and a low check-in; or feeling unwell and night heart
    rate above your range two nights running.
  - **Primed:** the check-in at or above your usual, every other readable signal at or better than its middle value,
    and no guardrail. Our own definition: on Nova's 18 readable Polar mornings (Nov–Dec 2026) the night signals
    allowed it on 1.
  - **Steady:** anything else. One soft signal is a note that changes nothing ("Energy 3, your usual is 4. One
    morning like this is normal.").
  - Feeling unwell is a guardrail (an easy day only, never Primed); a symptom that needs a person pauses the
    briefing. Sleep is shown, never counted.
- **Your usual range** (`src/today/baseline.ts`), shared with the Recovery Status insight card, Night Signals and the
  weekly review: the 7 days to this morning (from 3 nights; HRV as ln RMSSD) against the 60 days before that window,
  mean ± 0.5 SD (from 14 nights, provisional under 28), one device at a time. The check-in's usual is the last 28
  days (from 5 mornings), its spread their SD with a floor of 0.5. The insight card's band moved from ± 1 SD to the
  same ± 0.5 SD: on Nova's nights ± 1 SD never flagged a low week.
- **Screens:** the briefing card on top of My Focus and on the Briefing tab (was Readiness): status, the three-status
  scale, the line, the four signals (HRV, check-in, sleep, resting pulse; without a watch: check-in, effort, stress,
  load), and "Why this status". The Briefing tab adds Why this status (each signal against your usual, ticked when it
  counts, HRV over 4 weeks, the rule, your feeling). The Readiness focus card is now **Your Numbers**, with 7-day
  lines. Cardio Load's range follows the status (Primed → high, Steady → medium, Recover → very low); the splash,
  the daily line and the weekly review's week strip use the three statuses ("two Recover mornings in a row").
- **Start-up:** Your Numbers, Night Signals and Why this status load on first use. `src/today/readiness.ts` is no
  longer imported.
