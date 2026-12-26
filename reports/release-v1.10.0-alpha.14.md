# Release v1.10.0-alpha.14 (staging only)

Date: 2026-12-13. Production stays on v1.8.0. Android app unchanged (1.0.2, GitHub run 4).

## Why

Nova: "All My Focus cards should carry only the factual data; the text explanations should be outside of it, in
the details of the corresponding tab." Example: the Biological age card's bottom line, "DEXA: scan 9 Dec 2026,
the dashboard's heuristic. Differences use your age on each date."

## What changed (My focus only)

Every card in My focus now shows data: values, units, ranges, states, counts and the date of each value. The
explanations and suggestions they carried are left to the card's tab or detail screen, which already show them.

| Card | Taken out of My focus | Where it still is |
| --- | --- | --- |
| Biological age | "DEXA: scan …, the dashboard's heuristic. Differences use your age on each date." | Today › Bio-age tab, and Markers › Bio-age (with the method notes) |
| Biological age | Its facts stay in the card: each tile now ends with its source and date ("scan, 9 Dec 2026", "blood draw, …"), like Vascular's "scale, 6 Nov 2026" | — |
| Biological age, before any value | "… Markers › Bio-age lists what each one is missing." Now: "No method has a value yet" | Today › Bio-age tab, Markers › Bio-age |
| Skin tile (staging) | "weekly photo". The headline shows only when a sign moved | — |
| Picked insight cards | The explanation sentence, "Try: …", the clinician line and "Next check". Kept: state, headline, value with its range, the trend with its band, the data's source and date | The card's detail screen (what the card reads, what to do, why it matters) |
| Insights for you | "Cards appear when …" (now "Nothing to report today") and "Up to 3 to work on, and always your best win." | Today › Insights for you |
| Readiness | "Log this morning's numbers for a verdict". Now: "No numbers logged this morning" | Readiness tab |
| Today's plan | "No usual week set yet, so this is a rest-day plan." | Plan tab |
| How you feel | "Soreness, joints and energy are part of the morning check-in." Now: "Not logged today" | Readiness and Body tabs |
| This week | The encouragement after a win ("That's your training showing.") | — |
| Health Score | "Import your BioAge dashboard in Markers › Import to see it." Now: "No dashboard imported yet" | Health tab |
| Body composition | "Add one in Markers › Profile, or import your Withings file." | Body tab |

Unchanged: Night signals and Stack check, which already carried data only. Daily line is a one-line card by
design: if you pick it, it stays a line of text.

## Gates

| Gate | Result |
| --- | --- |
| Typecheck | pass |
| Vitest | 370 pass, 10 skipped |
| Playwright, Chromium (Pixel 7), production build | 181 pass. New checks: My focus Bio-age card has the dates on its tiles and none of the notes, which the Bio-age tab still shows; a picked Blood pressure card shows its state, headline and value without the advice; the feed has no footer |
| Playwright, Chromium, staging build | 4 pass (the Skin tile shows only its date while steady) |
| Bundle budget | shell JS 149.6 KB gz of 150 |
| CSS budget | 14.8 KB gz of 15 |
| Lighthouse CI, 3 runs | assertions passed |

## Upload

`release/mi-pwa-v1.10.0-alpha.14-staging.zip` into `/staging/`: folder 1 first, then folder 2.
