# Release v1.6.1 (one first serve per match day, on every screen)

Fixes v1.6.0, which is live. Data pack: v08. Personal data: v1.6.0's match settings move into one list at start (below); nothing else changes.

## The fault (reported from the phone, 10 Dec)

Today was set to Match from Today's card; its first serve (10:00) was kept with that day change. Train › Match day kept its own match apart, and it opened on a new draft for Saturday 12 Dec, so setting 18:00 there and saving made a second match for 12 Dec. Today still showed 10:00 for today. Two stores, and no screen said which match it was showing.

## What changed

- **One store for match days.** Match days are one list, one first serve per date (`train.matches`). Today's “Change day type › Match” saves today's match into that list; Train › Match day edits the same entries.
- **One rule for the day type**, used by every screen (Today's pill, greeting, readiness, plan line and plan card; Train › Week grid; Train › Match day; Stack › Timing; the Weekly review): Today's change for the date wins, then a saved match, then the usual week.
- **Train › Match day** opens on today's match when today is a match day (whatever set it), then the next one. Chips list the match days ahead, including usual-week match days not given a first serve yet (“usual week”), and “+ Add a match day”. A match can be removed. When the date is today it says “Today’s plan follows this first serve”.
- **Today's card:** on a match day, the first serve can be changed right there (it is the same entry as in Train). Training or Rest removes today's match; “Use the usual week again” clears both.
- **Plan line:** “Next match …” is the next match day after today; the next window shows a count of items, not the whole list.
- **Upgrade from v1.6.0:** at start, a match set from Today and Train's single match both move into the list (a saved match for the same date wins). On your phone that gives today at 10:00 and 12 Dec at 18:00, so check Train › Match day after the upload and set today's first serve there or on Today.
- **Import right after start:** a stack.csv read before the data pack finished loading was skipped with “try again in a moment”; it now waits for the pack. (Found by the regression run under load.)
- **Cross-screen regression suite** (`e2e/regression.spec.ts`), run from now on with every data-related change: a change on one screen is checked on every screen that shows it, plus the upgrade from v1.6.0's stored data.

## Gates

| Gate | Result |
|---|---|
| Typecheck | pass |
| Vitest | 230 pass (9 real-file checks skipped without the files) |
| Playwright, Chromium, phone size | 112 pass, axe in light and dark included |
| Cross-screen regression (`e2e/regression.spec.ts`) | 8 pass: match set on Today then changed in Train; changed on Today then seen in Train; a second match day added and removed; Rest from Today and back to the usual week; a usual-week match day given a first serve; session time, weight and a per-day-type choice reaching Today and Train; a match next week in the Weekly review; upgrade from v1.6.0's stored data |
| Lighthouse CI (5 runs), splash playing | performance best 88 (81, 84, 86, 88, 88); accessibility 100; best practices 100; SEO 100 |
| Bundle budget (gzip) | shell JS 143.5 KB of 150, CSS 10.5 of 15, import worker 17.9, data pack 100.8, service worker 5.9 |

## Upload

Production directly is fine for this fix (same files and order as before): `mi-pwa-v1.6.1.zip`, folder 1 then folder 2. Staging first if you prefer: `mi-pwa-v1.6.1-staging.zip`.

## Results (to fill in)

- [ ] Train › Match day: today's match first; change its first serve; Today shows it.
- [ ] Today › Change day type: first serve changed there shows in Train › Match day.
- [ ] The v1.0.0 after-upload checks.
