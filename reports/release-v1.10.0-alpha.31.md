# Release v1.10.0-alpha.31 (staging only): the welcome and the first days

Date: 2026-12-18. Production stays on v1.8.0. Android app: 1.0.3 (unchanged). Builds on alpha.30.

## Why

Nova asked (18 Dec) for the four welcome screens in the app, a way to see them again without losing data, and for
onboarding's screens (boards 72–78 of the design page) to match the design.

## What changed

### Welcome (boards 68–71)

- **Four screens before Step 1 on a new phone,** with the design's own pictures (SVG markup, kept in
  `src/screens/welcome/art.json`).
  - Screen 1's map redraws for the capacity tapped, by touch or by Enter on the keyboard.
  - Every picture draws itself in, then a slow light runs along its lines. With reduced motion they show still.
  - Skip goes to Step 1. Back from Step 1 returns to screen 4.
- **Replay the welcome:** a new row in You › Your setup shows the four screens again. It writes nothing and ends on
  Today.

### Step 1 (board 72)

- The lead now says the main goal sets your headline and leads My Focus.
- Each goal card has its one-line promise in gold (for example "The map, and the study behind every number").
- The athlete card reads "I train or compete in a sport", with the design's description.
- A Back button returns to the welcome.
- Focus tags, Make main and "Not sure yet? Keep it simple" stay.

### Step 2 (board 73): "Your Sports and You"

- **Birth date** now says which age band your values come from ("Age 38: your values come from the 30–39 age band").
- **Your main three sports:** three lists, each with Polar Flow's 18 sport groups and its 81 single sports; the first
  is main, and a sport can be picked once.
- **A live line** says what the main sport picks: "Main: Tennis. Your quick test: quick jump test; your map starts at
  Athletic Drive." With no sport, the main goal picks.
- **The five kinds** decide the test and the capacity:
  - power sports: quick jump test, Athletic Drive;
  - strength: quick jump test, Maximal Strength;
  - endurance: resting heart rate, Aerobic Capacity;
  - balance and control: balance check, Injury Resistance;
  - everyday: chair stands, Recovery Capacity (longevity with no sport: chair stands, Metabolic Flexibility).
- **Match days and plans still work:** the app's own sports follow from the Polar picks (beach volley → beach
  volleyball, soccer and futsal → football, strength training and kettlebell → gym, and so on; any other sport is
  Other). A setup made before keeps its sports until you change the lists.
- Your usual week, sport on each match day, sex, wake and sleep times, Show the science and What Changes (on a re-run)
  stay. The sports lists are asked for every goal except coaching only.

### Step 3 (board 74): "What Does Your Data Already Know?"

- Pick all you have: **watch or ring, smart scale, lab results,** or **nothing yet** (on while nothing else is).
- What you pick opens what it needs:
  - watch: the Health Connect card for this phone (Allow access in the Android app, the export steps in a browser,
    the Apple Health note on an iPhone);
  - labs or scale: Import a File, and Type in a panel for labs.
- **Your first three bars:** a preview of the metric your answers start with. Labs give fasting glucose, else a watch
  gives overnight HRV, else the kind's own (chair stands, resting heart rate or the balance check).
- **Decode My Baseline ›** saves and opens the blueprint. Skip for now and Back are links below it.
- **Restore a backup** stays, as one line at the bottom.
- "First Things to Add" left this step: what you pick now leads to the same places.

### Blueprint (board 75)

- "Your Blueprint Is Ready", built from your three answers: what leads My Focus, your sports, the capacity you watch
  (with how many categories feed it), your quick test, your first three bars (with your age band), and your day pairs.
- **Unlock My Playbook ›** opens Today; **Change my answers** goes back to Step 2.
- It replaces the old last step (the first goal path or system pages), which stays reachable from Train and Library.

### My Focus, days 1–7 (board 76)

- **Your Blueprint card** with "Day N", in the words of the welcome screen that fits the main goal (sport: "A single
  morning rarely tells the whole story"; biomarkers and coaching: "Health isn't a collection of random numbers";
  energy and fitness: "A value means little without context"), made specific with your test, capacity and age.
  Its chips: the capacity, the test, the first bars. **See What My Data Is Telling Me ›** opens the capacity.
- **The quick test card:** what to do, "Day pairs start after 7 mornings · N of 7" with seven dots, and **Take My
  First Reading ›**. Once today's reading is in, it says so.
- Both show for seven days after setup, and not on a phone that kept its setup from before onboarding.

### A capacity's page (board 77)

- The heading uses the short name ("Athletic Drive"), with "The capacity Tennis leans on · fed by 5 categories" for
  the capacity onboarding picked.
- **How It Connects:** the capacity, the categories that feed it and the cell system each comes through. A category
  is dashed until a reading lands in it, then filled.
- **Light Your First Node:** the quick test and **Light My First Node ›** (to the check-in), until something is
  measured; and a link to the whole network in Insights.
- Categories Behind It moved up under the map; the bars, your measurement and Systems Behind It follow.

### Morning check-in (board 78)

- **The quick test first,** with "For Tennis" and three boxes (jump, balance) or one (resting pulse, chair stands).
  The best try is saved: a jump typed in cm is stored in metres, a pulse keeps the lowest. "Best so far" and "this is
  morning N" update as you type. It shows for a setup made through onboarding.
- How You Feel starts with Energy.
- **Yesterday, from your logs:** usual diet, doses ticked in yesterday's plan ("19 of 21") and the session or the
  day's type.
- **Save and See My Morning ›;** the saved card's button opens this morning (Today › Readiness).
- Saving now refreshes the screens that share reads (Health Score, My Focus) at once; before, they could show the
  old values until the app was opened again.

### Athletic Drive

- The capacity "Power Output" is now **Athletic Drive**, with the runner icon, everywhere it is named.

### Profile accent

- The main goal's colour marks what is yours on the new cards (the blueprint card's edge, the bridge line, the map):
  ember for sport, deep sea for biomarkers, daylight for energy and fitness, violet for coaching.

## Not in this release

- **Day pairs themselves** (the design's yesterday-and-today screens, boards 79 onward). The count of mornings starts
  now; the screen that lines them up is still to build.
- Navigation builds 2–4.

## Tests and gates

- **Unit:** `tests/unit/firstdays.test.ts` (new, 13):
  - the Polar list (18 groups, 81 singles, each once) and how it maps to the app's sports, both ways;
  - what the answers pick, for every kind and goal;
  - the first bars; every quick test's metric and unit, with the jump's cm to m in both directions;
  - the headlines; the first week's days;
  - the welcome's pictures: six maps, plain SVG, every class styled.
  - Vitest: 572 passed, 10 skipped.
- **End-to-end:**
  - `e2e/onboarding.spec.ts` now walks the whole path: the welcome (tap and keyboard on the map, focus on each new
    screen, Back from Step 1), the three steps, the blueprint, the first-week cards, the capacity page and its map,
    the first quick test (and the node it lights), then Replay the welcome writing nothing.
  - The re-run, coaching, Android app and dark-look tests use the sports lists and source picks; axe in both looks
    on every new screen.
  - `a11y` adds the welcome; `hc-export` and `morning` follow the new steps and button.
  - Chromium: 237 of 237 passed. Staging: 8 of 8 passed.
- **Typecheck:** clean.
- **Production build:** carries no seed.
- **Budget:**
  - shell JS 145.3 KB gz of 150 (the sport list loads with the check-in's quick test, not at start);
  - CSS 14.7 KB of 15 (unchanged: the new styles load with their screens);
  - welcome 15.0 KB of 30 (new entry);
  - first days CSS 1.2 KB of 5 (new entry).
- **Lighthouse:** accessibility 1.0, best practices 1.0, SEO 1.0. **Performance 0.63–0.72, below the 0.85 gate.**
  - The test machine was much slower in this session: Lighthouse's benchmark index was 1,076–1,495, against
    1,750–2,100 for alpha.30's runs.
  - Run side by side on the same machine, alpha.30 and alpha.31 scored the same (0.49 and 0.53 for alpha.30, 0.52
    and 0.57 for alpha.31, with an uncompressed server). The drop is the machine, not this release.
  - Turning the welcome's animation off, or starting onboarding at Step 1, did not change the score.

## Package

- `release/mi-pwa-v1.10.0-alpha.31-staging.zip` (plain), SHA-256 `8179ed8aa053868b`.
- `release/mi-pwa-v1.10.0-alpha.31-staging-baseline.zip` (with the staging seed, made on the computer), SHA-256
  `cff3f8874e15e9e0`.
  - The seed holds the same as alpha.30's: 2 imports, 55 values.
- **Not committed.** Production waits for Nova's go.
