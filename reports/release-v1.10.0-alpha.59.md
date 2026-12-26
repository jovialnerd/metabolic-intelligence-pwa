# Release v1.10.0-alpha.59 (staging only): lifestyle phase 1, the workbook's engine ported and proven

Date: 2026-12-23. Production stays on v1.8.0. Android app: 1.0.3 (unchanged). Builds on alpha.58 (Baseline 2).

## Why

Nova, 23 December: "Let's go with Phase 1". The strategy (Claude Docs, "Lifestyle intelligence: strategy and
integration with Baseline 2") ports workbook `MetabolicMarkers_Nutrients_SuperFoods_Supplements_v03.xlsx` and proves
it before any screen uses it: port and prove, no new screens. The gate: the five example people of the workbook rank
the same in the app (53 of 53 actions for A to E), and Baseline 2 behaves as before.

## What changed

No screen changes. Everything new sits behind code that no screen calls yet, and the pack ships in staging only.

| Part | File | Does |
|---|---|---|
| Converter | `tools/build-lifestyle.mjs` (`npm run lifestyle -- --workbook <path>`) | Workbook v03 → `staging-data/lifestyle-v03.json` and its pointer. Never writes to the workbook |
| Formula reader | `tools/lib/xlsx-formulas.mjs` | Reads every formula, with Excel's shared formulas expanded |
| Engine | `src/lifestyle/engine.ts` | The workbook's ranking, value for value |
| Inputs | `src/lifestyle/inputs.ts`, `src/lifestyle/read.ts` | The app's data → the workbook's 74 inputs (41 filled) |
| App view | `src/lifestyle/view.ts` | Drops the oral and microbiome actions (B1–B4) after ranking |
| Loader | `src/lifestyle/load.ts` | Loads the pack into memory, checks its SHA-256 and formulas |
| Answers | `src/data/db.ts` (version 6, `lifestyleAnswers`) | Habits (8), safety (6) and check-in set C answers |
| Schema | `schema/lifestyle.schema.json` | The pack's structure |

- **The pack.** 74 inputs, 53 actions, 33 categories, 207 safety gates, 10 domains; 268,533 bytes, 62.6 KB gzipped,
  SHA-256 `43e7e4ec5d8b5525`. The converter checks that every formula has a saved value without an error, reads the
  habit links and the target texts from the formulas themselves, and fingerprints each formula block. It then runs
  the engine on the profile saved in the workbook (example C) against Excel's own results: scores, leverage, rank,
  status, gap, target and the top 15 all match. Report: `reports/lifestyle-v03.md`. Same workbook in, same bytes out.
- **The engine.** Need per category (worst marker, plus goal weights), habit gap, role, safety gate, the six largest
  need × points plus downsides, the top 15, the six aims, the three lines per category, the clinician and blocked
  lists, the derived flags, and the workbook's special cases (N6, R5, P8 from 65, N7, A1, A2, "your choice"). The
  workbook's 0–100 leverage stays inside: screens will show rank and grade only. `PORTED_FINGERPRINT` names the
  formulas the port was made from, so a v04 whose formulas changed is refused by the loader until it is ported again.
- **Inputs.** Each value comes from a window and says where it came from:
  - labs, the latest within 12 months; DEXA within 2 years; heart-rate recovery within 6 months;
  - HOMA-IR = glucose (mmol/L) × insulin (µU/mL) / 22.5 from the same draw ([Matthews 1985](https://doi.org/10.1007/BF00280883));
    insulin is stored in pmol/L and divided by the registry's factor of 6;
  - FIB-4 = age × AST / (platelets × √ALT) from the same draw, with the age at the draw ([Sterling 2006](https://doi.org/10.1002/hep.21178));
  - home systolic pressure, the mean of 28 days; resting heart rate, the morning test over 14 days;
  - BMI from the latest weight (28 days) and height; waist-to-height from the waist answer; visceral fat as the change
    between the two latest scans;
  - workouts over 28 days: minutes per week, with vigorous minutes counted twice as the workbook asks. Vigorous means
    a 0–10 rating of 7 or more, our rule after the 2018 Physical Activity Guidelines for Americans; unrated workouts
    count as moderate. Ratings come from `src/train/effort.ts` (yours first, else Polar's);
  - strength days from sports Polar files as strength; balance days only from yoga, LES MILLS BODYBALANCE and BARRE
    (Polar's "balance" kind also holds golf, sailing and esports);
  - steps, a daily mean over 28 days (7 days at least); sleep and its efficiency over 14 nights (5 at least); bedtime
    spread over 14 nights (7 at least), with a bedtime before noon counted after midnight;
  - HRV, the last 7 nights against your own 60 nights before them, in SDs (30 nights at least);
  - protein per kg and fibre, daily means over 14 days (7 at least);
  - habit answers within 45 days; safety flags whenever answered;
  - values go to the engine unrounded, so a cut-off falls as it would in Excel;
  - a value outside the workbook's plausible range is not used, and the adapter says why.
- **Answers** are stored on the phone and go into backups. Restoring an older backup, which has no answers table,
  now clears the answers it does not hold, so a restore still replaces everything (`src/data/backup.ts`).
- **Staging only.** `vite.config.ts` puts the pack into staging builds (`data/lifestyle-v03.json`, precached) and its
  pointer into the code; a file whose SHA-256 differs from the pointer stops the build. Production builds carry
  neither, and `scripts/budget.mjs` now fails a production build that does.
- **Demo kit.** `LIFESTYLE_ANSWERS` in `scripts/demo-kit.ts`: all 17 questions answered 10 days before the kit's end,
  written into the demo backup like the skin checks.

## Proof: the five examples

`scripts/lifestyle-golden.py` selects each example person in a copy of the workbook, recalculates it with
LibreOffice and writes every result to `tests/fixtures/lifestyle/golden-<A–E>.json`. LibreOffice's results equal
Excel's saved results for example C on all 53 actions.

| Example | Top 3 | Blocked | In the app |
|---|---|---|---|
| A | P3, S1, N4 | 4 | 53 of 53 match |
| B | P3, P1, P2 | 0 | 53 of 53 match |
| C | P2, N6, P3 | 0 | 53 of 53 match |
| D | S1, N5, R2 | 0 | 53 of 53 match |
| E | P3, P8, P1 | 4 | 53 of 53 match |

"Match" means every number of every action within 1e-9 (relative), and every text, rank, list and status equal.
B1 ranks in the top 15 of B, C and E; after the app view drops it those lists hold 14 actions, in the same order.

## Tests and gates

- **Converter on the computer:** run there (Node 22) on your v03 file in TrainingProtocol: the same pack, SHA-256
  `43e7e4ec5d8b5525`, 0 warnings, the saved example matching Excel. The workbook was only read.
- **Typecheck:** clean. The engine now reads list items through a checked `at()`, since the project's strict
  settings flagged 38 unchecked reads.
- **Unit:** 832 passed, 10 skipped (alpha.58: 778). New: `lifestyle-engine` (11), `lifestyle-inputs` (23),
  `lifestyle-read` (2), `lifestyle-view` (7), `lifestyle-load` (5), `xlsx-formulas` (4); `backup` (+2: a Baseline 2
  database opens as version 6 with every row kept; a Baseline 2 backup restores and clears answers it does not hold).
  `skin.test.ts` now expects database version 6.
- **Full run (Chromium, four sizes):** 390 of 393 passed, 2 skipped, 1 failed: `evening.spec.ts` "an undo sticks". It
  failed 1 run in 4 when repeated alone. The screen saves the undo in the background and the test reloaded before
  the save finished; nothing in this build touches that screen. The test now waits for the stored undo before it
  reloads, and passed 10 of 10. The full run was not repeated after that fix.
- **Staging end-to-end:** 9 of 9, the demo kit included; the restored backup holds all 17 lifestyle answers.
- **Baseline 2 unchanged:** the demo files are the same as the last run's (the two zips' contents byte for byte); the
  five Bio-age tiles are the same, and Map shows 30 of 32 categories measured as before. Only "Measured 3 days ago"
  became "4 days ago", since the run's clock is a day later.
- **Budget:** all 22 lines pass. App shell 133.1 KB of 150 (alpha.58: 133.0); CSS 14.9 of 15 (unchanged). Staging:
  shell 133.3 KB, lifestyle pack 62.6 of its 80 KB. The production build has no lifestyle file.
- **Lighthouse:** accessibility, best practices and SEO 1.0. Performance 0.66–0.72 over 3 runs against the 0.85
  assertion (alpha.58: 0.65–0.77); total blocking time 416–648 ms. Rerun before production.

## Not built, not tested

- **Not built (phase 2 and later):**
  - the Playbook screen, "Today's priorities" in My Focus, and the habits, safety and monthly check-in questions:
    no screen asks or shows anything yet;
  - Stack, Foods and Map on workbook v03 (after the Playbook, decision 1);
  - the goals step: goals come from onboarding for now (athletes by sport kind, longevity and everyday "Healthy long
    life", coaching "No goal set"), a provisional rule;
  - workbook v04 (Nova's file): the "Speed, power and agility" goal's categories, and cut-offs for PHQ-2, GAD-2 and
    the loneliness question. Until then set C's answers are stored but feed no input;
  - the expert review before production (decision 8); its reviewer is still to be named.
- **Inputs left as "No data" (33 of 74),** each with its reason in `NOT_MAPPED`:
  - percentiles that need a sourced table by age and sex: body fat, lean mass index, VO₂max, grip strength;
  - not kept apart or not in the app: clinic blood pressure (2), standing blood-pressure drop, urine albumin, salt,
    sitting time, five sit-to-stands (the app has the 30-second test), usual walking speed (the app has maximum),
    pain, falls, urine colour, PM2.5, sunburns;
  - not asked under set C: ISI, STOP-Bang, PSS-10, PHQ-9 and its question 9, GAD-7, UCLA-3;
  - meal and caffeine timing and amount: phase 4's daily layer;
  - energy availability: not worked out, since food logs often miss intake and a low value would turn on harm-first
    weighting;
  - BMI-for-age (under 18 only) and the four oral and microbiome inputs (decision 9).
- **Not tested:**
  - **iPad Safari and iPhone (WebKit):** WebKit has not run since alpha.28 (its download is blocked here).
  - **The pack on a real phone:** no screen loads it, so the staging upload only puts the file there. Its precache
    adds 62.6 KB to a staging install.
  - **The golden files** need LibreOffice and the xlsx skill's recalc script; they were made here, not on the
    computer.
- **Main CSS budget:** 14.9 of 15 KB. Phase 2's screens need room made first, or their own CSS file.
- **Audit findings still open:** 7 to 12.

## Package

- **Plain:** `release/mi-pwa-v1.10.0-alpha.59-staging.zip`, SHA-256 `d66b2d69b3b1180e`.
- **Baseline:** `release/mi-pwa-v1.10.0-alpha.59-staging-baseline.zip`, with the staging seed, made on the computer.
  SHA-256 `adc797e3df7b4f73`.
- **Not committed.** Production waits for Nova's go.
