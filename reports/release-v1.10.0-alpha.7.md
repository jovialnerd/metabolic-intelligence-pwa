# Release v1.10.0-alpha.7 (staging only)

Date: 2026-12-12. Production stays on v1.8.0. Android app unchanged (1.0.2, GitHub run 4).

## Why

Your review of alpha.6 on the phone: in My focus, Vascular age should not be a card of its own, but an
item in the Biological age card, with the other age items.

## What changed

- **My focus › Biological age**: vascular age is now a tile beside PhenoAge, KDM and DEXA.
  - The tile reads "about N y", with "estimate · could be N–N" and the scale's date.
  - It uses the same model as the Vascular age card, so both show the same number.
  - It shows no "younger/older" difference and never changes the card's headline, because it is an
    estimate, not part of biological age.
  - Tap it to open the Vascular age detail.
  - It shows when the card has at least one method's value (the card's existing rule) and the scale
    and cuff data allow an estimate. A grey tile means the last weigh-in is over 3 months old.
- **Vascular age is no longer a card you pick on its own.** "Add a card" no longer lists it; the
  Biological age card's line reads "PhenoAge, KDM, DEXA and vascular age". If you picked it in alpha.6,
  it drops out of your list on its own.
- **The Vascular age detail** replaces its "Show in My focus" switch with a note: it shows inside the
  Biological age card.
- **Unchanged**: the Vascular age card on Markers › Bio-age, its detail, Weekly review › Cards, and
  the Insights for you feed. The feed can still list it as a row when it becomes younger or older than
  your usual range.
- **Tiles wrap**: the Biological age tiles now lay out at least 98 px wide each and wrap, so 4 tiles
  fit a phone as 3 + 1.
- **Start-up bundle**: the Markers › Systems screen now loads on first visit, like the other
  rarely used screens. This keeps the start-up bundle inside its 150 KB budget with the new tile.

## Gates

| Gate | Result |
| --- | --- |
| Typecheck | pass |
| Vitest | 330 pass, 10 skipped (the My focus test now checks that vascular age is not a pick of its own, and that an old pick drops out) |
| Playwright, Chromium (Pixel 7), 3 workers | 166 pass (new: vascular age as a tile in the Biological age card, with DEXA, no "younger" chip, the same headline, tapping through to the detail, and gone from the picker) |
| Bundle budget | shell JS 149.1 KB gz of 150 |
| CSS budget | 14.3 KB gz of 15 |
| Lighthouse CI, 3 runs | assertions passed |

## Upload

1. `release/mi-pwa-v1.10.0-alpha.7-staging.zip` into `/staging/`: folder 1 first, then folder 2.
2. On the phone, tap **Update** under "A new version is ready" on the Settings tab. Settings › App
   version then shows 1.10.0-alpha.7 · staging.

## Phone checklist

- [ ] Today › My focus: the Biological age card shows a Vascular tile beside DEXA, with "about",
      the range and the scale date. The DEXA tile and the headline are as before.
- [ ] No separate Vascular age card in My focus; Edit › Add a card no longer lists it.
- [ ] Tap the Vascular tile: the detail opens; the last card says it shows inside the Biological age card.
- [ ] Markers › Bio-age still has the Vascular age card below the methods, with the same number.
- [ ] Markers › Systems still opens.
