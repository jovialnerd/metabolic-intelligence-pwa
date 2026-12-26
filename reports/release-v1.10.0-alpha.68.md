# Release v1.10.0-alpha.68 (staging only): card titles in white

Built on 24 December 2026 from alpha.67. Production stays on v1.8.0.

## Why

Nova, 24 December, with a screenshot of Arterial Stiffness, Blood Pressure, Inflammation, Lipids and Glucose Control:
"Please change the cards header font color from blue to white. Do another build".

## What changed

- Every card title (`.fcard__title`), You's card heads and Biological Age's head are in the text colour: white in
  dark, ink (`#102437`) in light. They were the accent blue, or the card's colour.
- The icon beside each title keeps its colour: the accent, the insight's own tone, Biological Age's teal, the
  profile's colour on hero cards.
- Nothing else: the section heads were already in the text colour; sizes, small capitals and icons are unchanged.

## Checked against the boards

- Boards 166–168 drew the titles in colour; this build follows Nova's change. Everything else as in alpha.67.

## Tests and gates

- **Typecheck:** clean.
- **Unit:** 897 passed, 10 skipped.
- **Full run (Chromium, four sizes):** 409 passed, 2 skipped, none failed. Then one more line: Biological Age's head had its own teal rule and
  stayed teal; it now takes the text colour too. After that fix `a11y`, `frame`, `vascular`, `markers`, `audit-probes`
  and `focus` were run again at phone size: 145 of 145. Updated: `audit-probes` (the hero look is now checked on the
  head's icon colour, not its text).
- **Staging end-to-end:** 18 of 18, after the fix
- **Budget:** all lines pass; app shell 142.0 of 150 KB, staging 142.2, CSS 14.8 of 15 KB.
- **Lighthouse:** accessibility 1.0. Performance 0.59–0.63, total blocking time 0.86–1.18 s, below the 0.85 assertion as
  since alpha.39 (run before the one-line fix).

## Not built, not tested

- Everything alpha.67 lists as not built or not tested stays open: the four long titles, icons for headings inside a
  card, the "N things for you" tint, the share picture's source line; a real phone and iPad, WebKit, text at 200%.
- **Audit findings still open:** 7 to 12.

## Package

- **Plain:** `release/mi-pwa-v1.10.0-alpha.68-staging.zip`, SHA-256 `164263b5c1934c14`.
- **Baseline:** `release/mi-pwa-v1.10.0-alpha.68-staging-baseline.zip`, with the staging seed, made on the computer.
  SHA-256 `e57ab17a766f6ffd`.
- **To reverse:** upload alpha.67's zip. Nothing stored changes.
- **Not committed.** Production waits for Nova's go.
