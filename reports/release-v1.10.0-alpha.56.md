# Release v1.10.0-alpha.56 (staging only): the frame toned down

Date: 2026-12-22. Production stays on v1.8.0. Android app: 1.0.3 (unchanged). Builds on alpha.55.

## Why

Nova, 22 December: "My focus cards borders are getting too much of the user focus, instead of the data. Let's tone
them down, make them thinner, in terms of the number of pixels, next come up with a few options colour transitioning
towards light greys."

Four options were drawn on a real My Focus card in the staging build, light and dark, beside the alpha.55 edge, with
the top-left and bottom-right corners at twice the size. They are on the design page (Phase 7, "The instrument look",
"Toned down, 22 December"):

- **A:** coral to grey, 1 px.
- **B:** slate to grey, 1 px.
- **C:** sand to grey, 1 px, almost no colour.
- **D:** A's colours on a half-pixel line. Its rounded corners break up in Chrome.

Nova chose A.

## What changed

| Screen | Now |
|---|---|
| Every card on Today, Week, Month and Today's own screens | The edge is one 1-pixel line in place of the card's own border: a soft coral at the top-left fading into light grey (alpha.55: 1.5 pixels of coral, then clear, then slate, over the 1-pixel beige border) |

- **Where:** `src/styles.css`, the frame block.
  - `.screen--today .card` clears its own border.
  - `::before` draws a 1-pixel ring over that border with the gradient below. Before, it was a 1.5-pixel ring.
- **The colours:**

  | Part | Light | Dark |
  |---|---|---|
  | Top-left | coral at 55% | coral at 60% |
  | From 38% of the way | grey #dcdde1 | white at 16% |
  | Bottom-right | grey #e5e6e9 | white at 10% |

- **Unchanged:**
  - the grid and the four corner marks;
  - cards elsewhere in the app;
  - every card's background. Cards that carry a warning (alert, amber, info, tint) show it by their background and had
    a clear border already, so no meaning moved with the border.
- **Also in this build:** the demo kit (`scripts/demo-kit.ts`, `e2e/demo-kit.staging.spec.ts`, `demo-data/`), made
  on 21 and 22 December. It is scripts and a test only; the app does not use it.

## Differences from the options

None: A as drawn, with the same colours, width and stops.

## Tests and gates

- **Typecheck:** clean.
- **Unit:** 764 passed, 10 skipped (unchanged).
- **End-to-end:**
  - **`frame.spec.ts` (2), extended,** in light and dark, for each visible Today card:
    - the edge is 1 pixel;
    - it ends in the light grey, with no clear stretch;
    - the card's own border under it is clear.

    As before, every Today, Week, Month and Cardio Load Buildup card is framed, none on Plan, and nothing is wider
    than the phone.
- **Full Chromium run:** 331 of 331, `frame.spec.ts` included..
- **Staging end-to-end:** 9 of 9, the demo kit included..
- **Budget:** app shell 132.2 KB of 150; CSS 14.8 of 15 (unchanged; the new rules replaced old ones). The production build
  carries no seed..
- **Lighthouse:** accessibility, best practices and SEO 1.0. Performance 0.70–0.72 over 3 runs against the 0.85
  assertion (alpha.55: 0.74–0.79); total blocking time 421–515 ms. Lighthouse opens the welcome; this build changes only a few
  lines of shared CSS there, and runs on this machine vary this much from build to build. Rerun before production..

## Not built, not tested

- **Not built:**
  - lighter corner marks (offered, not asked for);
  - the Skin tile's word "Accomplishment", which is cut off ("Accomplish…") on narrow tiles;
  - the Skin tile's wording, which counts the last 2 checks even when 3 are down;
  - Rhythm (124), and a new look for the month and By Sport;
  - the carried items:
    - the two-week test on Plan's timeline;
    - carbohydrate as g/kg;
    - board 81's age bars;
    - board 101's stepped cards;
    - bedtime as a day-pairs condition.
- **Not tested:**
  - **On a real phone:** how faint the 1-pixel grey is on your screen, especially in sunlight and in dark mode.
  - **Your real data.**
  - **iPhone (WebKit):** not run since alpha.28, because its download (cdn.playwright.dev) is blocked here.
  - **Text at 200%.**
- **Main CSS budget:** 14.8 of its 15 KB budget. The next change to shared styles will need room found or the budget
  raised.
- **Audit findings still open:** 7 to 12.

## Package

- **Plain:** `release/mi-pwa-v1.10.0-alpha.56-staging.zip`, SHA-256 `d4ad1d0bdfe67571`.
- **Baseline:** `release/mi-pwa-v1.10.0-alpha.56-staging-baseline.zip`, with the staging seed, made on the computer.
  SHA-256 `7ce8e332829cae87`.
- **Not committed.** Production waits for Nova's go.
