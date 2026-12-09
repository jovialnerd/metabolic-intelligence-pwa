# Data pack v08

Workbook: `MetabolicMarkers_and_SuperFoodsSupplements_v08.xlsx` (SHA-256 310bbc5fa8e793fd…)

Result: **built** `public/data/datapack-v08.json` (SHA-256 397383943960a599…, schema 1)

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
- Stack parity: 168 totals (nutrients × core/full × with/without the NSF gate) recomputed from composition × dose; largest relative difference from Excel 2.22e-16.
- Verdicts against the ≥5 qualifying-sources rule; IDs, names, grades, tiers and NSF statuses; the JSON schema.

## Errors (0)

None.

## Warnings (1)

- Change Log says 432 sources screened; the Evidence Ledger has 436 rows

## Changes from the previous pack

First data pack: nothing to compare with.
