# Release v1.10.0-alpha.64 (staging only): Opening Today, Option A

Built on 24 December 2026 from alpha.63. Production stays on v1.8.0.

## Why

Nova, 23 December: "making sure that the moment the user opens the app, and lands on "Today" screen, the essential
data is present to motivate and get him going with a new day. He also should be able to customize it to his
particular profile and personalized needs, even the first few top cards." Boards 157–161 (Phase 10 on the boards page)
showed two options. Nova's answers:

1. Show the numbers (last night's numbers before the check-in).
2. Only then week (the week line; no "yesterday 2 of 3").
3. Yes (the first name in the greeting).
4. "Let's do two builds one after the other, first with option A, second with option B. For both the "Your Cards"
   card should be moved at the bottom of the screen."

This build is Option A (boards 157–159). Option B (layouts by profile, boards 160–161) is alpha.65.

## What was measured before (alpha.62, phone 412 × 839)

- The first screen held the briefing only. Three for Today began about 1,400 px down, after 0.8–2 s; your own cards
  about 3,250 px down, after 8 fixed items.

## What changed

- **The morning card** (`BriefingCard`, `src/today/morning.ts`, `src/screens/MorningNext.tsx`). Before the check-in:
  - the greeting by the hour, with the first name from You › Profile when one is typed: "Good morning, Sam · 07:05".
    On a match day "· Game prep" follows, as the eyebrow said before;
  - the day and its session: "Training day: 60 min at 17:30", "Match day: first serve 10:00", "Rest day". Without a
    usual week in Train it still says "No Status Yet";
  - "Your status and today's three come with the check-in: about 45 seconds." and the check-in button right under it;
  - last night's numbers from the watch (or your recent numbers), three tiles;
  - "N of K days on plan this week": the days before today, from Monday, counted from Three for Today's log. Nothing on
    a Monday. No streak, no "yesterday";
  - the next timed step: "Next: Breakfast · 07:30". Staging builds take it from the Playbook's timed rules (Plan ›
    Day), others from the day plan. On a match day it is left out, because the plan line under it already names the
    next window;
  - the plan line, as before.
  After the check-in the card is the briefing as before, with "Next on your day" as a link.
- **Your Top Three.** The first three of your cards stand under "Your Top Three" (fewer: "Your Top Cards"), with Edit;
  the rest follow under "More for Today". Any card can be one of the three.
  - Three for Today is now a card, first by default. On a day this morning's guardrail shows, it moves first whatever
    the order (board 159). It cannot be switched off: the guardrail shows in it.
  - Today in Motion is now a card, fourth by default. Until the day's first workout it is one line ("No workout yet
    today · asleep 7 h 18 last night. Open for yesterday."); opened, it stays open for the day.
  - Stored lists move once (`withDayCards`, setting `today.focus.daycards`): Three for Today first, Today in Motion
    fourth. Coach-only lists are left as they are. The setup's card picks get both too.
  - Today draws its cards as one keyed list, so a card that crosses from the top three to the rest, as the stored
    order or the guardrail arrives, is moved, not drawn again.
- **Edit Today** (was My Focus's Edit; `src/screens/FocusEdit.tsx`):
  - "Always First, When They Apply": feeling unwell, values to watch, this morning's guardrail, locked;
  - "Your Morning Card": switches for the day and session, last night's numbers, this week, next on your day, and the
    first name. All on to start;
  - your cards numbered 1–3, a "Then, More for Today" line, the rest; Three for Today's tick locked.
- **One line for one-time cards:** "N things for you" (what moved in the app, this week's health check, what Today is
  set up for, tailoring My Focus) opens to the same cards as before.
- **No empty boxes on a second open** (`lazyPart` in `src/app/lazy.tsx`): each card's look today is kept on the phone
  (localStorage `mi-<mode>-snap-<card>`, without ids or test hooks) and drawn, inert and hidden from screen readers,
  while the card loads; the live card replaces it, and after 4 s it goes in any case. Never yesterday's. The morning
  card's week and next-step lines are kept the same way.
- **Your Cards** is the last card on Today, with the new line "Your Top Three are the first three of your cards. Edit
  sets the order, what the morning card shows, and which cards Today shows."

## Checked against the boards

- **Board 157 (before the check-in):** built as drawn, except:
  - the next line names one step, not two ("Next: daylight before 10:00 · last caffeine by 14:00" on the board);
  - the day line has no sport name ("strength" on the board): the sport list would have put the Polar import in the
    app shell, over the CSS and shell budgets;
  - "More for Today" are the full cards, not one-line rows; "a card with nothing new today takes one line" is built
    for Today in Motion only.
- **Board 158 (after the check-in):** the briefing as before, with "Next on your day" as a link; built.
- **Board 159 (Edit Today):** built, except:
  - the first name is on to start (the board drew it off; Nova answered yes);
  - "Yesterday and this week" is "This week" (Nova: the week only);
  - "Start From a Layout" is Option B, for alpha.65;
  - Calm mode is not a switch in Edit Today: it stays in You › Settings, and Edit Today keeps its note and "Turn Calm
    mode off" while it is on.

## Tests and gates

- **Typecheck:** clean.
- **Unit:** 890 passed, 10 skipped (alpha.63: 884). New: `tests/unit/morning-card.test.ts` (greeting, day line, week line, prefs); `focus.test.ts`
  (the one-time move of stored lists, coach lists untouched, the guardrail lift, top and rest). Updated:
  `setup.rules.test.ts`, `resetup.test.ts`.
- **Full run (Chromium, four sizes):** 399 passed, 2 skipped, none failed (alpha.63: 395). New: `e2e/today-open.spec.ts` (the greeting with a first name,
  the day, the button above the numbers, no streak words; Top Three, More for Today and Your Cards last; Edit Today's
  locks, separator and a switch kept after a reload; the one-line strip; the pictures kept, today's only, without
  test hooks, gone after loading). Updated for the new layout: `focus`, `motion` (open the one line first), `nav`,
  `nav2`, `phase6` (open "things for you" first), `onboarding` (the card lists with Three for Today and Today in
  Motion; "8 cards"), `today` (the new lead).
- **A slip found and put right:** the new morning card tests were first saved as `tests/unit/morning.test.ts`, the
  name of the morning check-in import's 11 tests, and replaced them in the working copy. The drop in the count gave
  it away; the file was restored from your computer's copy, and the new tests are `morning-card.test.ts`. The counts
  above are after the fix.
- **Staging end-to-end:** 16 of 16 (alpha.63: 15). New in `daily.staging.spec.ts`: the morning card's next step from the
  Playbook before the check-in.
- **Budget:** all lines pass; app shell 140.5 of 150 KB (alpha.63: 137.3), staging 140.7, CSS 14.9 of 15 KB (the
  morning card's own styles are in a lazily loaded file), lifestyle pack 62.6 of 80 KB, data pack 408.5 of 450 KB.
- **Lighthouse:** accessibility 1.0. Performance 0.55–0.60 (alpha.63: 0.59–0.66), total blocking time 0.96–1.37 s,
  below the 0.85 assertion as since alpha.39.

## Not built, not tested

- **Not built:**
  - the second next step on the morning card, and the sport name in the day line (above);
  - one-line rows for More for Today, and one line for any card but Today in Motion;
  - Option B (alpha.65);
  - everything listed as not built in alpha.62 and alpha.63.
- **Read this way:**
  - Three for Today cannot be switched off;
  - the plan line still shows under the day line, so a training day names its session twice before the check-in;
  - the pictures of the cards are stored in this app's localStorage on the phone, as the briefing already was; they
    hold what the cards showed, health numbers included, and never leave the phone. Clearing the site's data removes
    them.
- **Not tested:**
  - the guardrail moving Three for Today first, end to end (unit-tested only);
  - how long the pictures show on a slow phone; a real phone and iPad, and WebKit;
  - the morning card in Calm mode with the numbers switched on;
  - text at 200%.
- **Audit findings still open:** 7 to 12.

## Package

- **Plain:** `release/mi-pwa-v1.10.0-alpha.64-staging.zip`, SHA-256 `2887af975e5ba69a`.
- **Baseline:** `release/mi-pwa-v1.10.0-alpha.64-staging-baseline.zip`, with the staging seed, made on the computer.
  SHA-256 `724d9a60c8ac8a4f`.
- **To reverse:** upload alpha.63's zip. The settings this build adds (`today.morning`, `today.focus.daycards`) are
  left unused by alpha.63; the card list keeps Three for Today and Today in Motion, which alpha.63 shows as cards it
  does not know and skips.
- **Not committed.** Production waits for Nova's go.
