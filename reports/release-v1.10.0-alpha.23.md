# Release v1.10.0-alpha.23 (staging only): the staging baseline

Date: 2026-12-15. Production stays on v1.8.0. Android app: 1.0.3 (unchanged). Builds on alpha.22.

## Why

Nova asked (15 Dec) that a first install of the staging PWA already have the two old dashboards' data, without
importing the pages. Since 13 Dec only the dashboards' reference text is built into the app; personal values were
never bundled. This release relaxes that rule **for the staging site only, at Nova's request**: the production build
cannot load the data, and the data is not in the app's code or the repository.

## Review before you upload: what the staging site will serve

`release/mi-pwa-v1.10.0-alpha.23-staging-baseline.zip` holds the normal staging build plus one file,
`seed/staging-baseline.json`, made on your computer from `local-data/Personalized_BioAge_CellHomeostasis.html` and
`TrainingProtocol/MetabolicIntelligence_Dashboard.html` (the same as `local-data/`) by `scripts/staging-seed.ts`. It
holds what a phone import of those pages brings in, and nothing else of the pages:

- the BioAge dashboard: your lab values, body and DEXA values, age, diet averages, and its snapshot (profile inputs,
  the 63-item supplement protocol, the reference tables);
- the Metabolic Intelligence dashboard: its snapshot (training, match and rest day plans, RFD protocols, quick
  reference, superfoods, pathway timing, the change log).

**Anyone who has the staging address can download it** at `/staging/seed/staging-baseline.json`. To stop serving it,
delete that file from the server; installs that already took it keep their data. The plain
`mi-pwa-v1.10.0-alpha.23-staging.zip` (no seed) is there too, if you would rather not upload it.

## What changed

- **Staging builds only** (`src/setup/seed.ts`, loaded by the start-up check in `src/setup/setup.ts`): an install with
  no data that has not taken the seed before asks the server for `seed/staging-baseline.json`. If it is there and has
  the right shape, each page goes through the same import pipeline as a phone import (held values left out), as two
  batches listed in Past imports and undoable there. The install then keeps its setup, like any phone with data, and
  opens on Today; Settings › Your setup › Set up for a goal still runs onboarding.
- Taken once: the mark stays even if the batches are undone, so it never comes back by itself.
- Ignored without a word: no file on the server, a web page served in its place, or a file of another shape (then
  onboarding opens as before). A phone already set up never asks for it; your current staging phone keeps its data.
- **The production build has no seed code** (checked on the build output) and the start-up bundle is unchanged.
- `scripts/staging-seed.ts` (run on your computer): reads the pages with the app's own recognition and dashboard
  adapter, checks the result is plain JSON, applies it to an empty database with the app's own loader and prints
  counts, then adds it to a staging zip (a production zip is refused) with UPLOAD.md saying what it is.
- `scripts/staging-baseline.ts` (from earlier today) stays: the same data as a backup file for Restore.

## Checked on your computer (counts only)

| | Result |
| --- | --- |
| Pages read | BioAge dashboard: 55 values and its snapshot; Metabolic Intelligence dashboard: its snapshot |
| Seed | `local-data/staging-seed.json`, 116 KB, plain JSON (checked), SHA-256 begins 37a5f99d8de50919 |
| Applied by the app's own loader to an empty staging database | 2 import batches, 55 values; BioAge snapshot with the 63-item protocol (Stack › Audit) and Health Score's data; Metabolic snapshot (day plans, RFD, Stack timing) |
| The same counts as the baseline backup made earlier today | yes |
| Seeded zip against the tested zip | 48 of 48 files unchanged, UPLOAD.md updated, one file added (the seed, identical to `local-data/staging-seed.json`) |

## Gates

| Gate | Result |
| --- | --- |
| Typecheck | pass |
| Vitest | 462 pass, 10 skipped (new: 4 for the seed: two batches once and never again, ignored when missing, a page or the wrong shape, the shape check, and the synthetic seed the browser test serves kept in step with the importer) |
| Playwright, Chromium (Pixel 7), production build | 209 pass |
| Playwright, Chromium, staging build | 8 pass (new e2e/seed.staging.spec.ts: a first install takes the seed once, skips onboarding, and Past imports, Stack › Audit, Stack › Timing, Library › Biology and Inputs read it; no seed: onboarding as before; a page in its place is ignored; a phone already set up never asks) |
| Playwright, WebKit (iPhone 15) | not run: WebKit is not installed in this build environment |
| Production build | no seed code in its output |
| Bundle budget | shell JS 140.2 KB gz of 150 (unchanged); the staging seed loader is its own chunk, fetched only on a fresh staging install |
| Lighthouse CI, 3 runs | assertions passed: performance 0.83–0.87, accessibility 1.0 |

## Build checks

- Plain staging zip: `release/mi-pwa-v1.10.0-alpha.23-staging.zip`, SHA-256 begins 8b8dcd283388f91c.
- With the baseline: `release/mi-pwa-v1.10.0-alpha.23-staging-baseline.zip`, SHA-256 begins 83535f6bbf4c1ab0.

## Upload

`release/mi-pwa-v1.10.0-alpha.23-staging-baseline.zip` into `/staging/`, folder 1 then folder 2.

## On the phone

- [ ] Your current staging install: Settings › App version 1.10.0-alpha.23 · staging; nothing else changes (it has
      data, so it never asks for the seed).
- [ ] A first install: open the staging site in a new Chrome profile or after Settings › Apps › Chrome › clear the
      staging site's data (this deletes that install's staging data). It opens on Today, not onboarding.
- [ ] Today › Your data or Markers › Import: Past imports lists the two dashboard pages.
- [ ] Stack › Audit: "Your dashboard protocol, 63 items"; Stack › Timing names the dashboard's supplements;
      Library › Biology: "Text from your dashboard"; Train › RFD: "From your dashboard"; Markers: your labs.
- [ ] Then import the latest `Health Connect.zip` for your Health Connect history, or open the MI staging app to sync.
