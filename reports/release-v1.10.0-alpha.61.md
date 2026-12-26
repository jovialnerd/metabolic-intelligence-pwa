# Release v1.10.0-alpha.61 (staging only): the Playbook, and Stack, Foods and Map on workbook v03

Built on 23 December 2026 from alpha.60. Production stays on v1.8.0.

## Why

Nova, 23 December: "If you ready, Let's go with Phase 3", then "Both in one build". Lifestyle phase 2 (the Playbook,
design boards 139–145) and phase 3 (Stack, Foods and Map moved to the merged workbook
`MetabolicMarkers_Nutrients_SuperFoods_Supplements_v03.xlsx`, and its food and supplement rules in the Playbook) ship
together. Nova's three choices for phase 3, 23 December:

- stack items whose verdict changed: **flag them and keep them as they were**;
- Playbook pairings: **recommended items only**;
- Map's category pages: **every marker, tagged by clinical validity**.

## What changed

- **Data pack v10, schema 2** (`tools/build-datapack-v2.mjs`, `npm run datapack2`; `schema/datapack-2.schema.json`;
  `reports/datapack-v10.md`). The old converter cannot read the merged workbook (3,724 errors: new columns, one
  composition row per preparation, new verdict words), so schema 2 has its own converter. Same rules: Excel's saved
  values only, the workbook is never written, any error stops the build.
  - 175 items: 64 supplements, 13 food powders, 95 foods, 3 practices. Ten verdict words. Stack roles Core 6, Full 19.
  - 422 graded rows (foods included), 368 specific markers with clinical validity (13 removed by the workbook are kept
    apart with the reason), 1,209 sources that pass the screen of 3,220 screened (1,053 counted), 119 pairing rules,
    341 watch-list rows, 149 change notes (this workbook's own; the history it carries from v09 repeats IDs).
  - Checks: every formula had a value; each item's 61 per-day nutrient columns equal Composition per g for its chosen
    preparation × daily amount; stack parity, 168 totals, largest difference 2.7e-16; the four stack flags against
    role and NSF status; supplements' role against verdict; every verdict but Insufficient evidence has ≥5 counted
    sources; the schema. 0 errors, 0 warnings.
  - v09's 75 IDs name the same items in v10 (a unit test checks it), so stack rows keep pointing at what they meant.
  - Left out of the phone's pack, kept in the workbook: Food Preparation, Sourcing & Contaminants, Organic vs
    Conventional, the other preparations' composition rows, and fields no screen shows (listed in the pack report).
  - The pack is 1.79 MB, **408.5 KB gzipped**. The data-pack budget is now 450 KB for schema-2 packs (150 KB for
    schema 1). See "For your decision".
- **Verdicts in one place** (`src/content/verdicts.ts`): the ten words in one order, their pill colours, "Not enough
  evidence" for Insufficient evidence, item types, the stack role. Search, Library, Map, the protocol audit and the
  day plan use it. The audit adds an "Optional" group (evidence passes for a goal; not in a stack).
- **Stack: flag, keep as is** (`src/stack/keep.ts`, `src/stack/active.ts`, Stack › Builder):
  - When a schema-2 pack replaces an older pack on a phone, the app records the swap once (`stack.keep`).
  - From then on, each item whose verdict, stack or daily amount changed keeps v09's place and amount on every screen
    that uses the stack (Today, Plan, Stack, Map, Library, Search, Inbox's limit warnings).
  - Stack shows a card: each item's old and new verdict, stack and daily amount, and the workbook's evidence summary as
    the why. **Use v10** or **Keep as it was** adds a dated stack row, so history is kept. A dose you set yourself
    stays yours.
  - A fresh phone (no older pack) gets v10 as it is.
  - On a phone that ran v09 with the default choice (full stack, gate on), the card lists 8 items: beta-alanine (Keep →
    Conditional; it stays in the full stack), beetroot powder (Keep, fix dose → Recommended food; 5 g → 15 g),
    fenugreek and spirulina powder (Conditional → Recommended food), chlorella, Ceylon cinnamon and pomegranate powder
    (Conditional → Supportive food), and L-theanine (0.3 g → 0.2 g). In the core stack: beta-alanine (it leaves the
    core stack) and beetroot powder.
- **Library › Ingredients:** Supplements & powders (77), Foods (95), Practices (3). The verdict filters are the ones each
  list uses. An item page shows its type, preparation, sourcing risk and the note for 65 and over where the workbook
  has one.
- **Map › a category:** every marker, with its clinical validity; research-only and not-recommended ones last and
  greyed; "What it tells you" folds out with "How to read it".
  - Schema-2 markers are mapped to the app's metrics by name (`MARKER_METRICS_BY_NAME`). Each metric sits where v09
    had it; split rows send each metric to its own marker (ALT, AST, GGT, ALP and albumin are five markers now); the
    Polar fitness test goes to "Wearable or estimated VO₂max"; sit-to-stand power takes the chair-stand tests.
  - Whole-blood NAD+ left the workbook ("does not track age or lifestyle"), so a NAD+ reading has no marker and
    Cell Homeostasis has none the app can store.
  - Counts change everywhere the same way: for example Micronutrient Status is "of 16 markers", not "of 9". The demo
    person now lights 29 of 32 categories (Cell Homeostasis was lit by NAD+).
- **Foods on a category** come from the pack's graded rows: grade A and B open, C and D folded, with the amount the
  studies used, the preparation and the main sourcing risk. Foods content v1 (workbook v10's per-serving grading)
  stays for schema-1 packs.
- **The Playbook** (Plan › Playbook, staging builds only):
  - **Safety check first** (You › Safety check, board 141): the six questions as yes or no.
  - **Plan › Playbook** (board 139): the top six in the engine's order with grade, status and your number; every
    ranked action one tap away; the five aims; not for now. A clinician-first card when a reading calls for one.
  - **One action** (board 140): your number, the target for your age, how it is adapted, where it helps most (each
    category links to its page), what to track, what to take care with, and 1 to 5 stars with a note.
  - **With food and supplements** (phase 3): the workbook's rules for the action, for items it recommends (Keep, Keep,
    fix dose, Recommended food) or puts in a stack, and for items in your own stack.
  - **Privacy:** a reason that comes from one of your safety answers is never shown, only that the safety check led to
    it ("Left out after your safety check", "Agree a target with your clinician"). Rank and grade only, never the
    leverage number.
  - **You › Your two goals** (board 142), **Inbox › Habits check** (board 143, 7 questions; vegetables in 80 g
    portions, stored as grams), **Inbox › Monthly check-in** (board 144, PHQ-2 and GAD-2 as written, the ONS
    loneliness question; no score).
  - **Inbox** reminds of the monthly questions once the safety check is done, every 30 days.
  - **Today's Priorities** (board 145): an optional My Focus card, three Playbook actions; on a rest day the
    workout-type actions wait. Calm mode hides it (decision 6), and its note names it.
- **No alcohol in pack texts:** the merged workbook mentions alcohol in 3 safety notes, 1 evidence summary, 2 study findings, 7
  marker texts and 1 category line. They pass the same filter as the lifestyle texts when the pack is read for the screens
  (`src/content/app-text.ts`); the pack file stays as the workbook wrote it. The four pairing rules about drinking name
  no item in the pack, so they never show.
- **Old pack names in words:** the match-day plan, Stack › Timing and Change a dose said "v08"; they now name the
  loaded pack.

## Differences from the boards

- **139:** "Your number" reads from the inputs each action is scored on, e.g. "No data yet: strength training days per
  week", not the board's hand-written "No strength workouts in 28 days".
- **140:** a "With Food and Supplements" section is added (phase 3). "The evidence, in Library" is not built: the
  Library has no lifestyle evidence page yet. The rating says "Kept on this phone only": it is not put into a share
  or feedback (the board said "only when you tap"; that tap is not built).
- **142:** in You › Goals only; not an onboarding step yet.
- **144:** the answers are not filled in from last month (a check-in starts fresh).
- **145:** the card is off until you tick it in Change Cards (it is optional); the board's "This week: 0 of 2" counts
  are not built: the card shows the target and your number.

## Tests and gates

- **Typecheck:** clean.
- **Unit:** 859 passed, 10 skipped (alpha.60: 843). New: `playbook.test.ts`, `stack-keep.test.ts`, the
  schema-2 pack checks in `datapack.test.ts`, the swap in `pack-loader.test.ts`; tests that named v09's data now name
  v10's (with comments), and the v09 marker map is still checked against pack v09.
- **Full run (Chromium, four sizes):** 395 of 397 passed, 2 skipped, none failed. After it, the alcohol filter for pack
  texts went in; the eleven specs that show pack texts then passed again on phone and desktop sizes (164 of 164).
  First run: 21 failures, all from v09 data in the tests or the Calm
  note naming a card production does not have (fixed), and two onboarding tests whose loop waited 100 ms for a step
  (made to wait for the step instead).
- **New end-to-end:** `pack-v10.spec.ts` (Library types, a category's markers and foods, the Stack's kept items) and
  `playbook.staging.spec.ts` (safety check, Playbook, one action with pairings and stars, goals, habits, check-in,
  Inbox, Today's Priorities and Calm mode, axe on each).
- **Staging end-to-end:** 12 of 12, on the final code. The demo kit's CSV files match alpha.60 byte for byte and its zips hold the same
  files. Its tiles: Biological age and capacities unchanged; every category's marker count changes with v10.
- **Budget:** all lines pass; the data pack at 408.5 of 450 KB gzipped; app shell 135.5 of 150 KB (staging 136.5); lifestyle pack 62.6 of 80 KB.
- **Lighthouse:** accessibility 1.0. Performance 0.51–0.54, total blocking time 1.5–2.2 s, below the 0.85 assertion
  as since alpha.39 (alpha.60: 0.49–0.52 on this machine).
- **First install:** the bigger pack is written to the phone's database at first start. Here, onboarding's last step
  once took 0.94 s instead of about 0.1 s while that write ran.

## For your decision

- **Pack size:** 408.5 KB gzipped against the old 150 KB budget, almost all evidence: the 1,209 screened sources are
  185 KB. Options: keep it (set to 450 KB here), or ship only the 1,053 counted sources.
- **Paper titles:** 19 citations contain "alcohol", 17 of them as "non-alcoholic fatty liver disease". They are shown
  as published. Hide those rows, or keep them?
- **Workbook v04:** the check-in's cut-offs (PHQ-2, GAD-2, loneliness), and rewording the texts the alcohol rule
  shortens.

## Not built, not tested

- **Not built:** the Library's lifestyle evidence page; sharing a rating; the goals step in onboarding; the "this week"
  counts on Today's Priorities; welcome screens 2–5 in 3D (boards 146–150); the check-in's scoring (needs v04).
- **Not tested:**
  - **A real v09 → v10 swap on your phone.** The code that records it is unit-tested with a v09 then a v10 pack, and
    the Stack card end-to-end with the record written directly; the phone's own swap needs your phone.
  - On a real phone and iPad: the Playbook screens, the first-install write of the bigger pack, and the 3D welcome.
    WebKit has not run here since alpha.28.
  - Text at 200% on the new screens.
- **Lighthouse** below its assertion; see above.
- **Audit findings still open:** 7 to 12.

## Package

- **Plain:** `release/mi-pwa-v1.10.0-alpha.61-staging.zip`, SHA-256 `276076a9b964683b`.
- **Baseline:** `release/mi-pwa-v1.10.0-alpha.61-staging-baseline.zip`, with the staging seed, made on the computer.
  SHA-256 `fd97a3cd408b46a8`.
- **To reverse:** upload alpha.60's zip. Pack v09 is still in the build's folder; a phone that went back would reload
  v09 and keep every personal row.
- **Not committed.** Production waits for Nova's go.
