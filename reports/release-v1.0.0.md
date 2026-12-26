# Release v1.0.0 (production)

First production release. Same app as v0.8.0 staging (commit b287cd0, tag v0.8.0-staging), plus the version number and the splash colour (#FBF7F0, the warm white ground). Data pack: v08. Personal data: same schema as staging.

## What is in 1.0

Today (greeting, readiness gauge and rule, tiles, body card, daily line, this week's momentum, dose windows), Train (week, RFD and field tests, match day plan, recovery), Stack (builder with the NSF gate, timing, protocol audit, dated dose changes, stack.csv), Markers (labs, DEXA, diet, PhenoAge and KDM from real draws only, cell systems, inputs hub, imports with Undo), Library (ingredients, evidence map, biology), Insights on wide screens (weekly review, network), Data & backup. Works offline; all personal data stays on the phone.

## Gates (production build, `npm run build`)

| Gate | Result |
|---|---|
| Typecheck | pass |
| Vitest | 167 pass, real-file tests skipped |
| Playwright, Chromium, Pixel 7 size | 63 pass: service worker and offline reload, CSV import through all steps and Undo, backup export and restore, pack swap keeps personal rows, every tab |
| Accessibility | axe-core 4.14 (WCAG 2.1 A and AA): no serious or critical issues on 24 screens |
| Lighthouse CI 0.15.1 (simulated mobile, 3 runs, best run) | performance 89 (runs 89, 84, 89); accessibility 100; best practices 100; SEO 100; LCP 2.7–2.8 s; TBT 200–360 ms; CLS 0.02 |
| Installability | manifest linked and served as manifest.json; standalone; 192, 512 and maskable icons (Playwright) |
| Bundle budget (gzip) | shell JS 129.0 KB of 150, import worker 17.9 of 30, CSS 6.9 of 15, data pack 100.8 of 150, service worker 5.8 of 10 |
| Outside origins in the build | none fetched; Content-Security-Policy meta tag is self-only (images also data: and blob: for the profile photo); the only addresses are evidence links in the data pack (opened by a tap) and two error-message links inside Dexie and Workbox |
| Server independence | service worker registered with updateViaCache: 'none'; version.json fetched with cache: 'no-store'; manifest.json; CSP in index.html; .htaccess shipped as a bonus |
| WebKit | runs in GitHub Actions after the push |

## Upload (you)

1. Use the host's file manager or SFTP/FTPS (never plain FTP). Upload into the root of the subdomain, not `staging/`.
2. Folder `1-upload-first`, then folder `2-upload-last` (sw.js, index.html, data/version.json), so no phone gets a service worker that points at files not yet there.
3. Keep `staging/` as it is; the production worker leaves it alone.

## After upload (to fill in)

- [ ] Headers: HTTPS and content type for sw.js, index.html, one hashed asset, the pack and manifest.json; whether the .htaccess cache rules took effect (nothing breaks if not; note it here).
- [ ] `https://<subdomain>/data/version.json` shows app 1.0.0, mode production, pack v08 and the hash above.
- [ ] Your data: on staging, Data & backup › Export; on production, Data & backup › Restore that file. Row counts per table match.
- [ ] iPhone: Share › Add to Home Screen; opens standalone; airplane mode: every tab works.
- [ ] Android Chrome: Install; airplane mode: every tab works.
- [ ] Markers › Profile: name and photo; Today greets you.
- [ ] The v0.8.0 staging checks, now on production: check-in button before logging, verdict, tiles and body card after, "Welcome back" on reopening, the other tabs in the new look.

Then the tag `v1.0.0` goes on the commit that records these results.

## Rollback

As the first production release, there is no earlier production zip: a rollback means taking production down (upload a minimal worker that clears the app's caches and unregisters itself; it never touches IndexedDB) and using staging meanwhile.
