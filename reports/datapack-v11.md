# Data pack v11 (schema 2)

Workbook: `MetabolicMarkers_Nutrients_SuperFoods_Supplements_v05.xlsx` (SHA-256 168eefbadaae87a0…), built by `tools/build-datapack-v2.mjs`.

Result: **built** `public/data/datapack-v11.json` (SHA-256 6e20026827134fcc…, 1794 KB before gzip)

## Counts

| Section | Count |
|---|---|
| ingredients | 175 |
| types | Food powder 13 · Food 95 · Practice 3 · Supplement 64 |
| verdicts | Conditional 14 · Insufficient evidence 87 · Keep, fix dose 3 · Keep 2 · Not supported 5 · Optional 22 · Recommended food 24 · Supportive food 16 · Supportive practice 2 |
| roles | Core 6 · Full 19 · None 150 |
| nutrients | 61 |
| preparations | 243 |
| categories | 32 |
| markers | 368 |
| markersRemoved | 13 |
| validity | Established 84 · Not recommended 21 · Research only 140 · Useful with limits 123 |
| rows | 422 |
| rowsByType | Food powder 44 · Food 132 · Practice 6 · Supplement 240 |
| ledgerScreened | 3221 |
| ledger | 1204 |
| ledgerQualifying | 1045 |
| limits | 42 |
| pairings | 119 |
| watchlist | 341 |
| sources | 1001 |
| notes | 176 |

## Checks

- Every formula in the sheets read had a calculated value; no cell showed an error.
- Each ingredient’s 61 per-day nutrient columns in Ingredient Master equal Composition per g (its chosen preparation) × daily amount.
- Stack parity: 168 totals (nutrients × core/full × with/without the NSF gate) recomputed from composition × amount; largest relative difference from Excel 2.68e-16.
- Stack flags against stack role and NSF status; supplements’ role against verdict; every verdict but Insufficient evidence against the ≥5 counted sources rule; IDs, names, types, grades, tiers, validity and NSF statuses; the JSON schema.
- Fields left out of the phone's pack (kept in the workbook): ingredients: pairing, under18, ages, organic; category markers: evidence, reason, change, sources, lifestyle; categories: lifestyle, preparation, changes; rows: pairing, history, mechanism; ledger: countryBasis, note, form, size, yearText, pmid; pairings: sources, under18, categories; watchlist: v04Row, type, v04Role, v04Mechanism, verdict, revisitIf; sources: type, usedFor, status. The Evidence Ledger keeps the 1204 rows that pass the screen, of 3221 screened.
- Not carried into the pack: Food Preparation (183 rows), Sourcing & Contaminants, Organic vs Conventional and the other preparations’ composition rows. The graded rows carry each item’s assumed preparation and main sourcing risk.

## Notes (6)

- I10 Beetroot Powder (Food powder, Recommended food) is in the core stack by the workbook's role column
- I23 Fenugreek Seeds Powder (Food powder, Recommended food) is in the full stack by the workbook's role column
- I24 Spirulina Powder (Food powder, Recommended food) is in the full stack by the workbook's role column
- I25 Chlorella Powder (Food powder, Supportive food) is in the full stack by the workbook's role column
- I32 Ceylon Cinnamon Powder (Food powder, Supportive food) is in the full stack by the workbook's role column
- I45 Pomegranate Powder (Food powder, Supportive food) is in the full stack by the workbook's role column

## Errors (0)

None.

## Warnings (0)

None.

## Changes from pack v10

- Added 0 items: .
- Count ledgerScreened: 3220 → 3221
- Count ledger: 1209 → 1204
- Count ledgerQualifying: 1053 → 1045
- Count sources: 970 → 1001
- Count notes: 149 → 176
