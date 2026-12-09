# Release v0.3.1 (staging fix for milestone 1)

Data pack: v08 (unchanged). Personal data: no schema change.

## What changed

Found in the v0.3.0 phone check: Import old dashboard opened a file picker that greyed out `.html` files.

- **The picker offers dashboard pages.** It now lists `.zip`, `.csv`, `.html` and `.htm` (with their MIME types). The browser tests had set the file directly, which skips the picker; they now also check what the picker offers.
- **Import old dashboard has its own Choose step** (`#/markers/import/dashboard`, reached from Stack › Audit and Data): it asks for the dashboard page, says nothing is uploaded and none of the page's code runs, and says to copy the original `.html` file. After a BioAge import, **See the audit** goes straight to Stack › Audit.
- **Pages re-saved by a browser** (`.mhtml`, `.mht`, `.webarchive`) get their own message asking for the original `.html` file, instead of "not a file this app reads".
- **The Import step bar** shows Choose, Recognised, Check and Done on one row again. v0.3.0 gave the Change a dose stepper the same class name, which overrode the step bar's layout; the dose stepper now has its own class.
- **Wording:** the general Choose step mentions dashboard pages; the morning CSV card lists soreness, joints and energy (1 to 5) instead of readiness; a recognised dashboard shows as "web page", not "CSV".

## Gates

| Gate | Result |
|---|---|
| Typecheck | pass |
| Vitest | 105 pass (new: a dashboard page recognised from a File; browser-saved pages get their own message), skipped: real-file tests |
| Real files, local only | BioAge and June dashboards recognised from the real `.html` files; an unrelated `.html` page gets the plain message |
| Playwright, Chromium, Pixel 7 size | 17 pass (new: step bar on one row, picker offers ZIP, CSV and HTML; the audit test now goes through the dashboard Choose step and See the audit) |
| WebKit | runs in GitHub Actions after the push |

## Staging upload and phone checks

Result: passed on the phone, 2026-12-09 (reported by the user).


- [x] Upload `mi-pwa-v0.3.1-staging.zip` (folder 1, then folder 2); Update offered; Data & backup shows 0.3.1.
- [x] Stack › Audit › Import old dashboard: the step bar shows four steps on one row; Choose the page shows the `.html` files.
- [x] Choose `Personalized_BioAge_CellHomeostasis.html`: Recognised: BioAge dashboard; Keep the snapshot; See the audit shows 7 / 16 / 1 / 39.
- [x] Data › Import old dashboard: `MetabolicIntelligence_Dashboard.html` imports as a snapshot.
- [x] The rest of the v0.3.0 checklist (`release-v0.3.0.md`).
