# Release v1.10.0-alpha.77 (staging): a welcome that persuades

Built on 26 December 2026 from alpha.76. Production stays on v1.8.0; this build's changes are in production builds too.

## Why

Nova, 25 December: the welcome should reflect the app (applied, personal science across many fields, made to teach
and lift) and win people over from day one. Boards 183–185 (Phase 18). Nova's answers: "1. The arc: these four
screens 2. One welcome for everyone 3. Yes, the day-one test, optional though. 4. Yes, one voice for the buttons";
screen 1: "Decode your biology. Direct your tomorrow." with its sentence; the opening line: "Science, modeled for your
life. Goals, built for your future."; "Let's go with your observations" ("steps toward" in screen 1's sentence;
"Decode" said once); "Ok let's go for a build."

## What changed

- **The opening animation:** "Science, modeled for your life. Goals, built for your future.", each sentence on its own
  balanced lines, "future." in the gradient. The words are held to 4.2 s (`SPLASH.exit`, was 3.2 s), about 4.9 s in
  all, for the longer line (suggested by Claude, built with the go). Data's line says "about five seconds".
- **The four welcome screens** (`src/screens/Welcome.tsx`, `Welcome.css`): one headline and one sentence each; the
  rest in How it works, folded on every screen:
  1. "Decode your biology. Direct your tomorrow." / "We unify multi-domain longevity science into clear models,
     helping you monitor what matters and turn today's choices into steps toward lasting vitality." The drawn map
     starts from You, with the 1,045 qualifying studies beneath; tapping a capacity redraws it, as before. The 3D map
     (the trial since alpha.60) keeps its scene and wears the same You above its buttons and the studies below;
  2. "Only what holds up." The funnel: 3,221 studies screened, 1,045 qualify (2024–2026, independent of industry, 5+
     for a Keep), 175 graded A to D (95 foods, 13 food powders, 64 supplements, 3 practices);
  3. "Your morning, lined up." What came before and this morning, leading to today's plan (your day, training, stack
     timing);
  4. "What you'll know, and when." Today, after 14 mornings, with a lab panel, every year; "On this phone only · No
     account · No analytics"; **Make It Mine ›**.
- **The numbers are the pack's.** `scripts/welcome-art.py` writes the pictures (`src/screens/welcome/art.json`) and
  `numbers.json` from the pack that `public/data/pack.json` points to; screen 1 starts from alpha.31's six maps
  (`scripts/welcome/w1-base.json`). This fixes the stale v09 numbers (550+ studies, 146 markers, 26 categories).
- **The day-one test** (board 184): on a first setup only, the blueprint shows "Optional · about a minute · Your
  First Reading, Now", the plan's quick test, linking to the check-in; Open My Day stays the main button. Not shown
  when you change your answers.
- **One voice for the buttons** (board 185, Title Case): Make It Mine (welcome 4), Next (setup steps 1 and 2), Build My
  Blueprint (step 3, the Health Connect sources step, and step 2 for a coach), Open My Day (blueprint), Take My First
  Reading (was Light My First Node), See My Capacity (was See What My Data Is Telling Me), See Where I Stand, See My
  First Category, Add My Usual Diet, Set Up My Stack, See My First Week.
- **Boards 183–185** record the decisions.
- **Version** 1.10.0-alpha.77.

## Checked against the boards

- **Built as drawn:** the four screens and their words (screen 1 and the opening line in Nova's), the fold, the
  pictures, the blueprint's card, the buttons.
- **Differences:**
  - the blueprint's card reads "<quick test> now: your first reading fills your first category." (the board said "your
    first three bars follow"): the quick test does not always feed the first three bars (an athlete's jumps against
    overnight HRV bars), and filling the first category is what Your First Week already says;
  - the 3D map was not drawn on the boards; it keeps its scene and gains the two strips;
  - screen 4's headline keeps "and when." together on its own line.

## Tests and gates

- **Typecheck:** clean.
- **Unit:** 949 passed, 10 skipped. New `tests/unit/welcome.test.ts`: the numbers equal the pack's counts (and add up),
  the pictures carry the same numbers, screen 1 is still six tappable maps with one lit and You above, and the source
  keeps "patterns to test, not proof" without the stale numbers or promise words. Updated: the opening animation's
  timing (4.2 s, 4.85 s), the welcome pictures' style check (now with the two strips), the first-week labels.
- **Full run (Chromium, four sizes):** 432 passed, 2 skipped, 0 failed. The onboarding test now walks the four new
  screens (headline, sentence, each fold closed then opened with its numbers), Make It Mine, Build My Blueprint, the
  day-one card on a first setup and its absence on a coach's rerun, Open My Day; the opening animation test reads the
  new line and checks it still holds at about 3.5 s.
- **Staging end-to-end:** 24 of 24.
- **Budget:** all 31 lines pass. App shell 143.5 of 150 KB, CSS 14.9 of 15 KB (+0.1, the opening line's rule), the
  welcome 28.3 of 30 KB (its script was 18.2 KB gz in alpha.76, now 26.4 KB: the new pictures, loaded with the
  welcome only).
- **Lighthouse:** accessibility 1.0; performance 0.47–0.61, total blocking time 0.9–1.9 s (alpha.76: 0.55–0.57), below
  the 0.85 assertion as since alpha.39.
- **Seen on screen:** the opening animation, screen 1 as the drawn map and as the 3D map, screens 2–4, and the
  blueprint's card in dark and light, at 412 px (screenshots, production build).
- **Release zip:** `release/mi-pwa-v1.10.0-alpha.77-staging.zip`, SHA-256 `4c368cb09b94a2fb…`; baseline
  `7ab38aa245b3d474` (`release\mi-pwa-v1.10.0-alpha.77-staging-baseline.zip`, the one to upload).

## Not built, not tested

- **Not built:**
  - a welcome layout of its own for the iPad (the phone layout, centred);
  - Home's day-one card still opens with welcome 4's old kicker, "A value means little without context.";
  - other screens' buttons beyond the day-one ones listed (for example "Check In ›" and "Save ›" stay as they are).
- **Not tested:**
  - the welcome on a real phone, iPad or in the Android app, and in WebKit (not installed here);
  - the 3D map's strips on a small phone (seen at 412 px only);
  - a screen reader beyond axe; text at 200%;
  - the opening animation's new hold on a real phone.
- **Audit findings still open:** 7 to 12.
