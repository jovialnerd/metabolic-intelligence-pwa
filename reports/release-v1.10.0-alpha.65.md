# Release v1.10.0-alpha.65 (staging only): Opening Today, Option B, layouts by profile

Built on 24 December 2026 from alpha.64. Production stays on v1.8.0.

## Why

Nova, 23 December: "Let's do two builds one after the other, first with option A, second with option B. For both the
"Your Cards" card should be moved at the bottom of the screen." alpha.64 was Option A. This is Option B (board 160),
built on alpha.64, so the two can be compared on the same morning card.

## What changed from alpha.64

- **Layouts by profile** (`src/today/layouts.ts`). A layout sets the top of Today, under the morning card:
  - **Athlete** ("Readiness and load first"): Three for Today, Cardio Load, Night Signals.
  - **Healthy long life** ("The long view first"): Today's Priorities, Biological Age, Do Next. Today's Priorities
    comes from the Playbook, so builds without it show the other two.
  - **Busy mornings** ("The check-in and three actions, nothing else above the fold"): Three for Today.
  - **Coach** ("The framework, no personal scores"): Explore the Framework, and no other cards.
- **Picked from the answers at the start:** the main goal (athlete, longevity, coach); everyday, a setup kept simple,
  or no setup gets Busy mornings. It follows the setup until you choose a layout; your choice is saved as
  `today.layout` in the settings table, so a backup carries it.
- **You › Today's Layout** (`#/you/layout`, a row in You): the four layouts with their tops, the one in use marked;
  a tap chooses one. "Within Your Layout" says what can change and links to Edit Today ("Hide or Move Cards").
- **Edit Today:** "Top of Your Layout: <name>" lists the top, numbered and locked, with "Start From a Layout" (four
  buttons). Under it, "Then, Your Cards": your other cards in your order, to hide or move. The cards of the top keep
  their places in your list, so another layout finds them where they were (`mergeRest`).
- **Today:** the layout's top under "Your Top Three" (or "Your Top Card(s)", by how many), with "Layout ›"; then More
  for Today in your order; Your Cards last, naming the layout and linking to Today's Layout.
- **Safety first:** on a day this morning's guardrail shows, Three for Today comes first: it already leads Athlete's
  and Busy mornings' tops, and goes above Healthy long life's. Coach has no Three for Today. Calm mode's cards leave
  the top while Calm mode is on.
- Option A's free top three is replaced: the first three of your list no longer set the top.

## Checked against board 160

- Built: the four layouts and their tops, picked from the start-up answers, the Today's Layout screen, "Within Your
  Layout", the top that stays as it is, hide or move below it, the briefing and safety first.
- Not as drawn:
  - Coach's top is Explore the Framework alone. The board lists "Explore, Match days, The day-type plans"; Explore
    holds the playbooks by profile and the day-type plans, and there is no match-day card without personal data;
  - the board lists "Briefing" as each layout's first item; here the morning card is always on top and the layouts
    list it as "Your morning card", for Coach too (as Today already showed it for a coach setup);
  - "A new card arrives in the place its layout gives it" is not built: a card added in a later version still goes
    where that version's own move puts it.

## Tests and gates

- **Typecheck:** clean.
- **Unit:** 896 passed, 10 skipped (alpha.64: 890). New: `tests/unit/layouts.test.ts` (picked from the main goal; top then yours; the top kept
  when you left one of its cards out; the guardrail first; no Priorities without the Playbook; Calm mode; your list's
  places kept).
- **Full run (Chromium, four sizes):** 401 passed, 2 skipped, 1 failed. The failure was a real bug, in alpha.64 too: in Edit Today a morning-card switch tapped before the stored values arrived was undone when they did, so Confirm stayed off. Fixed (a tapped switch is kept); `today-open`, `today-layout` and `focus` then passed three times each at phone and desktop sizes (69 of 69). New: `e2e/today-layout.spec.ts` (Today's Layout picked from the
  start, choosing Athlete and the order it gives, kept after a reload, accessibility; Edit Today's locked top, a card
  moved and one hidden under it, the move to Busy mornings keeping your order; the Coach layout). Updated:
  `today-open`, `focus`, `onboarding` (an athlete's Today now opens with Cardio Load and Night Signals).
- **Staging end-to-end:** 17 of 17 (alpha.64: 16). New in `daily.staging.spec.ts`: Healthy long life opens Today with Today's
  Priorities in its top, Three for Today below under More for Today.
- **Budget:** all lines pass; app shell 141.1 of 150 KB (alpha.64: 140.5), staging 141.3, CSS 14.9 of 15 KB,
  lifestyle pack 62.6 of 80 KB, data pack 408.5 of 450 KB. Today's Layout loads on first use.
- **Lighthouse:** accessibility 1.0. Performance 0.52–0.55 (alpha.64: 0.55–0.60), total blocking time 1.47–1.89 s,
  below the 0.85 assertion as since alpha.39. The scores in this workspace move by about 0.05 from run to run.

## Not built, not tested

- **Not built:** a "your own top" choice next to the four layouts (Option A's free top three); the new-card placement
  above; anything alpha.64 lists as not built.
- **Read this way:** changing your start-up answers changes the layout while you have not chosen one; after you choose,
  it stays until you choose again. `topAndRest` (Option A's top three) is no longer used by Today and is kept, with
  its unit test, in case Option A is the one kept.
- **Not tested:** the guardrail above the top end to end (unit-tested only); the layouts on a real phone and iPad, and
  WebKit; text at 200%.
- **Audit findings still open:** 7 to 12.

## Package

- **Plain:** `release/mi-pwa-v1.10.0-alpha.65-staging.zip`, SHA-256 `6dd15f11a103bfa0`.
- **Baseline:** `release/mi-pwa-v1.10.0-alpha.65-staging-baseline.zip`, with the staging seed, made on the computer.
  SHA-256 `9fe920eb4eec577e`.
- **To reverse:** upload alpha.64's zip (Option A). `today.layout` is then left unused; your card list is the same.
- **Not committed.** Production waits for Nova's go.
