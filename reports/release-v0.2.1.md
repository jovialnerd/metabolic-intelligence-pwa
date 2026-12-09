# Release v0.2.1

Data pack: v08 (unchanged).

## What changed

- Import: a file picked from a cloud folder that is not on the phone (iCloud Drive, Google Drive…) now gets a plain explanation and what to do, instead of "Not a file this app reads": the file arrived empty, is an iCloud placeholder, is named .zip but is not a ZIP, or could not be read (also if reading stops part-way). The Choose step says to pick a copy saved on the phone.
- Import: while a large archive is read (over 50 MB, such as Polar's export), the screen says it can take a minute or more on a phone and to keep the app open.

Found in the v0.2.0 staging check (see release-v0.2.0.md).

## Gates

| Gate | Result |
|---|---|
| Typecheck | pass |
| Vitest | 85 pass (5 new: empty file, iCloud placeholder, non-ZIP named .zip, unreadable file, normal file), 2 skipped (real-export tests) |
| Playwright, Chromium, Pixel 7 size | 11 pass (1 new: an empty cloud file gets the download advice) |
| WebKit | runs in GitHub Actions after the push |
| Not built yet | backup round trip, pack swap, axe-core, Lighthouse, bundle budget (as in v0.2.0) |

## Staging upload and phone checks

Uploaded to `/staging/` by the user on 2026-12-09. Reported: everything checks out.

- [x] Uploaded `mi-pwa-v0.2.1-staging.zip` (folder 1, then folder 2); the update was offered.
- [x] After Update, the app runs 0.2.1.
- [x] Cloud-only file: the download advice is shown; a downloaded copy imports.
- [x] Data entered in v0.2.0 staging is still there.

## Production

Not released. Before the first production upload: backup/restore, an About screen with the version, and the gates not built yet (pack swap, axe-core, Lighthouse, bundle budget).
