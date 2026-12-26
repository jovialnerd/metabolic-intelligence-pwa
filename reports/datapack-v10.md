# Data pack v10 (schema 2)

Workbook: `MetabolicMarkers_Nutrients_SuperFoods_Supplements_v03.xlsx` (SHA-256 1c973a208e04d262…), built by `tools/build-datapack-v2.mjs`.

Result: **built** `public/data/datapack-v10.json` (SHA-256 40f11ced3d65da6f…, 1751 KB before gzip)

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
| ledgerScreened | 3220 |
| ledger | 1209 |
| ledgerQualifying | 1053 |
| limits | 42 |
| pairings | 119 |
| watchlist | 341 |
| sources | 970 |
| notes | 149 |

## Checks

- Every formula in the sheets read had a calculated value; no cell showed an error.
- Each ingredient’s 61 per-day nutrient columns in Ingredient Master equal Composition per g (its chosen preparation) × daily amount.
- Stack parity: 168 totals (nutrients × core/full × with/without the NSF gate) recomputed from composition × amount; largest relative difference from Excel 2.68e-16.
- Stack flags against stack role and NSF status; supplements’ role against verdict; every verdict but Insufficient evidence against the ≥5 counted sources rule; IDs, names, types, grades, tiers, validity and NSF statuses; the JSON schema.
- Fields left out of the phone's pack (kept in the workbook): ingredients: pairing, under18, ages, organic; category markers: evidence, reason, change, sources, lifestyle; categories: lifestyle, preparation, changes; rows: pairing, history, mechanism; ledger: countryBasis, note, form, size, yearText, pmid; pairings: sources, under18, categories; watchlist: v04Row, type, v04Role, v04Mechanism, verdict, revisitIf; sources: type, usedFor, status. The Evidence Ledger keeps the 1209 rows that pass the screen, of 3220 screened.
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

## Changes from pack v09

- Added 100 items: Food 93, Practice 3, Supplement 4.
- I02 Beta-Alanine: verdict Keep → Conditional
- I02 Beta-Alanine: grade A → B
- I02 Beta-Alanine: timing Split doses with meals to limit tingling → Split into 1-2 g doses with meals to limit tingling
- I02 Beta-Alanine: stack core → full
- I03 L-Citrulline Malate 2:1: verdict Keep → Conditional
- I03 L-Citrulline Malate 2:1: timing About 60 min before training, or daily for BP → Daily for blood pressure, or about 60 minutes before exercise
- I03 L-Citrulline Malate 2:1: stack core → full
- I04 Grape Seed Extract (GSE): verdict Insufficient evidence → Optional
- I04 Grape Seed Extract (GSE): grade C → B
- I05 Whey Protein Isolate: timing After training or with a low-protein meal; counts toward total daily protein → Any time of day
- I07 Magnesium Glycinate: timing Evening; split if stools loosen → Evening; split the dose if stools loosen
- I08 Vitamin C (Ascorbic Acid): grade C → B
- I08 Vitamin C (Ascorbic Acid): timing With an iron-containing meal; avoid large doses around training → With a meal containing plant iron
- I09 Sulforaphane (Broccoli Sprout Extract): verdict Insufficient evidence → Not supported
- I10 Beetroot Powder: verdict Keep, fix dose → Recommended food
- I10 Beetroot Powder: doseG 5 → 15
- I10 Beetroot Powder: timing 2–3 h before training; avoid antibacterial mouthwash → Daily; 2-3 hours before exercise if used for stamina. Avoid antibacterial mouthwash.
- I11 Vitamin D3 + K2 (MK-7): grade A → B
- I11 Vitamin D3 + K2 (MK-7): timing With a fat-containing meal → With a meal that contains fat
- I12 Zinc Picolinate: grade C → B
- I13 Selenium (Selenomethionine): verdict Insufficient evidence → Not supported
- I13 Selenium (Selenomethionine): grade C → B
- I14 Lutein + Zeaxanthin: verdict Insufficient evidence → Optional
- I14 Lutein + Zeaxanthin: grade C → B
- I14 Lutein + Zeaxanthin: timing With a fat-containing meal → With a meal that contains fat
- I15 Collagen Peptides (Hydrolysed, Types I/III): verdict Insufficient evidence → Optional
- I15 Collagen Peptides (Hydrolysed, Types I/III): grade C → B
- I15 Collagen Peptides (Hydrolysed, Types I/III): timing 30–60 min before tendon/joint loading, with vitamin C → For tendons, around resistance training sessions, with at least 50 mg vitamin C
- I16 Berberine: verdict Insufficient evidence → Optional
- I16 Berberine: grade C → B
- I16 Berberine: timing With meals, away from training → Split into two or three doses with meals
- I17 Curcumin (Meriva/BCM-95): grade B → A
- I18 Ashwagandha KSM-66: timing Evening or split; 8–12 weeks then a break → Evening or split; 8-12 weeks, then a break
- I19 NMN (Nicotinamide Mononucleotide): grade C → null
- I20 ALA (Alpha-Lipoic Acid): timing Before a meal, away from training → Before a meal
- I21 NAC (N-Acetyl Cysteine): timing Away from training → Split into two doses; with food if it upsets the stomach
- I23 Fenugreek Seeds Powder: verdict Conditional → Recommended food
- I23 Fenugreek Seeds Powder: grade C → B
- I24 Spirulina Powder: verdict Conditional → Recommended food
- I24 Spirulina Powder: timing Any → Any time
- I25 Chlorella Powder: verdict Conditional → Supportive food
- I25 Chlorella Powder: timing Any → Any time
- I26 CaAKG (Calcium Alpha-Ketoglutarate): grade C → null
- I27 ALCAR (Acetyl-L-Carnitine): verdict Insufficient evidence → Optional
- I28 Astaxanthin: grade C → B
- I28 Astaxanthin: timing With a fat-containing meal → With a meal that contains fat
- I29 L-Taurine: verdict Insufficient evidence → Optional
- I29 L-Taurine: grade C → B
- I29 L-Taurine: timing Any → Any time of day, taken daily
- I30 Rhodiola Rosea Extract: verdict Insufficient evidence → Optional
- I31 Rutin + Hesperidin: verdict Insufficient evidence → Optional
- I31 Rutin + Hesperidin: grade C → B
- I32 Ceylon Cinnamon Powder: verdict Conditional → Supportive food
- I33 Ubiquinol (CoQ10): timing With a fat-containing meal → With a fat-containing meal; allow 8 weeks or more
- I34 UC-II Undenatured Type II Collagen: grade C → null
- I35 Hyaluronic Acid (Oral): grade C → null
- I36 MSM (Methylsulfonylmethane): grade C → null
- I37 L-Theanine: grade C → B
- I37 L-Theanine: doseG 0.3 → 0.2
- I37 L-Theanine: timing Evening, or with caffeine → Evening, for sleep
- I38 HMB (Beta-Hydroxy-Beta-Methylbutyrate): verdict Insufficient evidence → Optional
- I38 HMB (Beta-Hydroxy-Beta-Methylbutyrate): grade C → B
- I38 HMB (Beta-Hydroxy-Beta-Methylbutyrate): timing Split with meals → Split across the day with meals
- I39 Zinc + Copper + Manganese SOD: grade C → null
- I40 Multi-Species Probiotic: grade C → B
- I41 Cocoa Flavanol Extract: verdict Insufficient evidence → Optional
- I41 Cocoa Flavanol Extract: timing With food → With food, earlier in the day
- I42 Urolithin A: grade C → null
- I43 Cocoa Powder Non-Alkalized: verdict Insufficient evidence → Supportive food
- I43 Cocoa Powder Non-Alkalized: timing null → Earlier in the day if sensitive to caffeine
- I43 Cocoa Powder Non-Alkalized: nsf Not checked → Exempt (food)
- I44 L-Arginine: verdict Insufficient evidence → Optional
- I44 L-Arginine: doseG 5 → 8
- I44 L-Arginine: timing null → Split into two or three doses across the day
- I45 Pomegranate Powder: verdict Conditional → Supportive food
- I46 Leucine: verdict Insufficient evidence → Not supported
- I46 Leucine: timing null → With a protein-containing meal
- I47 Resveratrol: verdict Insufficient evidence → Optional
- I47 Resveratrol: grade C → B
- I47 Resveratrol: timing null → No timing evidence in the trials
- I48 Pterostilbene: grade D → null
- I49 Quercetin: verdict Insufficient evidence → Optional
- I49 Quercetin: grade D → C
- I49 Quercetin: doseG 0.75 → 0.5
- I49 Quercetin: timing null → With meals
- I50 Fisetin: grade D → null
- I51 Spermidine: grade D → null
- I52 EGCG / Green Tea Extract: verdict Insufficient evidence → Optional
- I52 EGCG / Green Tea Extract: grade C → B
- I52 EGCG / Green Tea Extract: timing null → With food, never fasting: absorption is higher on an empty stomach
- I53 Moringa Powder: verdict Insufficient evidence → Supportive food
- I53 Moringa Powder: timing null → With food
- I53 Moringa Powder: nsf Not checked → Exempt (food)
- I54 Ginkgo Biloba EGb761: verdict Insufficient evidence → Optional
- I54 Ginkgo Biloba EGb761: timing null → With meals, in divided doses
- I55 L-Glutamine: verdict Insufficient evidence → Not supported
- I55 L-Glutamine: timing null → Any time
- I56 Benfotiamine: grade D → null
- I57 Rosemary Extract (rosmarinic acid): grade D → null
- I58 Glucosamine Sulfate: verdict Insufficient evidence → Not supported
- I58 Glucosamine Sulfate: timing null → Once daily with food; stop if no benefit after 6 months
- I59 Camu Camu Powder: grade C → null
- I60 Chromium Picolinate: verdict Insufficient evidence → Optional
- I60 Chromium Picolinate: grade C → B
- I60 Chromium Picolinate: timing null → With a meal
- I61 Turmeric Powder: verdict Drop → Insufficient evidence
- I61 Turmeric Powder: grade B → null
- I62 Maca Powder: grade C → null
- I62 Maca Powder: nsf Not checked → Exempt (food)
- I63 Panax Ginseng Root Powder: verdict Insufficient evidence → Optional
- I63 Panax Ginseng Root Powder: grade C → B
- I63 Panax Ginseng Root Powder: timing null → Once daily or split in two; earlier in the day if sleep suffers
- I64 Acai Powder: grade D → null
- I64 Acai Powder: nsf Not checked → Exempt (food)
- I65 Apigenin: grade D → null
- I66 Clove Powder: grade D → null
- I66 Clove Powder: nsf Not checked → Exempt (food)
- I67 PQQ (Pyrroloquinoline Quinone): grade D → null
- I68 Bilberry extract: grade D → null
- I69 Caffeine (anhydrous): grade B → A
- I69 Caffeine (anhydrous): timing 30–60 min before play; none within 8 h of bedtime → 30-60 min before exercise; avoid late afternoon and evening
- I70 Psyllium Husk: grade C → null
- I71 Glycine: grade C → null
- I72 Brazil Nuts: verdict Insufficient evidence → Supportive food
- I73 Pumpkin Seeds: grade C → null
- I74 Collagen I/III + UC-II (combination): verdict Drop → Insufficient evidence
- I74 Collagen I/III + UC-II (combination): grade D → null
- I75 Fenugreek Extract Powder: verdict Insufficient evidence → Optional
- I75 Fenugreek Extract Powder: doseG 0.6 → 1
- I75 Fenugreek Extract Powder: timing With meals → With meals, in two or three doses
- Count ingredients: 75 → 175
- Count verdicts: {"Keep":4,"Keep, fix dose":4,"Conditional":17,"Insufficient evidence":48,"Drop":2} → {"Conditional":14,"Insufficient evidence":87,"Keep, fix dose":3,"Keep":2,"Not supported":5,"Optional":22,"Recommended food":24,"Supportive food":16,"Supportive practice":2}
- Count rows: 82 → 422
- Count ledger: 436 → 1209
- Count ledgerQualifying: 242 → 1053
- Count watchlist: 153 → 341
- Count sources: 64 → 970
- Count notes: 71 → 149
