# Release v1.10.0-alpha.74 (staging): cooking and buying

Built on 25 December 2026 from alpha.73. Production stays on v1.8.0; this build's changes are in production builds too.

## Why

Step 3 of the workbook v05 work. Nova, 24 December: "Step 3 it's in, the cooking-method should be in." Boards 175–176
(Phase 15). Nova's answers, 25 December: "1. Stack totals: keep it as drawn 2. Starting method: the workbook's 'best
everyday preparation' until you pick one (as drawn) 3. AGE figures: 'times the lowest' within each food only 4. Home ›
Nutrition: the three cards as drawn".

## What changed

- **The kitchen pack, new** (`public/data/kitchen-v05.json`, 225.1 KB, 33.4 KB gz, SHA-256 `589775e2245a2de2…`;
  pointer `public/data/kitchen.json`; converter `tools/build-kitchen.mjs`, `npm run kitchen -- --workbook <path>`;
  schema `schema/kitchen.schema.json`; types and loader in `src/kitchen/`; report `reports/kitchen-v05.md`, 0 errors,
  1 warning: the probiotic's product label claim "count guaranteed to the expiry date", read as buying advice, as in
  the glycation pack). From workbook v05, the same file as data pack v11:
  - Food Preparation: 183 rows for 101 foods (47 with more than one method);
  - Composition per g's own row for each method of the 43 foods that have more than one (111 rows), and each food's
    method in the workbook (Ingredient Master's "Preparation (choose)", the same as its "Best everyday preparation"
    for all 43);
  - Sourcing & Contaminants: 175 rows; Organic vs Conventional: its six summary lines.
  - Checks that stop the build: every name resolves to Ingredient Master; every method that can be chosen has its own
    composition row; each food's chosen method is among its rows; priorities in their sets; every source code is in
    Sources; the wording rules.
  - **Why a file apart:** with these rows, the data pack measured 460.3 KB gz, over its 450 KB budget. A data pack v12
    was built to measure it and then removed: **data pack v11 stays** (rebuilt from the workbook to check: byte for byte
    the same), and nobody gets a pack swap.
  - The build carries its pointer (`__KITCHEN__` in `vite.config.ts`), the service worker precaches the file, and the
    app checks its SHA-256 before use. Older kitchen files would stay on the server, not precached.
- **How you cook it** on a food's Library page (`CookingCard` in `src/screens/Kitchen.tsx`), under the header:
  - your way among the methods with a composition row, as chips; it starts as the workbook's own method and stays
    until you pick another (kept on the phone, setting `kitchen.ways`, in your backups like other settings);
  - each method's AGEs as times the lowest for that food (the 2010 CML test), as bars, with "not measured" where the
    workbook has no figure; no figure across foods (decision 3);
  - for your way: heat by-products, grill and smoke by-products, acrylamide where measured, nutrients against raw, and
    how to do it well; the source codes in the texts become links under the card;
  - a day's protein, potassium, zinc and vitamin B6 for your way: that method's composition per g × the food's daily
    amount;
  - the workbook's note: compare these methods within this food only; no value changes the food's grade.
  - A food with one method shows it, with no chips and no bars.
- **Your way changes only that food's page** (decision 1): foods never enter a stack (the workbook's README says so;
  a unit test checks that no stack item has a choice of method), so no stack total, upper limit or Stack screen changes.
- **Buying it** (`BuyingCard`) on every item's Library page (175 items, supplements too) and on a stack item's page
  (Change a dose, under the dose): the priority, main risk, what tests found, what to buy, how to cut exposure, the body
  test if any, organic priority with why, the official limit, and the sources as links. A food whose organic priority
  matters links to Organic or not.
- **Home › Nutrition** (decision 4): its line now ends "and how you buy and cook", and three cards follow the Plan
  and Stack check cards:
  - **Buying your stack:** how many of your stack's items have a high or medium sourcing priority, and how to buy each
    high one (it follows the Builder: 5 of 21 with the first start's full stack and NSF gate; 5 of 25 with the gate
    off); each row opens the item's Library page;
  - **Cooking:** the five foods where the method changes AGEs most (eggs up to 31×, tuna, chicken breast, soy, salmon)
    with the lowest method; each opens the food;
  - **Organic or not:** where it is worth the money; opens the page.
  The three are also in Edit My Focus (`buying`, `cooking`, `organic`).
- **Organic or not** (`#/today/organic`): the workbook's six lines, and the 12 items where organic matters most.
- **Styles** load with the cards (`src/screens/kitchen.css`; budget line "kitchen CSS", 2 KB); the kitchen pack has
  its own budget line (40 KB).
- **Boards 175–176** record the decisions.
- **Version** 1.10.0-alpha.74.

## Checked against the boards

- **Built as drawn:** the chips, the bars with times the lowest, the way's details, the day's four amounts and the
  note; Buying it on the food, below the evidence; the Organic or not link; Buying it on Omega-3 Fish Oil's stack page;
  Home › Nutrition's three cards; Organic or not with its six lines and where it matters most.
- **Differences:**
  - "Do it well" shows the workbook's whole text (the boards: its first sentence);
  - How you cook it lists its own sources (the grill by-products' study), as Buying it does;
  - an acrylamide line shows where the workbook measured it (not drawn: chicken breast has none for its poached way);
  - on the stack page, Buying it sits under the dose card, as drawn; the date, reason and history follow it;
  - the board's "5 of your 25 items" was the full stack without the NSF gate; with the first start's choice (gate on)
    the card reads 5 of 21.

## Tests and gates

- **Typecheck:** clean.
- **Unit:** 936 passed, 10 skipped (92 files). New `tests/unit/kitchen.test.ts`:
  - the pack's source is data pack v11's workbook, its counts, every row resolves, only foods have methods, and no
    stack item has a choice of method;
  - each food's workbook method is the data pack's, with the same composition row;
  - **Excel parity:** `scripts/kitchen-golden.py` sets each of the 68 other methods in a copy of the workbook and
    recalculates it in LibreOffice (`tests/fixtures/kitchen/golden.json`); the app's day amounts (composition ×
    daily amount) match all 61 per-day nutrient columns of Ingredient Master for every one, to 1e-9;
  - your way's fallback; chicken breast's bars and day amounts as drawn; texts without source codes, the codes as the
    data pack's sources; the full stack's buying (5 high, 8 medium of 25); the five largest cooking differences; the
    12 organic items and the six lines; the loader takes a good file and refuses a damaged one.
- **Full run (Chromium, four sizes):** 424 passed, 2 skipped, 1 failed: `skin.spec.ts`, the warm-up line read "Hold
  still" before "Getting the face detector ready…", in a screen this build does not touch. All Skin tests passed 33 of
  33 on repeat. No app code changed after the full run.
- **New end-to-end** (`e2e/kitchen.spec.ts`, production build): chicken breast's card under the header and above the
  evidence; five ways with poached picked; the five bars (1.0×, 5.3×, 4.8×, 4.4×, 8.8×); 43 g protein; no source code
  in the text; picking grilled gives 46 g and its own advice, and stays after a reload; Buying it (medium, the
  official limit's link to eur-lex); Organic or not's six lines and 12 items; fish oil: Buying it the same on its
  Library page and its stack page, and no cooking; Home › Nutrition's line, 5 of 21, fish oil's advice, the five
  foods, the organic line, then 5 of 25 with the gate off; a cooking row opens the food. No serious or critical axe
  finding on any of these pages.
- **Staging end-to-end:** 23 of 23.
- **Budget:** all lines pass. App shell 143.1 of 150 KB, CSS 14.8 of 15 KB, kitchen CSS 0.8 of 2 KB, kitchen pack 33.4
  of 40 KB, data pack 416.4 of 450 KB (unchanged).
- **Lighthouse:** accessibility 1.0; performance 0.50–0.57, total blocking time 1.2–2.0 s, below the 0.85 assertion
  as since alpha.39 and lower than alpha.73's report (0.64–0.69). This session runs on a new machine: alpha.73's and
  alpha.74's staging builds, measured side by side here (alternating, two runs each, twice), scored the same (alpha.73
  0.38–0.46, alpha.74 0.41–0.44). Precaching the kitchen file made no difference either (0.51–0.54 without it).
- **Seen on screen:** chicken breast, fish oil's stack page, Home › Nutrition and Organic or not, dark and light
  (screenshots, production build).
- **Release zip:** `release/mi-pwa-v1.10.0-alpha.74-staging.zip`, SHA-256 `2948d22cc39708de…`; baseline
  `83486e7aa2f48273` (`release\mi-pwa-v1.10.0-alpha.74-staging-baseline.zip`, the one to upload).

## Not built, not tested

- **Not built:**
  - foods in a stack (decision 1: kept as drawn; the workbook keeps foods out of stacks too);
  - a method's AGE amounts in mg per 100 g across foods (decision 3);
  - the iPad's wider layout (the cards show as on a phone);
  - the skin AGE reading and the Early Signals label (step 4); a page for each AGE method (from alpha.73);
  - everything alpha.73 lists as not built.
- **Not tested:**
  - a food with several methods and no AGE figure at all, on screen (the bars then do not show; unit-tested only);
  - your way after a backup and restore (it is a setting, and settings are in backups, but the round trip was not run
    for this key);
  - a food whose method you picked and that a later kitchen pack drops: the page falls back to the workbook's method
    (unit-tested), with no notice to you;
  - Organic or not opened from Home › Nutrition's card (it was opened from a food's link);
  - a real phone and iPad, WebKit; a screen reader beyond axe; text at 200%.
- **Audit findings still open:** 7 to 12.
