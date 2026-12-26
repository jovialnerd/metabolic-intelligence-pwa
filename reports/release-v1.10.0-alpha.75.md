# Release v1.10.0-alpha.75 (staging): the skin AGE reading and early signals

Built on 25 December 2026 from alpha.74. Production stays on v1.8.0; this build's changes are in production builds too.

## Why

Step 4 of the workbook v05 work. Nova, 24 December, on the skin AGE reading: "Yes, for the next builds and if it's not
to the standards we'll take it out later." Boards 177–178 (Phase 16). Nova's answers, 25 December: "1. Staging and
production too 2. "What it predicts": leave it out. 3. Show them everywhere 4. As drawn".

## What changed

- **The signals pack, new** (`public/data/signals-v05.json`, 14.0 KB, 5.0 KB gz, SHA-256 `6652150bc284b5fd…`; pointer
  `public/data/signals.json`; converter `tools/build-signals.mjs`, `npm run signals -- --workbook <path>`; schema
  `schema/signals.schema.json`; types and loader in `src/signals/`; report `reports/signals-v05.md`, 0 errors,
  0 warnings). From workbook v05, the same file as data pack v11:
  - the skin AGE table (Glycation Pathway section 6): the line 0.01895 × age + 1.016 AU, 10 age bands (5 rated, 18 to
    70) with their spread and source, and 7 lines about the reading;
  - **"What it predicts" is left out of the file** (decision 2); a unit test checks it is not there;
  - Early Signals: 18 rows, 7 labelled, each with its direction, counts, what they show, forms, safety and PubMed IDs.
  - The age table is the glycation pack's, and each early row matches the data pack's label (unit tests).
  - The build carries its pointer (`__SIGNALS__`), the service worker precaches the file, and the app checks its
    SHA-256 before use. A file apart, so production gets the details too (decision 3) without the staging-only
    glycation pack, and the data pack stays v11 (no pack swap).
- **Entering a reading** (Add › Skin AGE reading, `#/markers/skinage`): date, three readings, their average (kept),
  the arm, and the workbook's five "Before a reading" checks. What did not hold is saved with the reading (new optional
  field `conditions` on marker rows; no database version change) and shown as "Taken without: …". The reading is metric
  `skin_af` (AU, 0.5 to 8, tier S, category 28 Glycation & Glycaemic Control), source `skinage`, the three readings and
  arm kept as typed. One batch, with Undo.
- **Rated as the workbook rates it** (Profile Input row 124, Glycation Pathway rows 20 and 73): Usual for age, Above
  usual, Well above usual, Below usual, ages 18 to 70; outside them, Track only, with the study's mean for orientation.
  Each reading in the history is rated at the age on its own day. Readings are written as Your Values writes them
  (two decimals at most: 2.5, 2.47).
- **Where it shows** (decision 1, staging and production):
  - Home › Body: a Skin AGE reading card after the Skin check (`skinage`, also in Edit My Focus);
  - its page (`#/today/skinage`): the reading on a bar with the usual range for your age, what an above or below
    reading means, the marks, the history, the change since the last reading against the smallest real change (about
    0.6 AU), About this reading (seven folded lines, What it is open), your age band and its source;
  - the Inputs hub: a source of its own, "Skin AGE reading · once a year" (due after 365 days), New reading;
  - Markers › Your Values: a row, as for other values;
  - staging only, the Glycation Map's stage 4: its word follows the workbook (Watch above or well above usual, Good
    otherwise, Track only outside 18 to 70, No data without a reading), and the stage's page shows the reading and
    About this reading. It never changes the Playbook's ranking.
- **Early signals** (decision 3 and 4, every build) on a supplement's Library page, after How you cook it: the EARLY
  SIGNAL pill in the header and a card for the 7 labelled items (direction, the line that it never changes the
  verdict, the counts, what they show, forms studied, safety, PubMed links); a Not yet card for the 11 others the sheet
  checked; nothing for items the sheet did not check.
- **Styles** load with the screens (`src/screens/skinage.css`, `earlysignal.css`; budget lines "skin reading CSS" 2 KB,
  "early signal CSS" 1 KB); the signals pack has its own budget line (10 KB).
- **Boards 177–178** record the decisions.
- **Version** 1.10.0-alpha.75.

## Checked against the boards

- **Built as drawn:** the entry form with three readings, the average, the arm and the checklist; stage 4 with the
  reading, the bar, the history and the change; About this reading folded; Psyllium Husk's early-signal card and
  pill; Spermidine's Not yet card.
- **Differences:**
  - About this reading has seven lines, not eight (decision 2);
  - the reading also has a page of its own and a card in Home › Body, so production can show it (decision 1); in
    staging, stage 4 shows the same reading block;
  - a reading is written without trailing zeros (2.5, not the board's 2.50 on the card), as Your Values does;
  - the three reading boxes are centred and share the row equally (on a phone the first build let the third box run
    off the screen; fixed before release, seen on screen).

## Tests and gates

- **Typecheck:** clean.
- **Unit:** 945 passed, 10 skipped (93 files). New `tests/unit/signals.test.ts`:
  - the pack's source is data pack v11's workbook; its counts; the age table is the glycation pack's; no "What it
    predicts"; each early row matches the data pack's label and the glycation pack's counts; the 7 labelled items;
  - **Excel parity:** `scripts/skin-golden.py` recalculates a copy of the workbook (LibreOffice) for 13 made-up ages and
    readings, 17 to 85 years (`tests/fixtures/signals/skin-golden.json`); the app's word, its usual range text and
    stage 4's word match all 13;
  - what a word means, the change line, the average of three; the metric and the Inputs hub source; the loader takes a
    good file and refuses a damaged one.
  - `tests/unit/backup.test.ts`: a reading with its three readings and marks comes back the same through a backup.
- **Full run (Chromium, four sizes):** 428 passed, 2 skipped, 0 failed.
- **New end-to-end** (`e2e/skinage.spec.ts`, production build): the Inputs hub card (None yet, then Fresh); the
  average of three (a comma accepted); two readings saved and a third undone; Home › Body's card (2.5, above usual);
  the page at 52 years: Above usual, "1.64 to 2.36 AU (average 2.00)", the meaning, "Taken without: no cream,
  sunscreen or self-tan.", the history (2.5 and 2.4, both above usual), "Up 0.1 AU: under the smallest real change";
  About this reading's seven lines and no "What it predicts"; age band 51–60; Your Values shows 2.5. No reading yet on
  the card and page; at 16 years Track only with the study's mean (1.14, spread 0.14). Psyllium Husk's pill and card
  (benefit on some markers; 5, 3, 2, 3; a PubMed link), Spermidine's and MSM's Not yet cards, and none for creatine. No
  serious or critical axe finding.
- **Staging end-to-end:** 24 of 24. New: the demo person (65) with a reading of 2.9 AU: the map's stage 4 Watch, the
  stage's page Above usual, "1.85 to 2.65 AU (average 2.25)", Home › Body's card the same; then 1.6 AU: Good, Below
  usual, "Down 1.3 AU: more than the smallest real change".
- **Budget:** all lines pass. App shell 143.4 of 150 KB, CSS 14.8 of 15 KB, skin reading CSS 1.0 of 2 KB, early signal
  CSS 0.4 of 1 KB, signals pack 5.0 of 10 KB, data pack 416.4 of 450 KB (unchanged).
- **Lighthouse:** accessibility 1.0; performance 0.50–0.56, total blocking time 1.2–2.2 s, as in alpha.74 (0.50–0.57)
  on this machine, below the 0.85 assertion as since alpha.39.
- **Seen on screen:** the entry form, Home › Body, the reading's page, Psyllium Husk, Spermidine and the Inputs hub at
  390 px; the entry form and the page at 820 px (screenshots, production build, light).
- **Release zip:** `release/mi-pwa-v1.10.0-alpha.75-staging.zip`, SHA-256 `14c85d82d648bb52…`; baseline
  `7f5bb3a3e9d42812` (`release\mi-pwa-v1.10.0-alpha.75-staging-baseline.zip`, the one to upload).

## Not built, not tested

- **Not built:**
  - importing readings from a file (typed by hand only; no AGE Reader export was seen);
  - a chart of the readings over the years (a list, and the change since the last reading only);
  - "What it predicts" (decision 2);
  - a layout of its own for the iPad (the phone layout, centred);
  - the early signal in a stack item's page or in search (the Library page only);
  - everything alpha.74 lists as not built, except step 4.
- **Not tested:**
  - dark mode on the new screens (screenshots were light; the styles use the app's colour variables);
  - a reading over 70 on screen (unit-tested with the workbook's 71 and 85), and a reading Well above usual on screen
    (unit-tested);
  - the stage 4 word Track only on the map (unit-tested);
  - a reading's change of the Inputs hub to Due after a year (the 365 days are unit-tested through the source);
  - the reading on a real phone, iPad or in the Android app; WebKit (not installed on this machine); a screen reader
    beyond axe; text at 200%.
- **Audit findings still open:** 7 to 12.
