# Release v1.10.0-alpha.5 (staging only)

Date: 2026-12-12. Production stays on v1.8.0. Android app unchanged (1.0.2, GitHub run 4).

## Why

The insight cards designed on 11 Dec: the research doc "Insight cards: evidence and design" and
canvas boards 46–51. Cards give a win, something to work on with 1 to 3 actions, or a note to talk
to a clinician, each from a fixed rule on your own data. Every insight card can be picked into
My focus.

## What changed

- **Rule pack 2026.12-1, 18 cards in 4 domains** (`src/insights/rulepack.ts`, engine in
  `src/insights/engine.ts`). The pack holds the thresholds, words, evidence level and sources; the
  engine holds no numbers of its own. It runs on the phone after every sync or import, offline, with
  no AI-written text.
  - Recovery and wellbeing: Recovery status, Feel vs data, Sleep time, Sleep regularity, Orthostatic test.
  - Fitness and performance: Aerobic fitness, Training week, Match exposure, Jump power, Match day.
  - Body composition: Muscle reserve, Visceral fat, Biological age.
  - Metabolic and heart: Glucose control, Lipids, Inflammation, Blood pressure, Arterial stiffness.
- **Every card has the six parts**: title and state, the value against its band with a trend, why it
  matters with its evidence and source links, what to do (cards to be improved), next check, and a
  data note. A card with too little or old data says what it waits for; old data turns it grey.
- **Today feed**: a new My focus card, "Insights for you". It shows clinician cards first, then at
  most 3 to work on (by evidence, gap and recency), and always your best win. A card that has just
  left "to be improved" stays out of the feed for its cooldown, unless its gap is now larger.
- **New screens**: Today › Insights for you (`#/today/insights`), a card's detail
  (`#/today/insight/<card>`) with the signals it reads and a **Show in My focus** switch, and Weekly
  review › **Cards** (`#/insights/cards`), with every card by domain and the patterns seen in your data.
- **My focus picker**: "Add a card" groups the insight cards by domain, each with its evidence level,
  beside the cards you had. The feed is first by default. A list saved in 1.8 keeps its order and
  gets the feed at the top once; if you remove it, it stays out.
- **Bedtime and wake time are now saved** from each night (decision 2 in the doc), from the sync
  and from a Polar export's hypnogram. They are two new metrics, `sleep_start` and `sleep_end`, in
  minutes from midnight of the night's date. Markers shows them as clock times. They follow the
  night rule: the export wins over the sync.
- **Blood pressure uses the ESC home thresholds**: 135/85 or more on a 7-day home average (140/90
  is the clinic line). Only 3 or more days of readings can make the card; one reading never can. The
  research doc's table had the clinic lines and was corrected on 11 Dec.
- **Patterns seen in your data**: 2 of the doc's 6 pairs, the ones the stored data supports
  (yesterday's load and this morning's HRV; a later bedtime than usual and next-morning HRV). A
  pattern shows only after 30 pairs and |r| ≥ 0.3, worded as a pattern, never as cause.

## Choices made in this build

- The six decisions in the doc take their recommended answers (ESC bands, bedtime and wake time
  saved, the feed of 3 + 1, a band of 60-day mean ± 1 SD, HRV at the Polar export's pace).
- **Not in this build**: caffeine time in the check-in and sets per match (decision 3). Match
  exposure counts match days from Train and workouts named beach volley instead.
- **Aerobic fitness shows no FRIEND percentile yet.** It judges your own 12-month trend. The
  percentile comes back once its reference table is checked against the source.
- **One action added to the library**, for a week where every day is equally hard: "Put an easy day
  between hard ones this week" (Soligard 2016). The doc's library now lists it.
- Starting thresholds are marked in the rule pack: a load jump of 30% over your last 4 weeks, a
  monotony of 2, a regular sleep night within 30 minutes of your usual bedtime and wake time.
- The rule pack ships inside the app in this build, not as a separate file like the data pack.

## Gates

| Gate | Result |
| --- | --- |
| Typecheck | pass |
| Vitest | 315 pass, 10 skipped (30 new: every card's states, the feed and its cooldown, patterns, the My focus migration, bedtime and wake time from both routes) |
| Playwright, Chromium (Pixel 7), 3 workers | 155 pass (2 new: the feed with no data and the picker's groups; home readings over the line make a clinician card that agrees on the feed, Insights for you, the detail, My focus and Weekly review › Cards, with labs shown on Markers. Accessibility now covers the 4 new screens, light and dark) |
| Bundle budget | shell JS 149.8 KB gz of 150; the cards load as their own chunk (49 KB) |
| CSS budget | 14.0 KB gz of 15 |
| Lighthouse CI, 3 runs | assertions passed |

## Upload

1. `release/mi-pwa-v1.10.0-alpha.5-staging.zip` into `/staging/`: folder 1 first, then folder 2.
2. On the phone, tap **Update** under "A new version is ready" on the Settings tab. Settings › App
   version then shows 1.10.0-alpha.5 · staging.

## Phone checklist

- [ ] Today › My focus: "Insights for you" is the first card. With your staging data, which cards
      show and in which state?
- [ ] Tap a row: the card's detail opens. Check the numbers against Markers (blood pressure, labs).
- [ ] Turn on Show in My focus for one card: it appears in My focus.
- [ ] Today › My focus › Edit: "Add a card" lists the insight cards by domain.
- [ ] Weekly review › Cards: every card by domain, the same states as the feed.
- [ ] After tonight's sync: Markers lists Bedtime and Wake time for last night, as clock times.
- [ ] Recovery status needs HRV from a Polar export: import one to see it leave "Waiting for data".
