# Release v1.10.0-alpha.39 (staging only): Phase 6, build D (payoff, week, month, share)

Date: 2026-12-19. Production stays on v1.8.0. Android app: 1.0.3 (unchanged). Builds on alpha.38.

## What changed

The last of the four Phase 6 builds (design boards 109, 110, 111 and 114).

- **The action log.** Each morning's three actions as shown, what was done or "not today", and the guardrail, kept on
  the phone for 180 days (and in a backup). A day counts as on plan when one of its actions was done. Everything below
  reads it, so it starts filling from this build.
- **The payoff card** (above the briefing):
  - shows one to three mornings after a Recover morning on which you did an action, once this morning is not Recover;
  - what you did (with the days), what moved (only changes that cross your usual range: 7-day HRV, resting pulse, the
    check-in), the sleep of the nights after, 7-day HRV over 10 mornings;
  - how often before: recovery blocks followed within 3 days by a morning that was not Recover;
  - "Came before, not proof"; when nothing moved it says so. You › Proof cards turns it off.
- **Today › Week:**
  - days on plan out of 7, with Primed and recovery days marked; goal 5 (a design default);
  - the latest missed day of the week can still count with a 10-minute walk (one a week);
  - weeks in a row at 5 or more; the Primed days and the nights before them;
  - this week's load against the weeks before; the weekly health check; guardrails this week;
  - one pattern: what every one of your best mornings of the last 4 weeks had and under 60% of the others did, marked
    "lined up, not proven";
  - one target for next week, a step up from this week's days. No alert when a week falls short.
- **Today › Month** (a new tab):
  - four weeks to this Sunday: the action that grew most beside a signal that moved by more than your spread, "After,
    not proof"; actions week by week;
  - the latest lab panel, each value against the lab's own printed range; outside it, "a professional may help" with
    a share button. Never a supplement from a value.
- **Share a summary** (You › Share a summary):
  - coach (availability, load, status by day, flags, suggested actions) or medical staff (adds symptoms noted, trends
    and, ticked by default, the weekly health check);
  - 7, 14 or 28 days; ticks for food and stack, body measures, stress, the weekly health check and your notes;
  - the PDF is written on the phone and goes out by the share sheet (or is saved where there is none). It says it is a
    member-generated wellness summary, not a medical record, shared for support and not for selection;
  - Month, the staff card and the talk-to-someone screen open the medical view.
- **Your use of the briefing** (Data & backup): check-ins on day 7 and day 30, actions done, "not today", guardrails
  passed over and summaries shared, counted on the phone and shown only there (the design's "Measure").

## Decisions taken in the build

- **Notes are a tick of their own** (off by default): the design's preview showed a check-in note; a note is personal,
  so it goes in a summary only when ticked.
- **No health-record file (IPS JSON)** in this build: the design shows it as an extra link for medical staff, and a
  correct IPS needs the published profile in hand, not a format from memory.
- **One repaired day a week**, the latest missed one, and only within its week.

## Tests and gates

- Typecheck clean.
- Unit: 657 passed, 10 skipped. New `phase6d.test.ts` (19):
  - the log: a repair kept on a rewrite, 180 days kept, day marks, one repair a week, weeks in a row, families;
  - the payoff: what you did, what moved, the sleep line, how often before; "no clear change"; none without a Recover
    morning with an action done, past 3 days, or when today is Recover;
  - Week: Primed days, load against earlier weeks, the weekly check line, the pattern rule, the target a step up;
  - Month: the headline, this week counted to today, labs against the printed range;
  - the summary: coach without symptoms or notes, medical with them, day spans;
  - the PDF: WinAnsi text, wrapping, a three-page file that passes `qpdf --check` and reads back with `pdftotext`;
  - usage: day 7 and day 30, done, not today, passed over.
- End-to-end, Chromium: 248 of 248. New `phase6d.spec.ts` (1), with the clock set over three mornings:
  - a Recover Tuesday with two actions done, a Wednesday with none, a Steady Thursday;
  - the payoff card on Wednesday and Thursday, with what was done, the sleep line and "Your first recovery block";
  - Week: Tuesday a recovery day that counts, Wednesday made up with the walk (1 → 2 of 7), a target kept;
  - Month: the four weeks and both labs against their ranges;
  - Share: medical then coach (symptoms and the weekly check leave), 7 days, the PDF downloaded and checked;
  - the usage counts; Proof cards off hides the payoff card;
  - axe clean in light and dark on Week, Month and Share.
  The tab list and You's links in two older tests now include Month and Share a summary.
- Staging end-to-end: 8 of 8.
- Budget: app shell 148.1 KB of 150 (was 147.6); CSS 14.4 of 15; the new styles 1.2 KB, loaded with Week, Month,
  Share or the payoff card. The production build carries no seed.
- Lighthouse: performance 0.84 / 0.86 / 0.86 (largest contentful paint 3.7–3.8 s) on a quiet machine, after a run at
  0.84 / 0.80 / 0.76 while the machine was still busy failed the 0.85 assertion; accessibility, best practices and SEO
  1.0; no assertion failures on the run recorded.

## For staff sign-off

- Design defaults: the goal of 5 days on plan, one repaired day a week, the 60% line for a pattern, the 3-day window
  for "how often before", and what a coach summary holds.
- Measure after 4 weeks on staging: check-ins on day 7 and 30, actions done, "not today" and passed-over rates (Data &
  backup shows them on the phone).

## Package

- `release/mi-pwa-v1.10.0-alpha.39-staging.zip` (plain), SHA-256 `b0ac5b83dd0ecd08`.
- `release/mi-pwa-v1.10.0-alpha.39-staging-baseline.zip` (with the staging seed, made on the computer), SHA-256
  `d9b6fa9461f796f2`.
- **Not committed.** Production waits for Nova's go.
