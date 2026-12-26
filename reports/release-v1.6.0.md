# Release v1.6.0 (day plans by day type; Evening dark mode)

Builds on v1.5.2, which was packaged but not uploaded (v1.1.0 to v1.5.2 are all in this build). Data pack: v08. Personal data: new settings only (`plan.*`), nothing migrated or rewritten; the imported dashboard snapshot is read, not changed.

## What changed

### Today: a plan that follows the day type

The fixed dose windows (breakfast, lunch, pre-training, post-training, dinner, wind-down at fixed times) are replaced by a day plan built from today’s day type (design boards 31–34):

- **Training day:** timed from that weekday’s session (set in Train › Week; 17:30 for 90 min until you set it). Beetroot 2.5 h before, the pre-session window an hour before, the recovery meal within 45 min after. Caffeine is left out when its time falls within 8 h of bedtime (v08 timing), with the reason under “Not today”. NAC and ALA move away from the session (v08 “away from training”).
- **Match day:** timed from the first serve: pre-match meal 3 h before (beetroot), final hour (caffeine), warm-up and weigh-in, between matches, post-match recovery, dinner. With no lunch window before the first serve, lunch items move (beta-alanine to post-match, the rest to dinner), and the plan says so. Train › Match day shows the same plan.
- **Rest day:** caffeine and beetroot off (your decision 4); whey with lunch; a recovery window when you have recovery targets. The rest-day eating window (the dashboard’s 16–18 h fast) is optional, off by default, set in Stack › Timing.
- Windows closer than 45 min merge (for example the recovery meal and dinner after an evening session), and the plan says which.
- **Change day type** on the card sets today only; the usual week stays in Train › Week. With no day type set, the card shows a rest-day plan and says so.
- **Your usual meal** for each window: the dashboard’s meal, or your own note (Edit, per window and day type).
- Ticks are kept as before (one per item, window and date).

### Food targets, with checked sources

Shown per window, scaled by your latest weight (g/kg when none is logged). Sources read in full; DOIs checked against Crossref; listed in Stack › Timing › Your day:

| Target | Number | Source |
|---|---|---|
| Protein a meal | 0.3–0.4 g/kg | Thomas, Erdman, Burke 2016 (0.3 g/kg every 3–5 h), doi:10.1249/MSS.0000000000000852; Franzke 2025 (about 0.4 g/kg a meal against anabolic resistance), doi:10.3390/nu17030498 |
| Protein a day | 1.4–2.0 g/kg | Franzke 2025 (expert-group range; no masters-specific guideline yet) |
| Carbs in play | 30–60 g/h; up to 90 g/h past 2.5–3 h | Thomas 2016, Table 1 (stop-and-start sports included) |
| Refuelling between matches | 1–1.2 g/kg/h for up to 4 h, when under 8 h separate them | Thomas 2016, Table 1 |
| Fluids | to thirst; 0.4–0.8 L/h suits most | McCubbin 2024, doi:10.1007/s13668-024-00554-8 |
| After play | drink 125–150% of the weight lost over about 4 h | Thomas 2016; McCubbin 2024 |
| Sodium | in drinks when play runs past 2 h, or sweat is heavy or salty | Thomas 2016; McCubbin 2024 (measured sodium replacement matters only past 60–80% fluid replacement) |

Two numbers differ from the dashboard and the mockups: carbs are 30–60 g an hour (the mockup said “about 60”), and no sodium concentration is shown (the dashboard’s 300–600 mg/L is not in these sources).

### Your dashboard’s supplements in the plan

From the imported Metabolic Intelligence dashboard (TRAINING_DAY, MATCH_DAY, REST_DAY), read on the phone; nothing is bundled into the site:

- Each bullet is matched to a v08 ingredient. Items your stack already covers are not repeated (your stack’s dose and timing win).
- The rest show in the dashboard’s own window, under “From your dashboard”, tagged “v08 grade C · not in your stack”, “v08 grade B · held out by the NSF gate” or “not in v08” (Mg L-threonate, glutathione, electrolytes, BCAA).
- Only timing notes are kept from the bullets (“2nd dose”, “fasted”, “if heat ≥30 °C”); mechanism claims are left out.
- One switch in Stack › Timing hides them all. Caffeine and beetroot from the dashboard follow the same day rules.
- With your real dashboard (counts only): training 64 items, 26 covered by the stack, 38 shown; match 61, 28, 32; rest 54, 21, 33.

### Stack › Timing

- **Your day:** wake and bedtime, training sessions and the match date (links), the rest-day eating window, the dashboard switch, food-target sources.
- **By day type:** every stack item with its v08 timing and a window for training, match and rest days (“Not today” included). A change applies to that day type only; “Back to v08 timing” clears them.
- **Rules:** the spacing and cycling rules, unchanged.

### Evening, the dark mode

- Board C’s palette as the whole app’s dark look; Coastal stays as the light look.
- Today › Data › Appearance: Light, Dark or Auto (default). Auto follows the phone with CSS alone, so nothing flashes at start. Kept on the device.
- Every screen passes axe in both looks; chart colours and the browser bar follow the look.

### Smaller

- Insights and Library load on first visit (precached, so offline too). This keeps the start-up bundle at 142.6 KB of 150.
- A closed plan window does not draw its items until opened.

## Gates

| Gate | Result |
|---|---|
| Typecheck | pass |
| Vitest | 224 pass (9 real-file checks skipped without the files; the real dashboard check passes with yours) |
| Playwright, Chromium, phone size | 104 pass, including axe on every screen in light and dark |
| Lighthouse CI, splash playing | performance best 88 of 5 runs (81, 86, 85, 88, 77); accessibility 100; best practices 100; SEO 100. The container was noisy: v1.5.2 measured alongside scored 85, 77, 83. |
| Bundle budget (gzip) | shell JS 142.6 KB of 150, CSS 10.4 of 15, import worker 17.9, data pack 100.8, service worker 5.9 |

## Upload

Staging first: `mi-pwa-v1.6.0-staging.zip` into `staging/` (folder 1, then folder 2). Once it looks right on the phone: `mi-pwa-v1.6.0.zip` into the root, with the after-upload checks in `release-v1.0.0.md`. The v1.5.x icon notes still apply (reinstall to see the new icon at once).

## Results (to fill in)

- [ ] Staging: Today shows the plan for each day type (change it on the card); Train › Week session time moves the windows; Stack › Timing choices stick.
- [ ] Staging: import the dashboard page there, then check the “From your dashboard” items and the switch.
- [ ] Staging: Appearance Dark, Light, Auto, and the phone’s own dark setting.
- [ ] Production: the v1.0.0 after-upload checks.
