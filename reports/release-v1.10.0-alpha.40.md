# Release v1.10.0-alpha.40 (staging only): Values to Watch, and the build E gaps

Date: 2026-12-19. Production stays on v1.8.0. Android app: 1.0.3 (unchanged). Builds on alpha.39.

## What changed

### Values to Watch: a warning that stays until the value is back in range

Before this build, a lab out of range showed only on Markers (and Month), the staff card only on Today inside Three for
Today, and DEXA, blood pressure and the sourced ranges only labelled their own pages. Nothing stayed until a value was
back in range, and nothing asked for a re-test.

- **One list, everywhere:**
  - a card at the top of Today (My Focus and the Briefing tab);
  - a row of the bell and Inbox, listed first: "Talk to your doctor today", or "N values to talk to your staff about";
  - its own screen, Today › Values to Watch, with every item, "See the readings ›" and "How Ranges Are Chosen".
- **It cannot be dismissed.** An item clears only when a newer reading is back in range. "Back in Range" then shows
  for 7 days.
- **Three levels:** "Talk to your doctor today" (read out as an alert), "Talk to your staff or doctor", and "Keep an
  eye on it".
- **What it watches, and against which range:**

| Value | Range used | Level |
|---|---|---|
| Any lab | The lab's own printed range first | Staff |
| 25(OH)D, Omega-3 Index, eGFR, hs-CRP with no printed range | Science pack: 50–125 nmol/L (Ross 2011), ≥8% (Harris 2004), ≥60 (KDIGO 2024), <1 mg/L (Pearson 2003) | Staff |
| Ferritin | Under 35 µg/L, the athlete iron line (AIS 2022), even inside the lab's range | Staff |
| DEXA Z-score | −2.0 or lower, any age (ISCD 2019) | Staff |
| DEXA T-score | Under −1.0, only from age 50 (WHO) | Staff |
| Trabecular bone score | 1.20 or lower (Silva 2014) | Staff |
| ALMI | Under 7.0 (male) or 5.5 (female) kg/m² (EWGSOP2), only with sex and height set | Staff |
| Blood pressure, one reading | 180 systolic or 110 diastolic or more, in the last 3 days | Doctor today |
| Blood pressure, 7-day average | 140/90 or more (ESH 2023) | Staff |
| Resting pulse, 7-day | Under 40 (under 50 below 18) or over 100 | Staff |
| Weight and energy | Weight down 2% or more against 2–4 weeks earlier, with energy a point or more lower over 2 weeks | Staff |
| Stress or sleep, 2 weeks | Stress 4 or 5 on 8 of 14 days; or sleep under 7 h (8 h under 18) on 8 of 10 or more nights | Staff, with the crisis line |
| Height, under 18 | Not measured for 91 days | Keep an eye on it |
| Growth, under 18 | 7 cm a year or more, over 8 weeks or more | Staff |

- **The "doctor today" wording** for blood pressure: "Please talk to your doctor today. If you also have chest pain,
  breathlessness, a severe headache, or changes in sight or speech, call emergency services."
- **The crisis line**, by the phone's region: 988 (call or text) in Canada and the US, Samaritans 116 123 in the UK
  and Ireland, Lifeline 13 11 14 in Australia, 1737 (call or text) in New Zealand, elsewhere the local emergency
  number. Checked December 2026.
- **Re-test reminders:** a lab out of range older than 12 weeks, or a scan older than a year, says a new one shows
  whether it is back in range.
- **Wording:** wellness words only, never a diagnosis. "A professional may help: share it with your staff or doctor",
  with Share With My Staff (the medical view of Share a summary). Never a supplement from a value. It replaces build
  C's staff card.

### The gaps closed

- **Caffeine, one rule everywhere.** Plan › Day said 8 h before bedtime; Today's guardrail said 9 h, or 13 h at 200 mg
  or more. Both now say both: the data pack's 8 h, and the sleep studies' about 9 h (13 h at 200 mg or more). A dose
  inside the studies' window is flagged in amber on Plan › Day.
- **Three for Today:**
  - "Last time" (board 103), from the action log:
    - after a recovery block: the day you were back to Steady;
    - for lights out: how often the next morning was Steady or Primed;
    - before a Primed day: the nights before it.
  - the guardrail's Rest Day and Easy Session buttons (board 112), where the day has them;
  - "Held back today" for the other guardrails.
- **The briefing's buttons** (board 104): "I Feel Better Than This" opens the check-in; "Add a Note" opens it at the
  note.
- **Match or competition** (board 106): a tick on a workout's rating; the week says how much of its load came from
  matches.
- **Plan** (board 108): "Ask My Staff ›" on New to Your Stack, and where food values come from.
- **Week** (board 110): this week, last week and the 4-week average, and the Cardio Load line.
- **Red flags:** joint pain of 4 or more on the check-in opens the talk-to-someone screen. Weight and energy dropping
  together, and long runs of high stress or short sleep, are in Values to Watch.
- **Travel** (check-in › Travel): over 3 time zones, a guardrail for about a day per zone east and half a day west,
  with the days left to adjust. It also shows in the week, the review and a shared summary.
- **Under 18:**
  - the week counts training and sleep actions only;
  - no weight, fat, calories or protein per kg on Body, Profile or in a shared summary (the body tick is off);
  - "No food streaks" in the youth card;
  - height each quarter and fast growth, in Values to Watch.
  The same body data is also hidden for anyone while weight and energy drop together.

### Start-up

- **When the warning list loads:** after the first paint, and only once a reading is stored (or the member is under
  18).
- **What loads with it:** the science pack, only once a lab or scan is stored.
- **Shell size:** the Body and This Week's Momentum cards are now their own chunks, which keeps the start-up bundle
  in its budget.

## Decisions taken in the build

- **Not dismissable:** a value outside its range stays on Today, the bell and Inbox until a newer reading is inside
  it. A reading cannot be "acknowledged" away.
- **Low mood:** the check-in has no mood item, so "low mood or poor sleep for 2 weeks" reads high stress or short
  sleep.
- **Growth curve:** no percentile tracking (that needs growth charts the app does not hold). The app shows fast growth
  for staff and asks for height each quarter; the curve itself is left to staff.
- **The pulse floor:** under 40 for adults is a design default for athletes. AHA's 60–100 is a daytime range.
- **Markers' own list** still shows the readings, weight included, for under-18s: it is the member's own data.
  Body, Profile and the shared summary hide it.
- **No health-record file (IPS JSON)**, as in build D: a correct IPS needs the published profile in hand.
- **Legal review.** The FDA's general-wellness guidance expects a wellness product not to apply clinical thresholds.
  The blood-pressure "talk to your doctor today" line, the DEXA and lab ranges, and the crisis line should go to
  legal review before production.

## Tests and gates

- **Typecheck:** clean.
- **Unit:** 670 passed, 10 skipped (62 files passed, 3 skipped). New `watch.test.ts` (13):
  - lab out of range: since when, re-test, back in range;
  - sourced range, ferritin, DEXA by age and sex;
  - blood pressure, "now" and staff, and the bell row;
  - pulse, adult and youth;
  - weight and energy; stress with the crisis line; body hidden;
  - youth height and growth;
  - no diagnosis words;
  - joints and the briefing pause;
  - travel days and the guardrail;
  - the caffeine rule;
  - youth week marks;
  - the last-time lines.
- **End-to-end, Chromium:** 255 of 255. New `watch.spec.ts` (7):
  - a lab out of range on Today, Briefing, the bell, Inbox and its screen, still there after a reload, then cleared
    by a newer reading in range, with Back in Range;
  - a sourced range, the iron line and a re-test;
  - a very high blood pressure reading first in Inbox;
  - joint pain 4 opens Talk;
  - travel 5 zones east with the Easy Session choice, and the briefing's note button;
  - under 18: Body, the share tick, height, the week rule;
  - an adult keeps the body tick;
  - axe clean in light and dark.
  The match tag is added to the effort test, where it found and fixed a bug: the tag was saved but not read back.
  The youth test now finds the low pulse in Values to Watch, and the onboarding focus check leaves out the new card.
- **Staging end-to-end:** 8 of 8.
- **Budget:** app shell 148.7 KB of 150 (was 148.1; the first full build was over at 150.1, before the moves above).
  CSS 14.4 of 15. The production build carries no seed.
- **Lighthouse:** accessibility, best practices and SEO 1.0. **Performance missed the 0.85 assertion in this session:**
  - best 0.84 (largest contentful paint 3.7–3.8 s), over six runs of three, most after quiet periods.
  - Side by side on the same machine today, the alpha.39 build scored 0.79 / 0.78 / 0.74 and this build
    0.79 / 0.83 / 0.82, so the build is not slower; the machine is.
  - alpha.39 passed at 0.84 / 0.86 / 0.86 earlier today.
  - Rerun before production.

## For staff sign-off

- **Design defaults:**
  - the adult pulse floor of 40;
  - the 2% weight line and the 1-point energy line;
  - 8 of 14 days for stress, 8 of 10 nights for sleep;
  - 91 days for height;
  - 7 cm a year for growth;
  - 7 days of Back in Range;
  - 12 weeks and 1 year for re-tests.
- **Legal review** of the wording above.

## Package

- `release/mi-pwa-v1.10.0-alpha.40-staging.zip` (plain), SHA-256 `b9c333d5895d8de9`.
- `release/mi-pwa-v1.10.0-alpha.40-staging-baseline.zip` (with the staging seed, made on the computer), SHA-256
  `932d3b235405212c`.
- **Not committed.** Production waits for Nova's go.
