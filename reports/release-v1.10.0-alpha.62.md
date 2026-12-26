# Release v1.10.0-alpha.62 (staging only): the daily layer

Built on 23 December 2026 from alpha.61. Production stays on v1.8.0.

## Why

Nova, 23 December: "Let's go with Phase 4", with "Boards first", "Fill the three slots", "Measured, else Plan" and the
Map's lifestyle three. Boards 151–155 were drawn on the "Day-one UX phases" page; Nova answered their open points and
said "Go". Lifestyle phase 4 of the strategy document: the day planner, Three for Today from the ranking, timed rules
on Plan, grades and gates on Train › Recovery, clock times from your measured bedtime, and a category's best lifestyle
actions on Map.

Nova's answers on the boards, 23 December:

1. The day-fit rules (rest day, Recover morning, match day, guardrail first): **agreed**.
2. Caffeine: **one rule, 9 h before bed**. Carbohydrate 1 to 4 h before a session: **agreed**.
3. **Lunch is the day's largest meal.**
4. Wake time from the watch, else Plan's: **agreed**.
5. Rounded example times: 23:00 and 07:00 (boards only).

## What changed

- **Your bedtime and wake time** (`src/today/anchors.ts`, staging builds):
  - bedtime: the median sleep start of the last 14 nights from your watch, with at least 7 nights, rounded to 5
    minutes;
  - wake time: the median sleep end of the same nights, with the same minimum;
  - otherwise Plan's own times, each on its own (a measured bedtime with Plan's wake time is possible).
  - Plan › Day, Three for Today, Today so far, Stack › Timing and the stack's day plan use the times that apply
    (`anchorsOn` in `src/screens/DayPlan.tsx`), so a dose window moves with your bedtime too. Stack › Timing shows the
    measured times under Plan's bedtime setting.
- **Caffeine: one rule in every build** (`src/today/caffeine.ts`): 9 h before bed for every dose. Until now 200 mg or
  more asked for 13 h. This changes the caffeine guardrail, the flag on Plan › Day and Stack › Timing, and the "last
  caffeine" line, in production-mode builds as well. Plan › Day still leaves caffeine out within 8 h of bed, as the data
  pack says.
- **Three for Today from the Playbook** (board 151; `src/today/actions.ts`, `src/lifestyle/daily.ts`):
  - **Train or Move:** the plan's session (or the bank's easy or rest choice) stays first. On a training day with nothing
    held back, a line under it names the best-ranked Playbook workout it serves, with grade and rank, and opens that
    action. Swap brings the bank's easy option, then the other movement actions that fit today.
  - **Food or Fuel:** the best-ranked food or meal-timing action that fits today, then the bank's. On a match day the
    pre-match meal comes first. When "Carbohydrate and protein around hard training" is there, the bank's own
    carbohydrate portion is not repeated.
  - **Sleep or Stack:** the best-ranked sleep or light action, timed from your bedtime ("Lights dim from 20:00, out by
    23:00", "Last caffeine by 14:00"), then the bank's: your stack, the quick test, and the bedtime line when no Playbook
    action already gives it. (That line also carried your stack's last caffeine time; the time stays on Plan › Day,
    and a dose too close to bed still raises the caffeine guardrail.)
  - **Guardrails still win:** the sleep guardrail puts its own action first; a Recover morning (or the unwell, two-hard-
    days or no-rest guardrail) keeps the easy session first, with no workout behind it.
  - Under 18, or with no Playbook yet (no safety check), the bank alone, as before.
- **The day fit** (boards 151 and 155; `fitsDay` in `src/lifestyle/playbook.ts`):
  - rest day: the workouts wait (resistance training, intervals, zone 2, aerobic plus resistance, jump and power,
    playing a sport, fasted easy aerobic sessions);
  - Recover morning: no workout and nothing around a hard session;
  - match day: no extra workout; fuel around the match fits;
  - an action that asks for a clinician first never fills a slot.
  - Today's Priorities uses the same rules and says which day it is ("Recover morning", "Rest day", …). While this
    morning's guardrail shows, it says so in one line and lists nothing.
- **Plan › Day, Your Day, Timed** (board 152; `src/screens/DayTimed.tsx`): your bedtime and where it comes from, then:
  wake; daylight early, before 10:00; lunch, the day's largest meal, then a short walk; last caffeine 9 h before bed;
  on a training day carbohydrate 1 to 4 h before the session, the session, and a meal with carbohydrate and 20 to 40 g
  protein after it; on a match day the first serve; lights dim 3 h before bed; finish eating 2 h before bed; lights out
  with your age's sleep target. Each row shows the workbook's grade and opens its Playbook action. An action left out
  for you drops its row; one that asks for a clinician first is marked.
- **Train › Recovery** (board 153; `src/screens/RecoveryGrade.tsx`): sauna, cold water and contrast (both) show the
  workbook's grade, source count and verdict, the trials' dose, and the first safety line, or the gate for your age and
  safety check ("Ask a clinician first. No study in people over 65 was found, and cold shock strains the heart."). A
  gate set off by one of your safety answers says only that the safety check led to it. **Altitude** joins the list of
  protocols.
- **Map › a category** (board 154; `src/screens/CategoryLifestyle.tsx`): a Lifestyle part in "What the Evidence Says":
  the workbook's three lifestyle actions for that category, with the category's own grade and effect size ("A here,
  large effect"), your rank and whether it is adapted; each opens its action. "No tested lifestyle benefit" where the
  workbook finds none.
- **The action page** opens any ranked action now (the Playbook lists the first 15; Train and Map can link to an action
  ranked 34th). Its tag counts every ranked action.
- **One engine run** per data version and day for Today, Plan, Train and Map (`loadPlaybook` in
  `src/lifestyle/use.ts`), in its own chunk: the shell grows by the slot logic only.

## Differences from the boards

- **151:**
  - The training action's "Why?" stays the morning's signals (HRV, pulse, how you feel), as since alpha.38; the board
    showed the Playbook number there. The Playbook action is the line under it.
  - Food and other actions with no clock form show the action's name and the first part of its target ("Enough fibre ·
    At least 25 g/day (EFSA/WHO)"), not the board's reworded "Enough fibre: at least 25 g today".
  - The third slot shows one Playbook action; the board joined dim evenings and enough sleep in one.
  - On a test day, the quick test now comes after the Playbook's sleep action (it led on a primed morning before).
- **152:** the session row reads your sport or "Session", not "Strength": Plan has no session type. Your stack's doses
  stay in the day plan card below, at the same bedtime, rather than in this timeline.
- **153:** Altitude is offered in staging builds only, with the rest of the lifestyle layer.
- **154:** the lifestyle three come after the card's summary line, then foods and supplements. "Aerobic plus resistance
  training" shows no rank: the engine does not rank it for this person, and its page says "not ranked for you now".
- **155:** the guardrail state is a line in the card, not a separate panel.

## For your decision

- **Measured bedtime moves the stack's dose windows too** (staging), so every screen agrees; I took this from "every
  time moves with it". Say if only the timed rules should move.
- **Caffeine 9 h in every build**, so production-mode builds change with the next production release. Say if production
  should keep 13 h at 200 mg until then.
- **Rounding to 5 minutes** for measured times.
- **Workout set:** playing a sport and fasted easy aerobic sessions count as workouts; carbohydrate and protein around
  hard training, and training at the right time of day, need a session that day.
- **Still open from alpha.61:** the pack size, the 19 citations with "alcohol" in their titles, workbook v04.

## Tests and gates

- **Typecheck:** clean.
- **Unit:** 878 passed, 10 skipped (alpha.61: 859). New: `tests/unit/daily.test.ts` (measured times, caffeine, the day
  fit, Three for Today with and without the Playbook, guardrails first, match day, under 18, the timed rules for the
  board's day, a rest day, a bedtime after midnight and a match day, a category's three, recovery grades and gates, and
  that a safety answer is never named). Caffeine tests now expect 9 h.
- **Full run (Chromium, four sizes):** 395 of 397 passed, 2 skipped, none failed.
- **Staging end-to-end:** 14 of 14 (alpha.61: 12). New: `e2e/daily.staging.spec.ts` (Three for Today and Plan › Day
  with ten nights at 23:00 and 07:00; Recovery with Altitude; Neuromuscular Function's lifestyle three; Today's
  Priorities on a rest day; axe on each). The demo kit's CSVs and zips match alpha.61 byte for byte; its backup differs
  only in two timestamps.
- **Board check:** the five screens were captured on the staging build and checked against boards 151–155; the
  differences are listed above.
- **Budget:** all lines pass; app shell 136.9 of 150 KB (staging 137.1), CSS 14.9 of 15 KB, lifestyle pack 62.6 of
  80 KB, data pack 408.5 of 450 KB.
- **Lighthouse:** accessibility 1.0. Performance 0.54–0.61, total blocking time 0.78–0.91 s, below the 0.85 assertion
  as since alpha.39.

## Not built, not tested

- **Not built:**
  - the engine's meal-time and caffeine inputs ("hours from last meal to bed", "caffeine per day", "hours from last
    caffeine to bed"): the app has no meal or caffeine log, only Plan's settings and supplement doses, so they stay
    "No data";
  - the Library's lifestyle evidence page; sharing a rating; the goals step in onboarding; the "this week" counts on
    Today's Priorities; welcome screens 2–5 in 3D (boards 146–150); the check-in's scoring (needs v04).
- **Not tested:**
  - measured bedtime from your own watch's nights: tested with synthetic rows only;
  - a real v09 → v10 swap on your phone;
  - on a real phone and iPad: the daily layer, the Playbook, the 3D welcome; WebKit has not run here since alpha.28;
  - text at 200% on the new screens.
- **Lighthouse** below its assertion; see above.
- **Audit findings still open:** 7 to 12.

## Package

- **Plain:** `release/mi-pwa-v1.10.0-alpha.62-staging.zip`, SHA-256 `d19abded8efb6879`.
- **Baseline:** `release/mi-pwa-v1.10.0-alpha.62-staging-baseline.zip`, with the staging seed, made on the computer.
  SHA-256 `5197ef4093bc637f`.
- **To reverse:** upload alpha.61's zip. Nothing in the personal database changes shape in this build.
- **Not committed.** Production waits for Nova's go.
