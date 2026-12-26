# Release v1.10.0-alpha.18 (staging only): go-to-market milestone 1, the built-in reference

Date: 2026-12-14. Production stays on v1.8.0. Android app: 1.0.3.

## Why

First milestone of the PWA go-to-market plan: a new install should show the app's reference content
without importing the old dashboards. Nova agreed (13 Dec) to relax the rule "personal or dashboard data
must not be bundled into the public static site" **for reference content only**; personal values never ship.

## Review before you upload: everything the build adds to the public site

`src/content/reference-v1.json` (43 KB, 12.4 KB gz, loaded only when one of the three screens opens,
kept for offline use). Four tables, taken as they are from the two dashboards:

| Table | From | Entries | Shown in |
| --- | --- | --- | --- |
| AGING_DATA | BioAge dashboard | 20 cell systems: NAD⁺ Metabolism; Sirtuins (SIRT1-7); mTOR Pathway; AMPK Pathway; NF-κB / Inflammaging; Mitochondrial Dynamics & QC; Autophagy; p53 / DDR; Nrf2 Pathway; FOXO Transcription Factors; Redox Homeostasis; Epigenetic Regulation; PI3K/AKT Signaling; Ubiquitin-Proteasome System; HIF Pathway; Calcium Signaling; Telomere Maintenance; MAPK/ERK Cascade; Hormonal Milieu; Unfolded Protein Response. Each: name, formal name, icon, colour, text at 33 and at 65, % decline, cascade links, reference metric values at 33 and 65 | Library › Biology › Systems; Insights › Network |
| TIMELINE_DATA | BioAge dashboard | 7 age bands, 30–35 to 60–65 (Peak and Early Inflection … New Equilibrium at Lower Function) | Library › Biology › Timeline |
| VICIOUS_CYCLES | BioAge dashboard | 6 loops (NAD⁺-Sirtuin-Inflammation Death Spiral; mTOR-Autophagy-Mitochondrial Decay Loop; Senescence-SASP-Inflammation Cascade; Insulin Resistance-Hyperinsulinemia Trap; Epigenetic-Transposon-Innate Immunity Loop; Redox-Calcium-Mitochondrial Apoptosis Axis) | Library › Biology › Cycles |
| RFD_PROTOCOLS | Metabolic Intelligence dashboard | 5 protocols: Velocity-Based Training (A); Contrast / PAP (B); Depth / Drop Jumps (A); Sand Plyometric Block (A); French Contrast Method (C) | Train › RFD |

**Not built in** (personal, or not read by any screen): your form values (profile, labs, DEXA, age), your 63
supplement doses and the protocol (SUPP_MAP), the training, match and rest day plans with their supplement
bullets and your usual meals, the protocol change log (CHANGES), SUPERFOODS, QUICK_REF, PATHWAY_TIMING,
SYSTEMS and PERFORMANCE_DATA. The day plans work without a dashboard (they come from your stack and plan
settings); the stack audit and Health Score still need your own imported dashboard, as before.

A unit test fails if any other table, form input, day plan, meal or the words "my"/"Nova" get into the file.

## What changed

- Library › Biology, Insights › Network and Train › RFD show the built-in reference when no dashboard was
  imported, labelled "Reference text built into the app" / "Built into the app". On a phone that imported a
  dashboard (yours), its own tables are shown, labelled as before: nothing changes for you.
- `scripts/reference-pack.mts` rebuilds the file from the two dashboard pages on your computer
  (`node --experimental-strip-types scripts/reference-pack.mts <BioAge .html> <Metabolic .html>`). The
  dashboard pages are never committed.
- Biology's view buttons were tabs that also claimed to be toggle buttons; axe flagged it once the view was
  visible on a fresh install. They are plain tabs now.
- Budget: new line "reference content", 12.4 of 30 KB gz.
- Tests: three Weekly review tests failed on Mondays (the review opens on last week on Monday, by design;
  the tests looked at this week). They now open this week.

## Gates

| Gate | Result |
| --- | --- |
| Typecheck | pass |
| Vitest | 389 pass, 10 skipped (new: the reference holds exactly its four tables, nothing personal, draws the network; an import wins) |
| Playwright, Chromium (Pixel 7), production build | 185 pass (new: a fresh install shows the reference in Library, Train and the network; it is precached for offline; stack audit and Health Score still need your dashboard) |
| Playwright, Chromium, staging build | 4 pass |
| Bundle budget | shell JS 133.4 KB gz of 150; CSS 14.8 of 15; reference content 12.4 of 30 |
| Lighthouse CI, 3 runs | assertions passed |

## Upload

`release/mi-pwa-v1.10.0-alpha.18-staging.zip` into `/staging/`, folder 1 then folder 2, once you are happy
with the list above.

## On the phone

- [ ] Settings › App version: 1.10.0-alpha.18 · staging (close every window of the app first).
- [ ] Your phone: Library › Biology still says "Text from your dashboard (…)"; Train › RFD still says "From your dashboard".
- [ ] A fresh install (another browser profile or a private window): Library › Biology shows the cycles, timeline and systems with "Reference text built into the app"; Train › RFD shows 5 protocols.
