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
npm run verify              # all of the above plus the build
```

The first browser run needs `npx playwright install chromium webkit`. If Playwright's browsers can't be downloaded, set `PW_CHANNEL=chrome` to use an installed Google Chrome (Chromium tests only).

GitHub Actions runs the same checks on every push and pull request (`.github/workflows/ci.yml`). CI never deploys.

## Project layout

```
src/
  main.tsx              entry: fonts, styles, router, install watch, service worker
  sw.ts                 service worker: precache, offline navigation, update on request
  app/                  shell, hash router, service-worker registration, install prompt
  data/                 Dexie databases, version.json check, storage persistence
  screens/              Today and the not-yet-built tabs
  ui/                   icons
public/
  data/pack.json        pointer to the current data pack (written by the data-pack skill)
  icons/                app icons
  .htaccess             optional server rules (see Hosting)
scripts/release.mjs     packages dist/ into a two-batch upload zip
tests/unit/             Vitest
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

Built from the workbook with the **mi-datapack-release** skill: `public/data/datapack-vNN.json` plus the pointer in `public/data/pack.json`. Packs are immutable: never edit a published one.

## Health information

Flags and comparisons in this app are points to discuss with a clinician, not medical advice.
