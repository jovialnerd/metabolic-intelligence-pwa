# Release v1.10.0-alpha.12 (staging only)

Date: 2026-12-13. Production stays on v1.8.0. Android app unchanged (1.0.2, GitHub run 4).

## Spike and Phase 1: passed

| Measure | Android (alpha.9) | iPhone (alpha.11) | Mark |
| --- | --- | --- | --- |
| Detector | MediaPipe, GPU | MediaPipe, GPU | GPU wanted |
| Model load | 215 ms | 178 ms | a few seconds at most |
| First detection | — (not yet measured) | 336 ms | short, or shown as "getting ready" |
| Face found after | 233 ms | 336 ms | — |
| Per frame | 37 ms (mean) | 17 ms typical, 21 ms slowest | under about 60 ms |
| Whole frame | — | 24 ms typical | — |
| Camera | 960 × 1280 | 960 × 1280 | enough for the 512 × 512 crop |
| Offline | works, model saved | model saved | must work |
| Photo kept, backup tick box | yes | yes | as designed |

The iPhone's earlier 70 ms and 15.6 s (alpha.10) were the panel's measuring, which mixed a one-time warm-up and
time without a face into its numbers. alpha.11 measures them apart. The start-up bundle is unchanged (shell
149.4 KB gz; the Skin code is a separate chunk).

## What changed: Phase 2, sign measures and your noise

- **Four sign measures (F4)**, read from the stored 512 × 512 crop, in plain TypeScript on its pixels. They are
  deterministic, use no new library, and take well under a second (57 ms per crop on the test machine). Rules version `signs-1`.
  - **Fine lines:** dark, thin valleys in lightness (CIE L*), from a Hessian filter at 1.5 px. Read on the
    forehead, between the brows and at the outer eye corners.
  - **Texture:** cheek roughness, the spread of L* between fine (1 px) and coarse (6 px) scales.
  - **Spots:** dark-spot area, as % of the cheeks and forehead. A spot is at least 5 L* darker than its
    surroundings (12 px background) and at least 8 px in area. The spot count and the lightness spread
    (evenness) are kept too.
  - **Redness:** mean a* of the cheeks minus the forehead's. A colour cast on the whole photo (white balance)
    cancels out.
  - The regions are fixed boxes on the aligned crop. On the review screen, "Show where the signs are read" draws them.
- **Each check stores its signs.** Your Phase 1 checks get theirs read from their stored crop the first time the
  screen opens.
- **The week's three taps (F6),** after "Keep this check": hours in the sun (none, under 1 h, 1–3, 3–6, over 6 h),
  days with sunscreen out of 7, and dry, oily or irritated. Each can be skipped.
- **Your noise (F5):** "Measure your noise" takes 10 photos in a row. After each one you lower the phone, and the
  next is taken once you aim again. A session lasts at most 30 minutes and is kept with at least 5 photos. Only the
  numbers are kept, no photos. For each sign the card shows its typical value, the smallest change worth reporting
  (twice the spread between the photos), and whether it is followed.
- **A sign is followed** when that smallest change is at most 20% of the sign itself, or, for redness, at most 2
  a* units (about one just-noticeable colour step). These limits are my picks, set before any real session; your
  sessions will tell whether they are right. A dropped sign says why.
- **Baseline (F3):** once 3 checks have signs, the noise card shows the mean of the first 3.
- **The phone's database moves to version 3,** adding the noise sessions. Nothing existing changes.
  Sessions are part of the backup; they hold no photos.

No card, state or age yet: those are Phase 3 and, if it earns it, Phase 4.

## Gates

| Gate | Result |
| --- | --- |
| Typecheck | pass |
| Vitest | 361 pass, 10 skipped (new: 13 sign tests on synthetic skin, 3 store tests) |
| Sign measures on synthetic skin | each index moves the right way and in proportion to what was drawn: worst case 2.3% off, against a 5% mark; spot count exact |
| Playwright, Chromium (Pixel 7), 3 workers | 179 pass (new: the weekly taps, the region boxes, signs read again identically after a reload, a full 10-photo noise session, a session stopped early) |
| Bundle budget | shell JS 149.4 KB gz of 150 |
| CSS budget | 14.8 KB gz of 15 |
| Lighthouse CI, 3 runs | assertions passed |

## Upload

1. `release/mi-pwa-v1.10.0-alpha.12-staging.zip` into `/staging/`: folder 1 first, then folder 2.
2. On each phone check Settings › App version reads 1.10.0-alpha.12 · staging (Today's bell, or close and
   reopen the app).

## Phase 2 checklist (one phone is enough; your main one)

1. **Boxes:** take a weekly check, then on the review screen tap "Show where the signs are read". The top box
   should sit on the forehead (below the hairline, above the brows), the small one between the brows, the two
   side boxes just outside the eye corners (not on the eye), and the two lower boxes on the cheeks (clear of the
   nose and the under-eye). Say which, if any, sit wrong.
2. **Noise, session 1:** Skin check › Measure your noise, in your usual place and light. Ten photos, lowering
   the phone after each. Screenshot the noise card.
3. **Noise, session 2:** the same at a different time of day.
4. **Robustness (optional):** one weekly check with the lamp one step brighter, and one with the head turned
   about 5°. The signs should stay within the smallest-change figure, or the gates should refuse the photo.
5. **Sensitivity (optional):** a small mark on one cheek with a skin-safe eye or brow pencil. Spots or redness
   should move by more than its smallest change on that check.

**Phase 2 gate:** each noise session sets a band for every sign, and any sign too noisy to follow is dropped,
not shown. Phase 3 (the cards, the tile in My focus, the detail) builds on the signs that are kept.

## Results on the phone

- 2026-12-13: all new features in and working. The six region boxes sit in the right places on Nova's face
  (forehead, between the brows, outside the eye corners, cheeks). Noise sessions wait for the weekly light
  setup; the night-time tests were in uneven room light.
