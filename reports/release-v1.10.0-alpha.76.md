# Release v1.10.0-alpha.76 (staging): the "Designed and built by" credit

Built on 25 December 2026 from alpha.75. Production stays on v1.8.0; this build's changes are in production builds too.

## Why

Nova, 25 December: "let look into the design and adding the 'Designed and Build by' and the logo", with the one-line
credit on dark (4×). Boards 179–182 (Phase 17). Nova's answers: "Where: You > Setup, Data and the opening animation ·
Size: 15 px · Link: Not for now".

## What changed

- **The credit** (`Credit` in `src/ui/Credit.tsx`, styles `src/ui/credit.css`): "Designed and built by" as text in the
  app's font (12 px, the app's grey `--muted`), then the Intelisoft logo, 15 px tall, on the words' baseline.
  - The logo is an inline SVG named "Intelisoft" for screen readers (`role="img"`), in the flat cut: letters in the
    theme's ink (dark blue on light, white on dark), the i green (`#0a8c4e` on light, `#10d070` on dark). Still, no
    link, no outside request.
  - **Its outlines are traced** from the credit Nova sent (on dark, 4×; potrace, two shapes: the letters and the i).
    The logo kit's own SVG was not available in this session; when `intelisoft-logo-kit.zip` is in the project
    folder, only the two outline strings change.
- **Where** (decision 1):
  - You › Setup: the card's last line, under the app version, above a thin rule (`credit-row`);
  - Data: under the footnote with the version and "No account and no analytics" (`credit-foot`);
  - the opening animation: above "Tap to skip", fading out with it (`credit-splash`; the animation is hidden from
    screen readers, as before, and does not play with reduced motion).
- **Loaded with each screen** (`lazyPart`), not at start-up; You › Setup keeps its line's height while it loads, so
  nothing moves. Budget lines "credit JS" (6 KB) and "credit CSS" (1 KB).
- **Boards 179–182** record the decisions.
- **Version** 1.10.0-alpha.76.

## Checked against the boards

- **Built as drawn:** the three places, the size, the colours of the words in both themes.
- **Differences:** the logo is the flat cut (the boards used a recolour of the picture, with the green light on L and
  S); on light, the i is the deeper green, as on the boards.

## Tests and gates

- **Typecheck:** clean.
- **Unit:** 945 passed, 10 skipped (93 files); no unit change.
- **Full run (Chromium, four sizes):** 432 passed, 2 skipped, 0 failed.
- **New end-to-end** (`e2e/credit.spec.ts`, production build): in each place the words, the logo with its name, no
  link, the logo's height (16.1 px with its margin, 15 px of logo) and its baseline within 1.5 px of the words'; You ›
  Setup: the card's last line, after the app version; Data: right after the footnote; the opening animation: above
  Tap to skip, gone when it ends; light and dark: the letters' colour and the i's. No serious or critical axe finding.
  The opening animation's own tests pass unchanged.
- **Staging end-to-end:** 24 of 24.
- **Budget:** all lines pass. App shell 143.5 of 150 KB, CSS 14.8 of 15 KB (unchanged), credit JS 4.2 of 6 KB, credit
  CSS 0.5 of 1 KB.
- **Lighthouse:** accessibility 1.0; performance 0.55–0.57, total blocking time 1.1–1.3 s, as in alpha.75.
- **Seen on screen:** the three places, dark and light, at 412 px (screenshots, production build).
- **Release zip:** `release/mi-pwa-v1.10.0-alpha.76-staging.zip`, SHA-256 `7c871df78f1c4175…`; baseline
  `92fbd52cc7b26727` (`release\mi-pwa-v1.10.0-alpha.76-staging-baseline.zip`, the one to upload).

## Not built, not tested

- **Not built:**
  - the logo kit's own SVG (the traced outlines stand in until it is in the project folder);
  - a link to intelisoftconsulting.com (decision 3);
  - the credit outside the app (the boards page footer, a store listing, release notes): suggested on the Phase 17
    boards, not decided;
  - everything alpha.75 lists as not built.
- **Not tested:**
  - the credit at 200% text size (the line wraps under the words by design; not looked at);
  - the iPad and desktop widths on screen (the full run passed at those sizes; no screenshot);
  - a real phone, iPad or the Android app; WebKit (not installed on this machine).
- **Audit findings still open:** 7 to 12.
