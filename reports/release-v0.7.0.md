# Release v0.7.0 (look and Today, design board 29)

Data pack: v08 (unchanged). Personal data: no schema change (the name is a new optional field in the profile record; the day's feeling is a setting `feel:<date>`).

## What changed

- **Palette B "Coastal"** on every screen (design board 29): sand ground, ocean-blue accent, coral for flags, a warm sun tint for wins. Every text colour pair passes 4.5:1 (lowest 4.8:1). Body text is 15 px (was 14), small text 13 px (was 12), and tap targets on Today are at least 44 px. The app icon, theme colour and splash colour follow the palette.
- **Today, warm and personal:**
  - A greeting by time of day with your name from Profile and your initial; without a name it is a plain "Good morning".
  - One welcome line that follows the readiness rule and claims nothing more: encouraging on a Ready day, kind on Caution or Easy day.
  - **Today's readiness:** a two-part ring (HRV and night heart rate, 2 of 2 in range), the verdict in large type, the plan, why, three tiles with plain-word tags, today's plan from Train, and "How this is worked out" with the rule and your own band and baseline.
  - **How are you feeling?** Fresh, Steady, Tired or Sore, kept for the day on this phone; tap again to clear. It does not change the verdict.
  - **This week's momentum:** recovery sessions against your own weekly targets and mornings logged out of 7, as progress tracks, and at most one win, only when the data shows one (a personal-best jump over your baseline, a recovery target met, or seven mornings logged).
  - **Dose windows:** one card per window with an icon; the next window opens with one ingredient per line; "Completed" when all are ticked.
  - The "100%" and "optimal zone" wording of the reference image was not used: the rule is two yes/no checks, so it is shown as 2 of 2.
- **Markers › Profile:** "What should I call you?" (optional, up to 30 characters), used only for the greeting.
- **Speed:** the first-visit data-pack import now writes in short chunks, so the screen stays responsive; Today paints at once with this morning's result remembered on the phone and then reads the stored rows, which always win; screens that show the same rows share one read.

## Gates

| Gate | Result |
|---|---|
| Typecheck | pass |
| Vitest | 165 pass (new: greeting by time of day and name, welcome line per verdict, this week's counts and wins), real-file tests skipped |
| Playwright, Chromium, Pixel 7 size | 63 pass (new: readiness hero and its rule, feeling kept for the day and cleared, this week's momentum and a recovery win, greeting with the Profile name) |
| Accessibility | axe-core 4.14 (WCAG 2.1 A and AA): no serious or critical issues on 24 screens |
| Lighthouse CI 0.15.1 (simulated mobile) | 3 runs: performance 87, 93, 88; accessibility 100; best practices 100; SEO 100; LCP 2.5–2.7 s; TBT 130–300 ms |
| Bundle budget (gzip) | shell JS 127.2 KB of 150, import worker 17.9 of 30, CSS 6.1 of 15, data pack 100.8 of 150, service worker 5.8 of 10 |
| WebKit | runs in GitHub Actions after the push |

Note on performance: the first build of the new Today scored 79–83, because the readiness card painted after the first-visit pack import. Measured against v0.6 on the same machine (82 and 94 in two runs), the JavaScript work was the same; the fixes above brought v0.7 to 87–93.

## Staging upload and phone checks

Result: superseded by v0.8.0 before its phone check (the user restyled Today again from the staging screen); committed together with v0.8.0.

- [ ] Upload `mi-pwa-v0.7.0-staging.zip` (folder 1, then folder 2); Update offered; Data & backup shows 0.7.0. The installed icon may keep its old colour until the phone refreshes it.
- [ ] Markers › Profile: type your name, Save; Today greets you by name with your initial.
- [ ] Today: the readiness card shows your verdict; "How this is worked out" opens the rule with your band and baseline.
- [ ] Tap a feeling; close and reopen the app; it is still selected; tap it again to clear.
- [ ] This week's momentum: recovery sessions against your targets (or "Set a target"), mornings logged.
- [ ] Dose windows: tick a dose in the next window; the count goes up; a finished window says Completed.
- [ ] Look through Train, Stack, Markers and Library in the new colours, outdoors if you can.
