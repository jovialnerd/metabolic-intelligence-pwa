# Release v1.10.0-alpha.73 (staging only): the Glycation Map

Built on 25 December 2026 from alpha.72. Production stays on v1.8.0.

## Why

Step 2 of the workbook v05 work. Nova, 24 December: "Than let's see the boards for the glycation map page in
Home › Health (step 2)." Boards 173–174 (Phase 14). Nova's answers, 25 December: "1. Glycation Map 2. Keep Changes
3. Drop 4. Use the home average 5. Ok with no show": the name; the workbook's words changed as drawn; gums out of the
map too; stage 5's blood pressure from the home average; Take care shown to everyone, so no answer shows.

## What changed

- **Home › Health** gets the Glycation Map's card (`GlycationCard` in `src/screens/Glycation.tsx`, card id
  `glycation`), right under the Health card; the group's line names the map. The card is pickable in Edit My Focus.
  It shows your two lines, blood-sugar control (the workbook's 28a) and AGE exposure (28b), each with its word, and
  Look here first; › opens the map. Before the safety check it says to answer it first.
- **The map** (`#/today/glycation`):
  - the workbook's intro, and its "This is a map, not a score: it never changes your Playbook" as a pill;
  - **Your two lines:** each line's word (the worst of its numbers, from the Playbook's own engine run), its numbers
    with their words (HbA1c, fasting glucose; tobacco, vaping, ultra-processed food, eGFR, urine albumin), the three
    steps with grade and note, and the food line; the workbook's reminder that a better HbA1c is not proof of fewer
    AGEs. Under 18, the workbook's "Under 18" line takes the place of the steps;
  - **Look here first:** the stages at the worst word, or "No weak number among those entered"; "a pointer, not a
    diagnosis";
  - **The five stages** (Drivers, then 1 to 5) on one line: the workbook's words, how many steps were checked and how
    many held up, and your word for the stage (the workbook's "For you": the worst of that stage's numbers). Build-up
    reads the skin reading, which comes in step 4, so it shows No data;
  - **What has been shown:** the 5 best-supported steps with grade, verdict and sources, 11 more (mixed or no clear
    effect) one tap away, supplements and superfoods, what nobody has shown, what to do;
  - **Take care:** the workbook's "Pregnant, ill or frail" line, to everyone (and "Under 18" under 18).
- **A stage** (`#/today/glycation/0` to `5`): your numbers for it with the stage's word; what acts there in three
  groups (habits and exposure, cooking, food choice), what held up first, the rest counted by verdict one tap away;
  supplements: the workbook's own line ("Nothing here is proven, and none of it is a reason to buy a product.") with
  what was checked one tap away; how fast, and what is not shown.
- **The app's words** (`src/glycation/view.ts`, `APP_WORDING`): eight rules, each tested to still match glycation pack
  v05: the drugs sentence of "Supplements and superfoods" and the RAGE-blocker sentence of stage 5 out; "Lifestyle
  Priorities" becomes your Playbook (two places); "28a and 28b" become blood sugar and AGE exposure (two places);
  "What nobody has shown" keeps its first sentence; the Drivers stage reads "body fat, eating pattern, sleep and
  stress". Then alcohol is taken out, as for every workbook text (`appText`).
- **Steps not listed:** the gum step (AM043) and the three whose names are about alcohol (AM039 "Little or no
  alcohol", AM090 "Milk or beer marinade", AM119 "Grapes and alcohol-free muscadine wine"): 166 of 170 are shown, and
  each stage's count is of those.
- **Stage 5's blood pressure** is the Blood Pressure card's own 7-day home average (the same value it shows), scored
  with the workbook's cut-offs for clinic systolic pressure. While that card waits for a week of readings, the map
  says "not enough home readings this week". It is used on the map only: the Playbook's ranking does not read it.
- **The Playbook's state** carries the engine's result (`result` in `src/lifestyle/use.ts`); its glycation lines leave
  out hidden actions and their food line goes through `appText`, as the other lines do (`appView`).
- Production builds carry the code but never show it: no card, no page, not in Edit My Focus (`hasLifestyle()`).
- **Styles** load with the map (`src/screens/glycation.css`; budget line "glycation map CSS", 2 KB).
- **Boards 173–174** were redrawn with gums out and record the decisions.
- **Version** 1.10.0-alpha.73.

## Checked against the boards

- **Built as drawn:** the card under the Health card; the map's two lines with numbers, steps and food line; Look here
  first; the five stages on a line; what has been shown; Take care; Stage 2 with its numbers, groups, supplements line,
  how fast and not shown.
- **Differences:**
  - "What to do" is added at the end of "What has been shown" (the workbook's own line; not on the boards);
  - Look here first is its own card on the map (on the boards only on the Health card);
  - the stage page's groups are "habits and exposure" (the boards: "smoke and habits"), as stage 1 has no smoke
    steps;
  - the counts on the boards' first draft (17 and 65 steps) are now 16 and 64, with the gum step and an alcohol step
    out;
  - inputs the app does not have yet (urine albumin, the stress scale, the skin reading) say so in place of "not
    entered".

## Tests and gates

- **Typecheck:** clean.
- **Unit:** 925 passed, 10 skipped (91 files). New: `tests/unit/glycation-view.test.ts` (every wording rule still
  matches; no drug, sheet name, part code, figure for one sex, gums or alcohol in any text the map shows; the changed
  sentences word for word; the four steps left out; the worst word; each stage's inputs; Look here first in all five
  cases; the Playbook line's grade and note; each stage's count and what held up; stage 2's groups). Updated: the
  Health group's cards.
- **Full run (Chromium, four sizes):** 421 passed, 2 skipped, 1 failed: `train.spec.ts`, the caffeine counter read
  100 of 300 mg after three quick taps, in a test and screen this build does not touch. It passed 15 of 15 on repeat
  (all Train tests, four sizes, three times). No app code changed after the full run.
- **Production check** (in `home-groups.spec.ts`): no map card in Home › Health, the group's line unchanged,
  `#/today/glycation` opens Home, and Edit My Focus does not offer the map.
- **Staging end-to-end:** 23 of 23. New in `e2e/glycation.staging.spec.ts`, for the demo person with the demo kit's
  answers:
  - the card sits right under the Health card; both lines Good; "no weak number among those entered";
  - the map's HbA1c (5.1 %) is the same as Glucose Control's row, and stage 5's hs-CRP the same as Inflammation's;
  - tobacco 0, ultra-processed food 15 %, urine albumin "not in the app yet"; three steps on each line; the food line;
  - the stage words Good, Good, Good, Good, No data, Good; stage 2's count (64 checked: 3 supported, 1 promising,
    2 mixed); 5 shown steps; the supplements line; Take care;
  - stage 5: the Blood Pressure row says Waiting, and the map says "not enough home readings this week"; its "not
    shown" ends before the RAGE-blocker sentence;
  - stage 2's words, its four cooking steps and its supplements line; Drivers has no gums;
  - no drug, alcohol, gums, workbook sheet name, part code or "Yes" anywhere on the map; no serious or critical axe
    finding on Health, the map or stage 2;
  - before the safety check, the card and the map point to it; Edit My Focus offers the map.
- **Budget:** all lines pass. App shell 142.8 of 150 KB, CSS 14.8 of 15 KB, glycation map CSS 1.2 of 2 KB.
- **Lighthouse:** accessibility 1.0; performance 0.64–0.69, total blocking time 0.49–0.66 s, still below the 0.85
  assertion as since alpha.39.
- **Seen on screen:** the demo person's Health, the map and stage 2 in dark and light (screenshots, staging build).
- **Release zip:** `release/mi-pwa-v1.10.0-alpha.73-staging.zip`, SHA-256 `413b13927962547b…`; baseline
  `fc8be1bff942bcd5` (`release\mi-pwa-v1.10.0-alpha.73-staging-baseline.zip`, the one to upload).

## Not built, not tested

- **Not built:**
  - a method's own page (verdict, how to do it, under 18, 65 and over, safety, limits, studies): the rows are not
    links yet;
  - the skin AGE reading (step 4): Build-up shows No data; the Early Signals label on supplement pages (step 4);
  - cooking methods and sourcing in Nutrition, Library and Stack, with the cooking-method choice (step 3);
  - the map on an iPad's wider screen (it shows as on a phone, one column);
  - everything alpha.72 lists as not built.
- **Not tested:**
  - a person with Watch, Act or Clinician first lines, on screen: Look here first's five cases are unit-tested only,
    as the demo person is Good throughout;
  - the under-18 view on screen (the "Under 18" line in place of the steps): not run with an under-18 profile;
  - stage 5 with a home average: the demo person's Blood Pressure card waits for a week of readings, so the scored
    home average was not seen on screen. Home readings usually run lower than clinic ones, and the workbook's cut-offs
    are for clinic readings, so the word it gives may be milder than at a clinic;
  - the eating-disorder and kidney food lines on screen (the engine's own tests cover them);
  - the eleven mixed steps' texts beyond their names, and the texts of methods behind "N more" (the wording test covers
    method names and where they were shown);
  - a real phone and iPad, WebKit; a screen reader beyond axe; text at 200%.
- **Audit findings still open:** 7 to 12.
