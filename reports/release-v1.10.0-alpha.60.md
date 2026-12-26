# Release v1.10.0-alpha.60 (staging only): welcome screen 1 in 3D, a trial; no alcohol anywhere

Date: 2026-12-23. Production stays on v1.8.0. Android app: 1.0.3 (unchanged). Builds on alpha.59.

## Why

- Nova, 23 December: "lets have a build with only the first Welcoming card in 3D. If that will pass will go further
  or reverse back." The reference was the "Five clocks of Athletic Drive" page: WebGL2 written by hand, no library.
- Nova, 23 December: alcohol has no place in the app, so it is not mentioned anywhere.

## What changed

| Screen | Now |
|---|---|
| Welcome, screen 1 | The capacity map in 3D: three rings of light (capacities, cell systems, biomarker categories), the chosen capacity's links glowing, a slow light along them, a gentle turn; turn it with a finger. The six capacities are a still row of buttons above it. A key under it: cyan for cell systems, gold for categories |
| Welcome, screen 1, without WebGL2 or with Reduce Motion | The drawn map, as before |
| Today, night heart rate warning | "…travel or stress can do this" |
| Habits check (no screen yet) | 7 questions: alcohol is gone |

- **The 3D map** (`src/screens/welcome/map3d.ts`):
  - It uses WebGL2 with no library. Each node is a glowing point, and each link is a string of points along a gentle
    arc. A light travels along every link.
  - The chosen capacity turns to the front. Its systems and categories fan out in front of it, and the others dim
    behind.
  - Labels are HTML over the drawing. They sit under their point, or above it when that would overlap another label,
    and fade when both places are taken.
  - **Data:** the links come from `src/health/capacities.ts`, `capacity-links.ts` and the system-to-category table
    in `src/markers/network.ts`. A unit test checks that each of the six capacities names exactly what the drawn map
    names.
  - **Cost:** it starts once the page is idle and draws only while on screen. It runs at 30 frames a second, and 15
    once it has settled and nobody is touching it. The point data is rebuilt only while the map moves to another
    capacity. Pixel density is capped at 2.
  - **Fallback:** without WebGL2, with Reduce Motion, if it fails to start, or if the graphics context is lost, the
    drawn map stays.
- **Welcome.tsx:** screen 1 picks the 3D map or the drawn one. The buttons keep `data-wcap`, the aria labels
  ("Athletic Drive, selected") and keyboard focus as before. Screens 2–4 and all wording are unchanged.
- **No alcohol:**
  - The workbook's alcohol action (A2) is dropped after ranking (`src/lifestyle/view.ts`), so the others keep their
    order.
  - The habits check and the demo kit no longer ask about it; an old stored answer is ignored.
  - `appText` removes every sentence or clause about alcohol from workbook texts before a screen shows them. A test
    covers every action and all 207 gate texts.
  - The workbook itself is unchanged.
  - Four other texts lose a passage: sleep apnoea (with it the sleeping-pills sentence), sauna, and two gout gate
    reasons. Those two reasons are left empty. Workbook v04 could reword them.

## Differences from the boards

- **Board 68** draws the map flat. The 3D map shows the same nodes and links, but:
  - the capacities are a row of buttons above the drawing;
  - "Injury" and "Metabolic" are short words there; their full names stay in the aria labels;
  - the tier names became a two-colour key under the drawing, because they collided with the turning nodes.
- No board draws the 3D map. It is a trial, and boards 146–150 are not built.

## Tests and gates

- **Typecheck:** clean.
- **Unit:** 843 passed, 10 skipped (alpha.59: 832).
  - New: `welcome-3d` (8). It checks the same six capacities and, for each, the same systems and categories as the
    drawn map, and that every link joins only that capacity's own nodes.
  - `lifestyle-view`: +2, for alcohol in every workbook text and for the clause-or-sentence rule.
  - `lifestyle-inputs`: +1, for no alcohol question, and an alcohol answer ignored.
  - Changed: `actions` (the new warning wording), `backup` and `lifestyle-read` (another answer key).
  - `sqlite`: the slow test now fills its database in one transaction. Today's disk took over 5 s for 5,000 separate
    commits; the file it builds is the same.
- **Full run (Chromium, four sizes):** 392 of 394 passed, 2 skipped, none failed. One test is new, in
  `e2e/onboarding.spec.ts`:
  - the 3D map shows with Reduce Motion off, and its canvas has light in it;
  - it names the chosen capacity's systems and categories;
  - its buttons do not move;
  - tapping Recovery relinks it (7 systems, 5 categories);
  - it passes the accessibility check;
  - without WebGL2, and with Reduce Motion, the drawn map shows.
  - The other tests run with Reduce Motion on, so they see the drawn map as before.
  - After the run, two changes cut the cost of each frame: the frame-rate caps and the idle start. Then
    `onboarding.spec.ts` (11 of 11) and the welcome unit tests were run again. The full run was not repeated.
- **Staging end-to-end:** 9 of 9, the demo kit included. The kit's CSV files match alpha.59 byte for byte and its zips hold the same
  files; the five Bio-age tiles and Map are the same. The demo backup now holds 16 lifestyle answers (no alcohol).
- **Checked by eye:** screen 1 in 3D at Pixel 7 size, with Athletic Drive and with Aerobic chosen.
- **Budget:** all 22 lines pass.
  - Welcome: 20.3 of 30 KB (alpha.59: 20.0).
  - App shell: 133.1 of 150 KB.
  - Main CSS: 14.9 of 15 KB, unchanged; the 3D styles are in the welcome's own CSS.
- **Lighthouse:** accessibility, best practices and SEO 1.0. Performance is 0.49–0.52, with total blocking time
  1.9–2.7 s.
  - The machine is slower today. The same build with the 3D map switched off scored 0.50–0.60, blocking time
    0.8–1.6 s.
  - The 3D map costs about 0.05 and about 1 s of blocking time under Lighthouse's software graphics.
  - alpha.59 scored 0.66–0.72 here yesterday, on a faster machine.
  - A phone's graphics chip does the drawing work that Lighthouse does in software, so the real cost should be lower.
    This needs your phone.

## Not built, not tested

- **Not built:**
  - welcome screens 2–5 in 3D, and the five-card wording (boards 146–150);
  - Phase 2's screens (boards 139–145);
  - workbook v04's rewording of the four texts the alcohol rule shortens.
- **Not tested:**
  - **On a real phone:** frame rate, battery and heat on the Android app (WebView), and on iPad Safari. WebKit has not
    run here since alpha.28.
  - **Turning with a finger:** a mouse drag works in Chromium; a real touch drag needs your phone.
  - **A lost graphics context** in use: the code stops drawing, but no test forces it.
  - **Text at 200%** on screen 1: not checked.
- **Lighthouse** is below its 0.85 assertion, as it has been since alpha.39; see above.
- **Main CSS budget:** 14.9 of 15 KB.
- **Audit findings still open:** 7 to 12.

## Package

- **Plain:** `release/mi-pwa-v1.10.0-alpha.60-staging.zip`, SHA-256 `c29d2fe725b186e4`.
- **Baseline:** `release/mi-pwa-v1.10.0-alpha.60-staging-baseline.zip`, with the staging seed, made on the computer.
  SHA-256 `674485fdc0bd1c6b`.
- **To reverse:** upload alpha.59's zip, or ship a build with `supports3d()` returning false. The drawn map is still
  in the app.
- **Not committed.** Production waits for Nova's go.
