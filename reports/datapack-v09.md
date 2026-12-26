# Data pack v09

Workbook: `MetabolicMarkers_and_SuperFoodsSupplements_v09.xlsx` (SHA-256 7e661fe2f9e68b5b…)

Result: **built** `public/data/datapack-v09.json` (SHA-256 6fa9aa8a7c92b6fd…, schema 1)

## Counts

| Section | Count |
|---|---|
| ingredients | 75 |
| verdicts | Keep 4 · Keep, fix dose 4 · Conditional 17 · Insufficient evidence 48 · Drop 2 |
| nutrients | 61 |
| categories | 32 |
| rows | 82 |
| ledger | 436 |
| ledgerQualifying | 242 |
| limits | 42 |
| watchlist | 153 |
| sources | 64 |
| notes | 71 |

## Checks

- Every formula had a calculated value; no cell showed an error.
- Stack parity: 168 totals (nutrients × core/full × with/without the NSF gate) recomputed from composition × dose; largest relative difference from Excel 0.00e+0.
- Verdicts against the ≥5 qualifying-sources rule; IDs, names, grades, tiers and NSF statuses; the JSON schema.

## Errors (0)

None.

## Warnings (0)

None.

## Changes from the previous pack

- I07 Magnesium Glycinate: doseG 1.5 → 0.5
