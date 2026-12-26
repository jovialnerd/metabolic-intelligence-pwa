# Release v1.10.0-alpha.63 (staging only): wording checks, who made the grades, Baseline 2 restored on every build

Built on 23 and 24 December 2026 from alpha.62 (its version.json says 24 December). Production stays on v1.8.0.

## Why

Nova, 23 December, on the conditions for the final staging build: "Go ahead with alpha.63 as if everything checks
in". Read as: build the three items of the strategy document that are not built yet, and leave the decisions still
open (listed below) as alpha.62 has them. The strategy document says:

- "The converter checks the workbook's own text against the same list and stops the build on a hit."
- "Playbook says the grades were made by AI agents and not yet reviewed by a human expert, until that review is done."
- "Regression on every build: … and a restore of Baseline 2 from its frozen zip."

## What changed

- **One list of wording rules** (`src/content/wording.ts`):
  - no diagnosis said to you ("you are diabetic"; "if you are…" is guidance and passes);
  - no promised outcome ("will improve", "guaranteed", "cures");
  - no 0–100 score;
  - no advice set by sex, in targets only: evidence texts name the people a study enrolled ("a trial in older women"),
    which is not advice by sex;
  - causal words ("causes", "caused") as a warning only: in the workbook they are study findings and safety notes
    ("cold shock causes gasping"), not claims about your data.
- **The lifestyle converter checks the workbook's texts** (`tools/build-lifestyle.mjs`): action names, targets for
  each age band and their rules, benefits, mixed findings, safety, tracking, limits, gate reasons, input labels and
  how to read them: 848 texts in v03. A hit stops the build; warnings go in the report.
  - **On workbook v03 it stops:** 11 targets give amounts by sex: fibre (adults, under 18, 65 and over), energy
    availability (all three), water (all three), protein and potassium (under 18). The 4 causal words are warnings.
  - The shipped pack `lifestyle-v03.json` is unchanged and was not rebuilt. The check's own report is
    `reports/lifestyle-v03-wording-check.md`; `reports/lifestyle-v03.md` stays the report of the pack that ships.
- **Targets on the screens** (`targetText` in `src/lifestyle/view.ts`): the parts that set an amount by sex are taken
  out before a screen shows them, the way alcohol is. For example:
  - fibre, adults: "EFSA: 25 g/day. In the trials: At least 25 g a day …" (was "… US: 38 g male, 25 g female to age
    50; 30 g male, 21 g female after 50 …");
  - fibre, 65 and over: "At least 25 g/day (EFSA/WHO)." (was "…; US adequate intake 30 g male, 21 g female");
  - energy availability: "About 45 kcal/kg FFM/day adequate. Guide, not diagnosis. …";
  - water, 65 and over: no target is left, because the whole sentence gives amounts by sex; the target line is not
    shown for it.
  - Only lifestyle targets are filtered. Study texts and the data pack's texts are not.
- **Who made the grades:** the Playbook and each action's page say "The lifestyle grades were made and rechecked by
  AI agents from published studies. No human expert has reviewed them yet." Plan › Day's timed rules, Train ›
  Recovery, Map's lifestyle three and Three for Today (when an action comes from the Playbook) say "Grades made by AI
  agents, not yet reviewed by a human expert." Today's Priorities shows no grade letters, so it carries no note.
- **Baseline 2 restored on every build** (`e2e/baseline2.staging.spec.ts`):
  - The frozen backup: the demo kit's backup on your computer (`demo-data/mi-demo-backup-2026-12-21.json`), made on
    22 December by the Baseline 2 app, with the personal database at version 5, before the lifestyle answers table.
    Made-up data for the demo person; the 11 skin photos are plain single-colour squares (checked). Copied to
    `tests/fixtures/baseline-2/mi-demo-backup-v5.json` with its SHA-256 pinned in the test.
  - The test restores it into a fresh install of this build, at the clock of 23 December, and requires every table's
    row count, every saved setting, an empty answers table, and the same Biological age tiles, 8 capacities and 32
    categories alpha.62 showed for the same person (`tests/fixtures/baseline-2/expected.json`).
  - The demo kit's tile and map readers moved to `e2e/demo-helpers.ts`, shared by both tests.

## Read this way, not otherwise

- "Baseline 2's frozen zip" holds your own staging seed, made from your dashboards. A test here must not use personal
  data, so the test restores the demo backup of the same day instead. It is the Baseline 2 app's own backup format and
  database version; it does not test your seed.
- The converter stopping on v03 is the check working: it is not run as part of a build, and nothing that ships changes.
  Workbook v04 can drop the 11 parts, and the check will pass then.

## Still open (unchanged from alpha.62)

- Caffeine 9 h in production-mode builds too; measured bedtime moving the dose times; rounding to 5 minutes; the
  workout set.
- The pack size; the 19 citations with "alcohol" in their titles; workbook v04; the expert reviewer.
- New: whether the sex-specific parts of targets should go on the screens now (this build) or wait for v04. Water for
  65 and over then shows no target.

## Tests and gates

- **Typecheck:** clean.
- **Unit:** 884 passed, 10 skipped (alpha.62: 878). New: `tests/unit/wording.test.ts` (the rules; v03's 11 hits; the
  screens' targets; every text the lifestyle screens show, for a 65-year-old, a 40-year-old and a 65-year-old with a
  safety Yes, against every rule).
- **Full run (Chromium, four sizes):** 395 of 397 passed, 2 skipped, none failed. Three for Today's note on who made
  the grades went in after it (it shows only in staging builds); the Three for Today, guardrail, evening, watch and
  accessibility specs then passed again on the final production build at phone and desktop sizes (128 of 128).
- **Staging end-to-end:** 15 of 15 (alpha.62: 14), on the final code. One earlier run of the same code failed once in
  the demo kit spec: it crossed midnight (UTC), so "4 days ago" read differently before and after its restore; it passed
  alone and in the next full staging run. New: `baseline2.staging.spec.ts`; the notices checked in
  `playbook.staging.spec.ts` and `daily.staging.spec.ts`. The demo kit's tiles, capacities and categories (read on 23
  December) and its CSVs and zips are the same as alpha.62's.
- **Budget:** all lines pass; app shell 137.3 of 150 KB, staging 137.5 (the wording list is read by the pack text filter, which is in
  the shell), CSS 14.9 of 15 KB, lifestyle pack 62.6 of 80 KB, data pack 408.5 of 450 KB.
- **Lighthouse:** accessibility 1.0. Performance 0.59–0.66, total blocking time 0.61–1.16 s, below the 0.85 assertion
  as since alpha.39.

## Not built, not tested

- **Not built:** a wording check for the data pack's converter (only the lifestyle converter, as the document says);
  everything listed as not built in alpha.62.
- **Not tested:** a restore of your own Baseline 2 seed (personal data; see above); a real phone and iPad, and WebKit;
  measured bedtime from your watch's own nights; a real v09 → v10 swap; text at 200%.
- **Audit findings still open:** 7 to 12.

## Package

- **Plain:** `release/mi-pwa-v1.10.0-alpha.63-staging.zip`, SHA-256 `988f3a4c873293b8`.
- **Baseline:** `release/mi-pwa-v1.10.0-alpha.63-staging-baseline.zip`, with the staging seed, made on the computer.
  SHA-256 `8cb9676d67955add`.
- **To reverse:** upload alpha.62's zip. Nothing in the personal database changes shape.
- **Not committed.** Production waits for Nova's go.
