# Glycation pack v05

Workbook: `MetabolicMarkers_Nutrients_SuperFoods_Supplements_v05.xlsx` (SHA-256 168eefbadaae87a0…), built by `tools/build-glycation.mjs`.

## Counts

| Section | Count |
|---|---|
| stages | 6 |
| proved | 5 |
| mixed | 11 |
| methods | 170 |
| drugsLeftOut | 20 |
| tests | 19 |
| foodPrep | 183 |
| sourcing | 175 |
| organic | 36 |
| early | 18 |
| skinBands | 10 |

## Left out on purpose

- 20 drug rows of AGE Methods and Glycation Pathway section 7 (Nova, 24 December, decision 2).
- AGE Tests & Context section 6, ideas with no human AGE data.
- AGE Evidence and Early Signal Evidence rows; each method and signal keeps its PubMed IDs.
- The map's "your numbers" column, which holds the workbook's example person.

## Checks

- 8253 texts checked against the wording rules.

## Errors (0)

None.

## Warnings (12)

- Wording, pack.pathway.mixed[0].over65: a causal word ("rail, because low blood sugar causes falls. Agree them with a clin")
- Wording, pack.pathway.mixed[7].safety: a causal word ("t; do not read these links as causes.")
- Wording, pack.methods[2].over65: a causal word ("rail, because low blood sugar causes falls. Agree them with a clin")
- Wording, pack.methods[48].safety: a causal word ("Nicotine causes dependence.")
- Wording, pack.methods[52].safety: a causal word ("t; do not read these links as causes.")
- Wording, pack.methods[141].safety: a causal word ("ggers an immune reaction that causes low blood sugar; the EU food-")
- Wording, pack.methods[142].safety: a causal word ("medicines. Beta-alanine often causes harmless skin tingling at lar")
- Wording, pack.methods[151].safety: a causal word ("gh-dose zinc over a long time causes copper deficiency; too much s")
- Wording, pack.tests[4].tables[0].rows[18][2]: a causal word ("dence that acrylamide in food causes cancer in people; more resear")
- Wording, pack.tests[4].tables[0].rows[19][6]: a causal word ("//www.cancer.gov/about-cancer/causes-prevention/risk/diet/cooked-m")
- Wording, pack.sourcing[39].buy: promises an outcome (a product label claim, not an outcome) ("Named strains, count guaranteed to the expiry date")
- 20 texts mention alcohol; the screens take those parts out (appText), as for every workbook text
