# Release v1.10.0-alpha.45 (staging only): Phase 4's leftovers, openings by profile, next best reading, coach mode

Date: 2026-12-20. Production stays on v1.8.0. Android app: 1.0.3 (unchanged). Builds on alpha.44.

## Why

The design page's Phase 4 ("A tailored app") had six things left after Phase 5's navigation: the next best reading,
tailored Markers and Library, coach Explore mode, See it as, the coach evidence view, and You › Where each tab opens.
Boards 86 to 92. Board 86's movable tabs stay superseded by Phase 5's fixed bar; its table of where each screen opens
is built here.

## What changed

| Board | Before | Now |
|---|---|---|
| 86 Where each screen opens | Every place opened on its first tab | Map, Map › Categories, Library, Plan › Training and Plan › Stack open on the view the main goal needs first (table below). You › Your App › Where each screen opens lists them with links. An address that names a tab always opens it |
| 87 Next best reading | Map › your capacity listed its categories | Your Next Best Reading: the marker to add next, three reasons, Light This Node or Add It When You Have It, then the next two and how it picks. Before any reading the first-node card leads and the list follows |
| 88 Your categories | Yours in the capacity's order | Athlete: those that measure it first; longevity: lab panels first; everyday: home tests first; coach: All 32 |
| 89 Library graded for you | The same Library for everyone | Ingredients: Graded for your capacity. Evidence map: Evidence Behind your capacity and The Evidence. Biology: Cell Systems Behind your capacity |
| 90 Coach Explore | One shortcuts card | Coach only: Today shows the Coach Mode card and Playbooks by Profile. Explore (`#/today/explore`): the 8 capacities, playbooks by profile, The Evidence, the playbooks, Client Tools (coming later) |
| 91 See It As | None | Six sample profiles from the design. A preview shows what they see first, their blueprint, their next best readings and where each screen opens for them. It writes nothing |
| 92 Evidence by category | Only inside the evidence map | `#/library/categories`: the 26 graded categories, best grade first, family, count and grade-A count, and the six not graded |

Where each screen opens, by main goal:

| Place | Sport | Biomarkers and ageing | Energy and fitness | Coach only |
|---|---|---|---|---|
| Map | Your capacity | Your capacity | Your capacity | All 8 capacities |
| Map › Categories | Yours, those that measure it first | Yours, lab panels first | Yours, home tests first | All 32 |
| Library | Ingredients | Evidence map | Ingredients | Evidence map |
| Plan › Training | Power (power and strength sports), Workouts (endurance), else Week | Recovery | Week | Week |
| Plan › Stack | Timing | Audit | Builder | Audit |

- **As built, beside the boards:**
  - The next best reading only suggests markers the app can record, and it skips a marker with a measured reading
    (an estimate does not count). Research-only markers are never suggested.
  - "Needs a watch" is a −2 only when onboarding's Step 3 did not include a watch.
  - Training's default for an athlete: strength sports open on Power with power sports. The design named "Power,
    Workouts or Week" without the mapping; say if strength should open on Week.
  - See It As previews are read-only screens, not a switch of the whole app: nothing is written, and the coach's own
    setup and data stay as they are.
  - New addresses for the first tabs: `#/library/ingredients`, `#/train/week`, `#/stack/builder`. Links inside the app
    that meant a particular tab now name it.
- **Not in this build:** questions in your own words (the Android app first); the glanceables of board 102.

## Tests and gates

- **Typecheck:** clean.
- **Unit:** 718 passed, 10 skipped. New `phase4.test.ts` (13):
  - where each screen opens: no profile, a kept setup, each main goal, an athlete's sport kinds, a coach who also
    trains, coach-only;
  - the next best reading: never tier X, only recordable markers, no duplicates, a measured marker leaves the list and
    an estimate does not, the scoring and its order, the device penalty with and without a watch, the add links;
  - the Library: graded for a capacity and its order, and the counts against workbook v09 (26 graded categories,
    verdicts 4 / 4 / 17 / 48 / 2, 436 sources screened, 242 qualify);
  - See It As: the six samples, none a coach, set up through onboarding's own rules.
- **End-to-end, Chromium:** 284 of 284. New `phase4.spec.ts` (5):
  - a longevity profile: Library, Training, Stack, the evidence by category, You › Where each screen opens;
  - an athlete with a reading: the next best reading, its reasons and link, the next two, Training on Power, Stack on
    Timing, the Library graded for Athletic Drive;
  - before any reading: the first-node card leads;
  - coach only: All 8, All 32, the Coach Mode card, Explore, See It As and a preview, then the same setup as before;
  - without a profile: every first tab, and You says why.
  - Axe is clean on every new screen.
- **Older tests updated** (1 file): onboarding's coach run now ends on the Coach Mode card and Playbooks by Profile;
  the Android-app run opens `#/train/week`, since an athlete's Training opens on Power.
- **Data consistency across screens:**
  - the next best reading reads the same latest values as the categories below it and the category pages;
  - the Library's cards, Explore's evidence and By category count the same data pack the evidence map shows;
  - a See It As preview changes no setup and no data (checked in the end-to-end test).
- **Staging end-to-end:** 8 of 8.
- **Budget:**
  - app shell 149.1 KB of 150 (the sport list stays out of the start-up bundle; an athlete's Training loads it on
    first use);
  - CSS 14.5 of 15.
  - The production build carries no seed.
- **Lighthouse:** accessibility, best practices and SEO 1.0. Performance 0.76–0.79 on the production build, against
  the 0.85 assertion. Side by side on this machine, alpha.44 scored 0.75–0.81. Rerun before production.

## Package

- **Plain:** `release/mi-pwa-v1.10.0-alpha.45-staging.zip`, SHA-256 `622b828e92178108`.
- **Baseline:** `release/mi-pwa-v1.10.0-alpha.45-staging-baseline.zip`, with the staging seed, made on the computer.
  SHA-256 `d5f44ef5d157e2bd`.
- **Not committed.** Production waits for Nova's go.
