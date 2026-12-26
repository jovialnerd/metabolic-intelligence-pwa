# Foods: workbook v10, row by row

Workbook `MetabolicMarkers_and_Nutrients_v10.xlsx`, sheet "Metabolic Markers & Nutrients", SHA-256 `982921d27c3002fd…`. Data pack v09 for Daily Values, upper limits and graded ingredients. Built by `tools/build-foods.mjs` with `tools/foods-map.json`; graded by `src/markers/foods.ts`, the code the app runs.

**217 rows** (rows 3–219), **103 foods**, **32 categories** (the same 32 as the data pack).

## How each row was checked

Each row names a food, a serving in grams (the column headed "Daily Value") and a reason (column G). The app grades the reason by what it can be checked against:

- **A nutrient with an FDA Daily Value** (minerals, vitamins, protein, fibre): the share of the Daily Value in the workbook's serving. 20% or more is **high**, 10–19% a **source** (the FDA content-claim lines, 21 CFR 101.54), less a **small amount**. Daily Values are the data pack's (FDA, 21 CFR 101.9).
- **EPA + DHA, DHA or ALA** (no Daily Value): whether the serving reaches the daily amount of the EU health claim the reason points to (250 mg EPA + DHA for heart function, 2 g for triglycerides, 250 mg DHA for brain and vision, 2 g ALA for cholesterol; Regulation (EU) No 432/2012).
- **Sodium**: **low** at 140 mg or less a serving (21 CFR 101.61).
- **A human trial or an EU claim on the food itself**: fermented foods (Wastyk 2021), walnuts and blood lipids (Guasch-Ferré 2018), beetroot nitrate and blood pressure (Siervo 2013), oat beta-glucan and olive oil polyphenols (Regulation 432/2012), cocoa flavanols (EFSA 2012).
- **Laboratory reasons** (Nrf2, SIRT1, VEGF, "senolytic"…), **nutrients the workbook does not give** (folate, nitrate, beta-glucan, CoQ10, creatine, K2…) and **reasons with no source** are shown folded and not graded.
- Where the data pack grades the concentrated form for the same category (beetroot powder, Ceylon cinnamon, fish oil, Brazil nuts…), its grade is shown beside the food.
- A serving at 80% or more of an upper limit for total intake in the pack is flagged.

## Summary

| Grade | Rows |
|---|---:|
| Human trials | 6 |
| EU claim | 3 |
| High source | 63 |
| Meets the claim amount | 20 |
| Source | 17 |
| Low sodium | 4 |
| Small amount | 14 |
| Not graded | 18 |
| Not in the data | 9 |
| Lab studies | 61 |
| No source | 2 |

Rows with a data-pack grade for the same category: 20; with a data-pack verdict of insufficient evidence or drop: 18. Rows naming a nutrient the workbook does not give: 34.

## Servings at or above an upper limit

| Row | Food | Serving | Nutrient | Amount | Upper limit (pack) |
|---:|---|---:|---|---:|---:|
| 7 | Brazil nuts | 15 g | Selenium | 288 µg | 255 µg **over** |
| 99 | Beef liver | 45 g | Copper | 4.4 mg | 5 mg (80%+) |
| 164 | Beef liver | 100 g | Retinol (preformed vitamin A) | 4948 µg | 3000 µg **over** |
| 164 | Beef liver | 100 g | Copper | 9.8 mg | 5 mg **over** |
| 168 | Beef liver | 100 g | Retinol (preformed vitamin A) | 4948 µg | 3000 µg **over** |
| 168 | Beef liver | 100 g | Copper | 9.8 mg | 5 mg **over** |
| 196 | Brazil nuts | 15 g | Selenium | 288 µg | 255 µg **over** |

## Data checks

- Every row has a serving and a number in each nutrient column; no formula errors.
- The values are USDA FoodData Central (SR Legacy) values scaled to the serving. Spot checks per 100 g: pumpkin seed kernels, dried, magnesium 592 mg and zinc 7.81 mg (FDC 170556); Brazil nuts, dried, selenium 1,917 µg (FDC 170569); beef liver, raw, vitamin A 4,968 µg RAE and copper 9.755 mg. All match the workbook.
- The bioactive columns (Phytochemicals, Polyphenols, Pigments, Sterols, Polysaccharides, Antioxidants, Phenolamides, Nucleic Acids, Enzymes, Probiotic Bacteria) are not USDA values, have no stated source, and "Probiotic Bacteria" is in CFU while the rest are grams. The app does not use them.
- Same food in several rows: the per-gram values match, except as listed below.
- row 18 Pomegranates: ALA + EPA + DHA + LA 0.24 g are more than polyunsaturated fat 0.12 g
- row 48 Milk cow's whole: sugars 12.625 g are more than carbohydrate 12 g
- row 73 Walnuts: per gram differs from row 47 in vitamin_k
- row 80 Walnuts: per gram differs from row 47 in vitamin_k
- row 91 Walnuts: per gram differs from row 47 in vitamin_k
- row 106 Walnuts: per gram differs from row 47 in vitamin_k
- row 129 Oranges: per gram differs from row 17 in selenium
- row 145 Pomegranates: ALA + EPA + DHA + LA 0.24 g are more than polyunsaturated fat 0.12 g
- row 146 Garlic: per gram differs from row 44 in selenium
- row 150 Walnuts: per gram differs from row 47 in vitamin_k
- row 178 Eggs whole: per gram differs from row 138 in vitamin_b12
- row 204 Green tea brewed: essential amino acids 0.03 g are more than protein 0 g

## Notes for the workbook

- Column I is headed "Daily Value" but holds the serving in grams.
- Column headers "Monosaturated Fat" and "Polysaturated Fat" mean mono- and polyunsaturated fat.
- There is no folate column, though 8 rows give folate as their reason; nor nitrate (5 rows), beta-glucan, CoQ10, creatine, leucine, vitamin K2 or the polyphenols named in the reasons.
- Natto (row 122) has a 12 g serving; its vitamin K value is K1 only.
- Several foods appear under two spellings (Beets / Beets raw, Garlic / Garlic raw, Sardines atlantic canned in oil / Sardines canned, Yogurt plain whole milk / Yogurt whole milk, Bell peppers red / Red bell pepper, Sweet potatoes / Sweet potato, Beef lean 90% / Lean beef, Brazil nuts dried / Brazil nuts, Onions / Onions raw, Tuna / Tuna canned in water). The app shows one name for each pair.

## Row by row

### 1 Energy Metabolism

Workbook: Whole grains (oats, quinoa), fruits (bananas, dates for quick carbs).

| Row | Food | Serving | Workbook reason | Grade | Per serving | Data pack | Notes |
|---:|---|---:|---|---|---|---|---|
| 3 | Goat's milk | 245 g | Dairy · Goat's milk | High source | Calcium 328 mg (25% DV); Protein 8.7 g (17% DV) | — | Milk protein and calcium; the workbook gives no energy-metabolism reason. |
| 4 | Pumpkin seeds | 30 g | Nuts/Seeds · Zinc-rich | High source | Zinc 2.3 mg (21% DV) | — | Zinc contributes to normal macronutrient metabolism (EU claim). |
| 5 | Hemp seeds | 30 g | Nuts/Seeds · Zinc-rich | High source | Zinc 3 mg (27% DV) | — | Zinc contributes to normal macronutrient metabolism (EU claim). |
| 6 | Cashews | 30 g | Nuts/Seeds · Zinc-rich | Source | Zinc 1.7 mg (16% DV) | — | Zinc contributes to normal macronutrient metabolism (EU claim). |
| 7 | Brazil nuts | 15 g | Nuts/Seeds · Zinc-rich | Small amount | Zinc 0.61 mg (6% DV) | — | Zinc contributes to normal macronutrient metabolism (EU claim). Selenium above the 255 µg limit |
| 8 | Sunflower seeds | 30 g | Nuts/Seeds · Zinc-rich | Source | Zinc 1.5 mg (14% DV) | — | Zinc contributes to normal macronutrient metabolism (EU claim). |
| 9 | Oats | 50 g | Whole Grains · Whole grains | High source | Fibre 5.3 g (19% DV); Magnesium 89 mg (21% DV) | — | Fibre, and magnesium, which contributes to normal energy-yielding metabolism (EU claim). |
| 10 | Quinoa (dry) | 60 g | Whole Grains · Whole grains | High source | Fibre 4.2 g (15% DV); Magnesium 118 mg (28% DV) | — | Fibre, and magnesium, which contributes to normal energy-yielding metabolism (EU claim). |
| 11 | Brown rice (dry) | 60 g | Whole Grains · Whole grains | High source | Fibre 2.1 g (8% DV); Magnesium 86 mg (20% DV) | — | Fibre, and magnesium, which contributes to normal energy-yielding metabolism (EU claim). |
| 12 | Barley | 60 g | Whole Grains · Whole grains | High source | Fibre 10 g (37% DV); Magnesium 80 mg (19% DV) | — | Fibre, and magnesium, which contributes to normal energy-yielding metabolism (EU claim). |
| 13 | Millet | 60 g | Whole Grains · Whole grains | Source | Fibre 5.1 g (18% DV); Magnesium 68 mg (16% DV) | — | Fibre, and magnesium, which contributes to normal energy-yielding metabolism (EU claim). |
| 14 | Banana | 120 g | Fruits · Quick carbs | Not graded | Carbohydrate 27 g (10% DV) | — | Fast carbohydrate for training fuel. |
| 15 | Medjool dates | 40 g | Fruits · Quick carbs | Not graded | Carbohydrate 30 g (11% DV) | — | Fast carbohydrate for training fuel. |
| 16 | Apple | 182 g | Fruits · Quick carbs | Not graded | Carbohydrate 25 g (9% DV) | — | Fast carbohydrate for training fuel. |
| 17 | Orange | 130 g | Fruits · Quick carbs | Not graded | Carbohydrate 15 g (6% DV) | — | Fast carbohydrate for training fuel. |

On the page: 15 foods.

### 2 Hormonal (Endocrine)

Workbook: Fatty fish (salmon for omega-3s), nuts/seeds (zinc-rich), high-fiber foods (for GLP-1 support).

| Row | Food | Serving | Workbook reason | Grade | Per serving | Data pack | Notes |
|---:|---|---:|---|---|---|---|---|
| 18 | Pomegranate | 150 g | Fruits · Quick carbs | Not graded | Carbohydrate 28 g (10% DV) | — | Listed under hormones as quick carbohydrate; the workbook gives no hormonal reason. |
| 19 | Salmon (Atlantic) | 120 g | Fatty Fish · Omega-3s | Meets the claim amount | EPA + DHA 2.4 g | Omega-3 Fish Oil (EPA+DHA): grade C | EPA and DHA contribute to normal heart function (EU claim). claim amount: 250 mg a day in the EU heart-function claim |
| 20 | Mackerel (Atlantic) | 100 g | Fatty Fish · Omega-3s | Meets the claim amount | EPA + DHA 2.3 g | Omega-3 Fish Oil (EPA+DHA): grade C | EPA and DHA contribute to normal heart function (EU claim). claim amount: 250 mg a day in the EU heart-function claim |
| 21 | Sardines (canned in oil) | 85 g | Fatty Fish · Omega-3s | Meets the claim amount | EPA + DHA 0.83 g | Omega-3 Fish Oil (EPA+DHA): grade C | EPA and DHA contribute to normal heart function (EU claim). claim amount: 250 mg a day in the EU heart-function claim |
| 22 | Pine nuts | 28 g | Nuts/Seeds · Zinc-rich | Source | Zinc 1.8 mg (16% DV) | — | Zinc contributes to normal fertility and reproduction (EU claim). |
| 23 | Pecans | 28 g | Nuts/Seeds · Zinc-rich | Source | Zinc 1.3 mg (12% DV) | — | Zinc contributes to normal fertility and reproduction (EU claim). |
| 24 | Chia seeds | 20 g | Nuts/Seeds · Zinc-rich | Small amount | Zinc 0.92 mg (8% DV) | — | Zinc contributes to normal fertility and reproduction (EU claim). |
| 25 | Lentils | 100 g | High-fiber foods · GLP-1 support | High source | Fibre 11 g (38% DV) | — | Fibre. The workbook lists it for GLP-1; the app grades the fibre only. |
| 26 | Black beans | 100 g | High-fiber foods · GLP-1 support | High source | Fibre 16 g (55% DV) | — | Fibre. The workbook lists it for GLP-1; the app grades the fibre only. |
| 27 | Flaxseeds | 15 g | High-fiber foods · GLP-1 support | Source | Fibre 4.1 g (15% DV) | — | Fibre. The workbook lists it for GLP-1; the app grades the fibre only. |
| 28 | Broccoli | 150 g | High-fiber foods · GLP-1 support | Source | Fibre 3.9 g (14% DV) | — | Fibre. The workbook lists it for GLP-1; the app grades the fibre only. |
| 29 | Brussels sprouts | 150 g | High-fiber foods · GLP-1 support | High source | Fibre 5.7 g (20% DV) | — | Fibre. The workbook lists it for GLP-1; the app grades the fibre only. |

On the page: 12 foods.

### 3 Inflammation & Oxidative Damage

Workbook: Berries (blueberries), leafy greens (spinach), turmeric, fatty fish (for omega-3).

| Row | Food | Serving | Workbook reason | Grade | Per serving | Data pack | Notes |
|---:|---|---:|---|---|---|---|---|
| 30 | Blueberries | 150 g | Berries · Anti-inflammatory | Lab studies | — | — | Listed for plant compounds studied in the laboratory; the app grades no effect on inflammation markers. |
| 31 | Strawberries | 150 g | Berries · Anti-inflammatory | Lab studies | — | — | Listed for plant compounds studied in the laboratory; the app grades no effect on inflammation markers. |
| 32 | Raspberries | 125 g | Berries · Anti-inflammatory | Lab studies | — | — | Listed for plant compounds studied in the laboratory; the app grades no effect on inflammation markers. |
| 33 | Spinach | 150 g | Leafy Greens · Anti-inflammatory | Lab studies | — | — | Listed for plant compounds studied in the laboratory; the app grades no effect on inflammation markers. |
| 34 | Kale | 100 g | Leafy Greens · Anti-inflammatory | Lab studies | — | — | Listed for plant compounds studied in the laboratory; the app grades no effect on inflammation markers. |
| 35 | Turmeric (ground) | 3 g | Spices · Anti-inflammatory | Lab studies | — | Curcumin (Meriva/BCM-95): grade B | Listed for curcumin in laboratory studies. |
| 36 | Ginger | 5 g | Spices · Anti-inflammatory | Lab studies | — | — | Listed for plant compounds studied in the laboratory; the app grades no effect on inflammation markers. |
| 37 | Herring (Atlantic) | 100 g | Fatty Fish · Omega-3s | Meets the claim amount | EPA + DHA 1.6 g | Omega-3 Fish Oil (EPA+DHA): grade B | EPA and DHA contribute to normal heart function (EU claim). claim amount: 250 mg a day in the EU heart-function claim |
| 38 | Rainbow trout | 100 g | Fatty Fish · Omega-3s | Meets the claim amount | EPA + DHA 0.94 g | Omega-3 Fish Oil (EPA+DHA): grade B | EPA and DHA contribute to normal heart function (EU claim). claim amount: 250 mg a day in the EU heart-function claim |
| 39 | Anchovies | 50 g | Fatty Fish · Omega-3s | Meets the claim amount | EPA + DHA 0.73 g | Omega-3 Fish Oil (EPA+DHA): grade B | EPA and DHA contribute to normal heart function (EU claim). claim amount: 250 mg a day in the EU heart-function claim |

On the page: 10 foods.

### 4 Gut Microbiome

Workbook: Fermented foods (yogurt, kefir, sauerkraut), fiber-rich (apples, oats, veggies), pomegranate (for urolithin A precursors).

| Row | Food | Serving | Workbook reason | Grade | Per serving | Data pack | Notes |
|---:|---|---:|---|---|---|---|---|
| 40 | Yogurt (plain, whole milk) | 200 g | Fermented foods · Yogurt | Human trials | — | — | Fermented foods: in a 17-week trial a high-fermented-food diet raised gut-microbe diversity and lowered inflammatory markers. |
| 41 | Kefir | 200 g | Fermented foods · Kefir | Human trials | — | — | Fermented foods: in a 17-week trial a high-fermented-food diet raised gut-microbe diversity and lowered inflammatory markers. |
| 42 | Sauerkraut | 75 g | Fermented foods · Sauerkraut | Human trials | Sodium 496 mg (22% DV) | — | Fermented foods: in a 17-week trial a high-fermented-food diet raised gut-microbe diversity and lowered inflammatory markers. |
| 43 | Kimchi | 75 g | Fermented foods · Kimchi | Human trials | Sodium 374 mg (16% DV) | — | Fermented foods: in a 17-week trial a high-fermented-food diet raised gut-microbe diversity and lowered inflammatory markers. |
| 44 | Garlic | 6 g | Fiber-rich · Veggies | Small amount | Fibre 0.13 g (0% DV) | — | Fibre for the gut microbes; the app grades the fibre amount. |
| 45 | Onion | 50 g | Fiber-rich · Veggies | Small amount | Fibre 0.85 g (3% DV) | — | Fibre for the gut microbes; the app grades the fibre amount. |
| 46 | Asparagus | 100 g | Fiber-rich · Veggies | Small amount | Fibre 2.1 g (8% DV) | — | Fibre for the gut microbes; the app grades the fibre amount. |
| 47 | Walnuts | 30 g | Urolithin A precursors · Nuts | Lab studies | — | Urolithin A: insufficient evidence | Listed as a source of the compounds gut microbes turn into urolithin A. |

On the page: 8 foods.

### 5 Body Composition & Bone

Workbook: Dairy/leafy greens (calcium), lean proteins (chicken/fish), fruits/nuts/legumes (magnesium/potassium).

| Row | Food | Serving | Workbook reason | Grade | Per serving | Data pack | Notes |
|---:|---|---:|---|---|---|---|---|
| 48 | Milk (whole) | 250 g | Dairy/Leafy Greens · Calcium | High source | Calcium 283 mg (22% DV) | — | Calcium is needed for the maintenance of normal bones (EU claim). |
| 49 | Yogurt (plain, low-fat) | 200 g | Dairy/Leafy Greens · Calcium | High source | Calcium 366 mg (28% DV) | — | Calcium is needed for the maintenance of normal bones (EU claim). |
| 50 | Cheddar | 40 g | Dairy/Leafy Greens · Calcium | High source | Calcium 288 mg (22% DV) | — | Calcium is needed for the maintenance of normal bones (EU claim). |
| 51 | Collard greens | 150 g | Dairy/Leafy Greens · Calcium | High source | Calcium 348 mg (27% DV) | — | Calcium is needed for the maintenance of normal bones (EU claim). |
| 52 | Swiss chard | 150 g | Dairy/Leafy Greens · Calcium | Small amount | Calcium 77 mg (6% DV) | — | Calcium is needed for the maintenance of normal bones (EU claim). |
| 53 | Chicken breast | 150 g | Lean Proteins · Lean proteins | High source | Protein 34 g (68% DV) | — | Protein contributes to the maintenance of muscle mass and normal bones (EU claim). |
| 54 | Cod | 120 g | Lean Proteins · Lean proteins | High source | Protein 21 g (43% DV) | — | Protein contributes to the maintenance of muscle mass and normal bones (EU claim). |
| 55 | Tuna (canned in water) | 120 g | Lean Proteins · Lean proteins | High source | Protein 28 g (57% DV) | — | Protein contributes to the maintenance of muscle mass and normal bones (EU claim). |
| 56 | Turkey breast | 120 g | Lean Proteins · Lean proteins | High source | Protein 34 g (69% DV) | — | Protein contributes to the maintenance of muscle mass and normal bones (EU claim). |
| 57 | Avocado | 100 g | Fruits/Nuts/Legumes · Magnesium/Potassium | Source | Magnesium 29 mg (7% DV); Potassium 485 mg (10% DV) | — | Magnesium and potassium contribute to normal muscle function (EU claim). |
| 58 | Almonds | 30 g | Fruits/Nuts/Legumes · Magnesium/Potassium | Source | Magnesium 81 mg (19% DV); Potassium 220 mg (5% DV) | — | Magnesium and potassium contribute to normal muscle function (EU claim). |
| 59 | Kidney beans | 100 g | Fruits/Nuts/Legumes · Magnesium/Potassium | High source | Magnesium 140 mg (33% DV); Potassium 1406 mg (30% DV) | — | Magnesium and potassium contribute to normal muscle function (EU claim). |
| 60 | Soybeans | 100 g | Fruits/Nuts/Legumes · Magnesium/Potassium | High source | Magnesium 280 mg (67% DV); Potassium 1797 mg (38% DV) | — | Magnesium and potassium contribute to normal muscle function (EU claim). |

On the page: 13 foods.

### 6 Lymphatic Markers

Workbook: Anti-inflammatory foods (berries, leafy greens, cruciferous veggies, avocados for healthy fats, low-salt options, selenium-rich Brazil nuts, vitamin A-rich carrots/sweet potatoes), citrus fruits (for drainage).

| Row | Food | Serving | Workbook reason | Grade | Per serving | Data pack | Notes |
|---:|---|---:|---|---|---|---|---|
| 61 | Cauliflower | 150 g | Cruciferous veggies · Anti-inflammatory | Lab studies | — | — | Listed for plant compounds studied in the laboratory; the app grades no effect on inflammation markers. |
| 62 | Carrots | 100 g | Vitamin A-rich · Anti-inflammatory | High source | Vitamin A 835 µg (93% DV) | — | Vitamin A from beta-carotene; the anti-inflammatory reason comes from laboratory studies. |
| 63 | Sweet potato | 150 g | Vitamin A-rich · Anti-inflammatory | High source | Vitamin A 1064 µg (118% DV) | — | Vitamin A from beta-carotene; the anti-inflammatory reason comes from laboratory studies. |
| 64 | Grapefruit | 200 g | Citrus fruits · Drainage | No source | Vitamin C 69 mg (76% DV) | — | Listed for lymph drainage; the workbook gives no source, so the app does not grade it. |
| 65 | Lemon | 50 g | Citrus fruits · Drainage | No source | Vitamin C 27 mg (29% DV) | — | Listed for lymph drainage; the workbook gives no source, so the app does not grade it. |

On the page: 5 foods.

### 7 Cardiovascular Function

Workbook: Mediterranean-style (fish, nuts, veggies, low-salt, B-vitamin-rich like leafy greens/folate sources).

| Row | Food | Serving | Workbook reason | Grade | Per serving | Data pack | Notes |
|---:|---|---:|---|---|---|---|---|
| 66 | Tuna | 120 g | Mediterranean-style · Fish | Meets the claim amount | EPA + DHA 1.5 g | Omega-3 Fish Oil (EPA+DHA): grade B | EPA and DHA contribute to normal heart function (EU claim). claim amount: 250 mg a day in the EU heart-function claim |
| 67 | Almonds | 30 g | Mediterranean-style · Nuts | High source | Vitamin E 7.7 mg (51% DV); Magnesium 81 mg (19% DV) | — | Part of a Mediterranean-style pattern; vitamin E and magnesium. |
| 68 | Tomatoes | 150 g | Mediterranean-style · Veggies | Small amount | Potassium 356 mg (8% DV) | — | Potassium contributes to the maintenance of normal blood pressure (EU claim). |
| 69 | Cucumber | 200 g | Mediterranean-style · Low-salt | Low sodium | Sodium 4 mg (0% DV) | — | Very little sodium per serving. |
| 70 | Romaine lettuce | 100 g | Mediterranean-style · B-vitamin-rich | Not in the data | — | — | Listed for folate, which the workbook does not give. folate not in the workbook |

On the page: 5 foods.

### 8 Brain Health & Cognition

Workbook: Brain-boosting (fatty fish, berries, nuts/seeds for omega-3/B-vitamins, greens for folate/Mg), fiber-rich for inulin/prebiotics.

| Row | Food | Serving | Workbook reason | Grade | Per serving | Data pack | Notes |
|---:|---|---:|---|---|---|---|---|
| 71 | Salmon (Atlantic) | 120 g | Brain-boosting · Fatty fish | Meets the claim amount | DHA 1.3 g | Omega-3 Fish Oil (EPA+DHA): grade C | DHA contributes to normal brain function (EU claim). claim amount: 250 mg a day in the EU brain and vision claims |
| 72 | Blueberries | 150 g | Brain-boosting · Berries | Lab studies | — | — | Listed for berry polyphenols studied in the laboratory. |
| 73 | Walnuts | 42 g | Brain-boosting · Nuts/seeds | Not graded | ALA (plant omega-3) 3.8 g | — | Plant omega-3 (ALA). |
| 74 | Spinach | 150 g | Brain-boosting · Greens | High source | Magnesium 119 mg (28% DV) | — | Magnesium contributes to normal functioning of the nervous system (EU claim); folate is not in the workbook. folate not in the workbook |
| 75 | Chicory root | 50 g | Fiber-rich · Inulin/prebiotics | Small amount | Fibre 0.75 g (3% DV) | — | Inulin-type fibre; the workbook gives total fibre only. inulin not in the workbook |
| 76 | Jerusalem artichoke | 100 g | Fiber-rich · Inulin/prebiotics | Small amount | Fibre 1.6 g (6% DV) | — | Inulin-type fibre; the workbook gives total fibre only. inulin not in the workbook |
| 77 | Dandelion greens | 50 g | Fiber-rich · Inulin/prebiotics | Small amount | Fibre 1.8 g (6% DV) | — | Inulin-type fibre; the workbook gives total fibre only. inulin not in the workbook |

On the page: 7 foods.

### 9 Cell Homeostasis

Workbook: Anti-aging/longevity-focused (berries, greens, nuts for polyphenols/B-vits, fatty fish for omega-3, low-carb options for metabolic balance).

| Row | Food | Serving | Workbook reason | Grade | Per serving | Data pack | Notes |
|---:|---|---:|---|---|---|---|---|
| 78 | Blueberries | 150 g | Anti-aging/longevity-focused · Berries | Lab studies | — | — | Listed for berry polyphenols studied in the laboratory. |
| 79 | Kale | 100 g | Anti-aging/longevity-focused · Greens | Lab studies | — | — | Listed for plant compounds studied in the laboratory. |
| 80 | Walnuts | 42 g | Anti-aging/longevity-focused · Nuts | Lab studies | — | — | Listed for plant compounds studied in the laboratory. |
| 81 | Salmon (Atlantic) | 120 g | Anti-aging/longevity-focused · Fatty fish | Meets the claim amount | EPA + DHA 2.4 g | — | EPA and DHA contribute to normal heart function (EU claim). claim amount: 250 mg a day in the EU heart-function claim |
| 82 | Avocado | 100 g | Anti-aging/longevity-focused · Low-carb options | Not graded | Carbohydrate 8.5 g (3% DV) | — | Listed as low in carbohydrate; the workbook gives no reason tied to this category. |

On the page: 5 foods.

### 10 Cytokines & Myokines

Workbook: Anti-inflammatory plant-based (berries, greens for polyphenols).

| Row | Food | Serving | Workbook reason | Grade | Per serving | Data pack | Notes |
|---:|---|---:|---|---|---|---|---|
| 83 | Blueberries | 150 g | Anti-inflammatory plant-based · Berries | Lab studies | — | — | Listed for berry polyphenols studied in the laboratory. |
| 84 | Strawberries | 150 g | Anti-inflammatory plant-based · Berries | Lab studies | — | — | Listed for berry polyphenols studied in the laboratory. |
| 85 | Blackberries | 125 g | Anti-inflammatory plant-based · Berries | Lab studies | — | — | Listed for berry polyphenols studied in the laboratory. |
| 86 | Spinach | 150 g | Anti-inflammatory plant-based · Greens | Lab studies | — | — | Listed for plant compounds studied in the laboratory. |
| 87 | Kale | 100 g | Anti-inflammatory plant-based · Greens | Lab studies | — | — | Listed for plant compounds studied in the laboratory. |
| 88 | Rocket (arugula) | 50 g | Anti-inflammatory plant-based · Greens | Lab studies | — | — | Listed for plant compounds studied in the laboratory. |

On the page: 6 foods.

### 11 Metabolite Markers

Workbook: Veggies/nuts for amino/fatty acids.

| Row | Food | Serving | Workbook reason | Grade | Per serving | Data pack | Notes |
|---:|---|---:|---|---|---|---|---|
| 89 | Spinach | 150 g | Metabolite-Veggies/Nuts · Amino/fatty acids | Small amount | Protein 4.3 g (9% DV) | — | Protein and fats feed the amino-acid and fatty-acid profile this category measures. |
| 90 | Broccoli | 150 g | Metabolite-Veggies/Nuts · Amino/fatty acids | Small amount | Protein 4.2 g (8% DV) | — | Protein and fats feed the amino-acid and fatty-acid profile this category measures. |
| 91 | Walnuts | 42 g | Metabolite-Veggies/Nuts · Amino/fatty acids | Source | Protein 6.4 g (13% DV) | — | Protein and fats feed the amino-acid and fatty-acid profile this category measures. |
| 92 | Almonds | 30 g | Metabolite-Veggies/Nuts · Amino/fatty acids | Source | Protein 6.3 g (13% DV) | — | Protein and fats feed the amino-acid and fatty-acid profile this category measures. |
| 93 | Asparagus | 100 g | Metabolite-Veggies/Nuts · Amino/fatty acids | Small amount | Protein 2.2 g (4% DV) | — | Protein and fats feed the amino-acid and fatty-acid profile this category measures. |

On the page: 5 foods.

### 12 Micronutrient Status

Workbook: Leafy greens (spinach, Swiss chard for magnesium, iron, folate), legumes (lentils, chickpeas for iron, zinc), nuts/seeds (pumpkin seeds for zinc, magnesium), organ meats (beef liver for B12, iron).

| Row | Food | Serving | Workbook reason | Grade | Per serving | Data pack | Notes |
|---:|---|---:|---|---|---|---|---|
| 94 | Spinach | 150 g | Leafy Greens · Iron/Folate-rich | High source | Iron 4.1 mg (23% DV) | — | Iron contributes to normal formation of red blood cells (EU claim); folate is not in the workbook. folate not in the workbook |
| 95 | Swiss chard | 175 g | Leafy Greens · Iron/Folate-rich | Source | Iron 3.1 mg (18% DV) | — | Iron contributes to normal formation of red blood cells (EU claim); folate is not in the workbook. folate not in the workbook |
| 96 | Lentils | 100 g | Legumes · Iron/Zinc-rich | High source | Iron 7.5 mg (42% DV); Zinc 4.8 mg (43% DV) | — | Iron contributes to normal formation of red blood cells (EU claim). |
| 97 | Chickpeas | 164 g | Legumes · Iron/Zinc-rich | High source | Iron 7.1 mg (39% DV); Zinc 4.5 mg (41% DV) | — | Iron contributes to normal formation of red blood cells (EU claim). |
| 98 | Pumpkin seeds | 28 g | Nuts/Seeds · Magnesium/Zinc-rich | High source | Magnesium 166 mg (39% DV); Zinc 2.2 mg (20% DV) | — | Magnesium and zinc, two of the minerals this category measures. |
| 99 | Beef liver | 45 g | Organ Meats · B12/Iron-rich | High source | Vitamin B12 27 µg (1112% DV); Iron 2.2 mg (12% DV) | — | Vitamin B12 and iron contribute to normal red blood cell formation (EU claims). Copper near the 5 mg limit |
| 100 | Oysters | 85 g | Seafood · B12/Zinc-rich | High source | Vitamin B12 14 µg (567% DV); Zinc 14 mg (128% DV) | — | Vitamin B12 and zinc, two of the nutrients this category measures. |

On the page: 7 foods.

### 13 Lipids & Lipoproteins

Workbook: Fatty fish (salmon, mackerel for omega-3 triglyceride reduction), oats and legumes (soluble fiber for LDL), avocados and olive oil (monounsaturated fats for HDL), nuts (walnuts, almonds for lipid profile).

| Row | Food | Serving | Workbook reason | Grade | Per serving | Data pack | Notes |
|---:|---|---:|---|---|---|---|---|
| 101 | Salmon (Atlantic) | 120 g | Fatty Fish · Omega-3/Triglyceride | Meets the claim amount | EPA + DHA 2.4 g | Omega-3 Fish Oil (EPA+DHA): grade A | EPA and DHA contribute to the maintenance of normal blood triglycerides (EU claim). claim amount: 2 g a day in the EU triglyceride claim |
| 102 | Mackerel (Atlantic) | 100 g | Fatty Fish · Omega-3/Triglyceride | Meets the claim amount | EPA + DHA 2.3 g | Omega-3 Fish Oil (EPA+DHA): grade A | EPA and DHA contribute to the maintenance of normal blood triglycerides (EU claim). claim amount: 2 g a day in the EU triglyceride claim |
| 103 | Oats | 50 g | Soluble Fiber Foods · LDL-lowering | EU claim | Fibre 5.3 g (19% DV) | — | Oat beta-glucan contributes to normal blood cholesterol at 3 g a day (EU claim); the workbook gives total fibre, not beta-glucan. beta-glucan not in the workbook |
| 104 | Avocado | 136 g | Healthy Fats · HDL-supportive | Not graded | Monounsaturated fat 13 g | — | Monounsaturated fat; replacing saturated fat with unsaturated fat maintains normal blood cholesterol (EU claim). |
| 105 | Extra virgin olive oil | 15 g | Healthy Fats · HDL-supportive | EU claim | Monounsaturated fat 11 g | — | Olive oil polyphenols protect blood lipids from oxidative stress at 5 mg hydroxytyrosol a day (EU claim); the workbook does not give polyphenol content. olive oil polyphenols not in the workbook |
| 106 | Walnuts | 42 g | Nuts · Lipid-improving | Human trials | ALA (plant omega-3) 3.8 g | — | In 26 controlled trials (1,059 people), diets with walnuts lowered LDL and total cholesterol more than control diets. |

On the page: 6 foods.

### 14 Kidney Function

Workbook: Low-sodium vegetables (cauliflower, cabbage, bell peppers), moderate lean proteins (egg whites, chicken breast), low-potassium fruits (apples, berries), healthy fats (olive oil).

| Row | Food | Serving | Workbook reason | Grade | Per serving | Data pack | Notes |
|---:|---|---:|---|---|---|---|---|
| 107 | Cauliflower | 150 g | Low-Sodium Vegetables · Kidney-supportive | Low sodium | Sodium 45 mg (2% DV) | — | Low in sodium per serving. |
| 108 | Cabbage | 100 g | Low-Sodium Vegetables · Kidney-supportive | Low sodium | Sodium 18 mg (1% DV) | — | Low in sodium per serving. |
| 109 | Red bell pepper | 150 g | Low-Sodium Vegetables · Kidney-supportive | Low sodium | Sodium 6 mg (0% DV) | — | Low in sodium per serving. |
| 110 | Egg whites | 100 g | Lean Proteins · Moderate protein | High source | Protein 11 g (22% DV) | — | Protein from egg whites. |
| 111 | Blueberries | 80 g | Low-Potassium Fruits · Kidney-friendly | Not graded | Potassium 62 mg (1% DV) | — | Lower in potassium per serving. |
| 112 | Apple | 182 g | Low-Potassium Fruits · Kidney-friendly | Not graded | Potassium 195 mg (4% DV) | — | Lower in potassium per serving. |

On the page: 6 foods.

### 15 Liver Function

Workbook: Cruciferous vegetables (broccoli, Brussels sprouts for sulforaphane detox), antioxidant berries (blueberries, raspberries for polyphenols), fatty fish (salmon for selenium, omega-3s), leafy greens (spinach for folate), garlic (allicin for hepatoprotection).

| Row | Food | Serving | Workbook reason | Grade | Per serving | Data pack | Notes |
|---:|---|---:|---|---|---|---|---|
| 113 | Broccoli | 150 g | Cruciferous Vegetables · Detox/Sulforaphane | Lab studies | — | Sulforaphane (Broccoli Sprout Extract): insufficient evidence | Listed for sulforaphane, which the workbook does not give. sulforaphane not in the workbook |
| 114 | Brussels sprouts | 150 g | Cruciferous Vegetables · Detox/Sulforaphane | Lab studies | — | Sulforaphane (Broccoli Sprout Extract): insufficient evidence | Listed for sulforaphane, which the workbook does not give. sulforaphane not in the workbook |
| 115 | Blueberries | 100 g | Antioxidant Berries · Hepatoprotective | Lab studies | — | — | Listed for liver protection in laboratory studies. |
| 116 | Raspberries | 100 g | Antioxidant Berries · Hepatoprotective | Lab studies | — | — | Listed for liver protection in laboratory studies. |
| 117 | Garlic | 4 g | Allium Vegetables · Hepatoprotective | Lab studies | — | — | Listed for liver protection in laboratory studies. |
| 118 | Spinach | 150 g | Leafy Greens · Folate/Detox | Not in the data | — | — | Listed for folate, which the workbook does not give. folate not in the workbook |

On the page: 6 foods.

### 16 Bleeding-Risk Monitoring

Workbook: Vitamin K1-rich leafy greens (kale, spinach for prothrombin synthesis), omega-3 fatty fish (salmon, sardines for platelet health), fermented foods (natto for vitamin K2), anti-inflammatory spices (turmeric, ginger).

| Row | Food | Serving | Workbook reason | Grade | Per serving | Data pack | Notes |
|---:|---|---:|---|---|---|---|---|
| 119 | Kale | 100 g | Leafy Greens · Vitamin K1 | High source | Vitamin K 705 µg (587% DV) | — | Vitamin K contributes to normal blood clotting (EU claim). With a blood thinner, keep vitamin K intake steady and ask your clinician. |
| 120 | Spinach | 100 g | Leafy Greens · Vitamin K1 | High source | Vitamin K 483 µg (402% DV) | — | Vitamin K contributes to normal blood clotting (EU claim). With a blood thinner, keep vitamin K intake steady and ask your clinician. |
| 121 | Salmon (Atlantic) | 100 g | Fatty Fish · Omega-3/Platelet | Meets the claim amount | EPA + DHA 2 g | Omega-3 Fish Oil (EPA+DHA): grade B | EPA and DHA contribute to normal heart function (EU claim). claim amount: 250 mg a day in the EU heart-function claim |
| 122 | Natto | 12 g | Fermented Foods · Vitamin K2 | Not in the data | — | — | Listed for vitamin K2, which the workbook does not give; its vitamin K column is K1. vitamin K2 not in the workbook |
| 123 | Walnuts | 28 g | Nuts/Seeds · ALA/Anti-inflammatory | Meets the claim amount | ALA (plant omega-3) 2.5 g | — | Plant omega-3 (ALA) contributes to normal blood cholesterol (EU claim). claim amount: 2 g a day in the EU cholesterol claim |

On the page: 5 foods.

### 17 Respiratory & Acid-Base

Workbook: Magnesium-rich greens (spinach, Swiss chard for pH buffering), anti-inflammatory fatty fish (salmon, mackerel), seeds (pumpkin, chia for magnesium), whole grains (oats, quinoa), antioxidant fruits (blueberries, oranges).

| Row | Food | Serving | Workbook reason | Grade | Per serving | Data pack | Notes |
|---:|---|---:|---|---|---|---|---|
| 124 | Spinach | 200 g | Magnesium-Rich Greens · Alkalizing/pH buffer | High source | Magnesium 158 mg (38% DV); Potassium 1116 mg (24% DV) | — | Magnesium and potassium. The workbook's pH-buffering reason has no source, and the app does not grade it. |
| 125 | Swiss chard | 200 g | Magnesium-Rich Greens · Alkalizing/pH buffer | High source | Magnesium 162 mg (39% DV); Potassium 758 mg (16% DV) | — | Magnesium and potassium. The workbook's pH-buffering reason has no source, and the app does not grade it. |
| 126 | Salmon (Atlantic) | 100 g | Anti-inflammatory Fish · Omega-3/Respiratory | Meets the claim amount | EPA + DHA 2 g | — | EPA and DHA contribute to normal heart function (EU claim). claim amount: 250 mg a day in the EU heart-function claim |
| 127 | Pumpkin seeds | 35 g | Magnesium Seeds · pH regulation | High source | Magnesium 207 mg (49% DV) | — | Magnesium contributes to electrolyte balance (EU claim); the pH reason has no source. |
| 128 | Chia seeds | 20 g | Magnesium Seeds · pH regulation | Source | Magnesium 67 mg (16% DV) | — | Magnesium contributes to electrolyte balance (EU claim); the pH reason has no source. |
| 129 | Orange | 200 g | Antioxidant Fruits · Anti-inflammatory | High source | Vitamin C 106 mg (118% DV) | — | Vitamin C contributes to the protection of cells from oxidative stress (EU claim). |

On the page: 6 foods.

### 18 Hydration & Electrolytes

Workbook: Potassium-rich foods (avocados, spinach, sweet potatoes), electrolyte vegetables (celery, beets), magnesium sources (almonds, pumpkin seeds), hydrating fruits (watermelon, coconut water).

| Row | Food | Serving | Workbook reason | Grade | Per serving | Data pack | Notes |
|---:|---|---:|---|---|---|---|---|
| 130 | Sweet potato | 150 g | Potassium-Rich Vegetables · Electrolyte balance | Source | Potassium 506 mg (11% DV) | — | Potassium contributes to normal muscle function and blood pressure (EU claim). |
| 131 | Beetroot | 200 g | Potassium-Rich Vegetables · Electrolyte balance | Source | Potassium 650 mg (14% DV) | — | Potassium contributes to normal muscle function and blood pressure (EU claim). |
| 132 | Celery | 150 g | Electrolyte Vegetables · Sodium/Mineral | Not graded | Sodium 120 mg (5% DV); Potassium 390 mg (8% DV) | — | A little sodium and potassium with a lot of water. |
| 133 | Watermelon | 500 g | Hydrating Fruits · Water-rich | Not graded | Water 457 g | — | Mostly water. |
| 134 | Cucumber | 300 g | Hydrating Fruits · Water-rich | Not graded | Water 286 g | — | Mostly water. |
| 135 | Almonds | 30 g | Magnesium Sources · Electrolyte support | Source | Magnesium 81 mg (19% DV) | — | Magnesium contributes to electrolyte balance (EU claim). |

On the page: 6 foods.

### 19 Genetic & Epigenetic

Workbook: Folate-rich greens (spinach, asparagus for DNA methylation), methyl donors (eggs for choline, beets for betaine), B-vitamin legumes (lentils, chickpeas for B6/folate), cruciferous vegetables (Brussels sprouts for sulforaphane epigenetic modulation).

| Row | Food | Serving | Workbook reason | Grade | Per serving | Data pack | Notes |
|---:|---|---:|---|---|---|---|---|
| 136 | Spinach | 200 g | Folate-Rich Greens · DNA methylation | Not in the data | — | — | Listed for folate, which the workbook does not give. folate not in the workbook |
| 137 | Asparagus | 180 g | Folate-Rich Greens · DNA methylation | Not in the data | — | — | Listed for folate, which the workbook does not give. folate not in the workbook |
| 138 | Eggs | 100 g | Methyl Donors · Choline/Betaine | High source | Choline 294 mg (53% DV) | — | Choline contributes to normal homocysteine metabolism (EU claim). |
| 139 | Beetroot | 200 g | Methyl Donors · Choline/Betaine | Not in the data | — | — | Listed for betaine, which the workbook does not give. betaine not in the workbook |
| 140 | Lentils | 100 g | B-Vitamin Legumes · Folate/B6 | High source | Vitamin B6 0.54 mg (32% DV) | — | Vitamin B6 contributes to normal homocysteine metabolism (EU claim); folate is not in the workbook. folate not in the workbook |
| 141 | Brussels sprouts | 150 g | Cruciferous Vegetables · Epigenetic modulation | Lab studies | — | — | Listed for sulforaphane's effects in laboratory studies. |

On the page: 6 foods.

### 20 Tumour & Growth Factor Markers

Workbook: Cruciferous vegetables (broccoli, kale for sulforaphane anti-proliferative), antioxidant berries (blueberries for proanthocyanidins), polyphenol-rich foods (green tea EGCG, pomegranate ellagitannins), allium vegetables (garlic for allicin), tomatoes (lycopene for anti-angiogenic).

| Row | Food | Serving | Workbook reason | Grade | Per serving | Data pack | Notes |
|---:|---|---:|---|---|---|---|---|
| 142 | Broccoli | 150 g | Cruciferous Vegetables · Anti-proliferative | Lab studies | — | — | Listed for laboratory studies. |
| 143 | Kale | 100 g | Cruciferous Vegetables · Anti-proliferative | Lab studies | — | — | Listed for laboratory studies. |
| 144 | Blueberries | 100 g | Antioxidant Berries · Anti-angiogenic | Lab studies | — | — | Listed for laboratory studies. |
| 145 | Pomegranate | 150 g | Polyphenol-Rich Foods · Anti-angiogenic | Lab studies | — | — | Listed for laboratory studies. |
| 146 | Garlic | 8 g | Allium Vegetables · Anti-proliferative | Lab studies | — | — | Listed for laboratory studies. |
| 147 | Tomatoes | 150 g | Lycopene-Rich Foods · Anti-angiogenic | Lab studies | — | — | Listed for laboratory studies. |

On the page: 6 foods.

### 21 Neurotrophic Factors & Neuroplasticity

Workbook: Anthocyanin-rich berries (blueberries for proanthocyanidins and BDNF upregulation), omega-3 rich fish (salmon for DHA/EPA neurotrophic and NfL-reducing support), omega-3 rich nuts (walnuts for ALA-mediated neuroprotection), polyphenol-rich cacao (dark chocolate for epicatechin BDNF enhancement), curcumin-rich spice (turmeric for CREB-mediated BDNF activation and neurogenesis), choline-rich protein (eggs for acetylcholine synthesis and synaptic plasticity).

| Row | Food | Serving | Workbook reason | Grade | Per serving | Data pack | Notes |
|---:|---|---:|---|---|---|---|---|
| 148 | Blueberries | 150 g | Anthocyanin-Rich Berries · BDNF-Enhancing | Lab studies | — | — | Listed for BDNF effects in laboratory and early studies. |
| 149 | Salmon (Atlantic) | 120 g | Omega-3 Rich Fish · Neurotrophic Support | Meets the claim amount | DHA 1.3 g | Omega-3 Fish Oil (EPA+DHA): grade C | DHA contributes to normal brain function (EU claim). claim amount: 250 mg a day in the EU brain and vision claims |
| 150 | Walnuts | 42 g | Omega-3 Rich Nuts · Neuroprotective | Not graded | ALA (plant omega-3) 3.8 g | — | Plant omega-3 (ALA). |
| 151 | Dark chocolate (70–85%) | 25 g | Polyphenol-Rich Cacao · BDNF-Enhancing | Lab studies | — | — | Listed for BDNF effects in laboratory and early studies. |
| 152 | Turmeric (ground) | 3 g | Curcumin-Rich Spice · BDNF-Upregulating | Lab studies | — | Curcumin (Meriva/BCM-95): grade C | Listed for curcumin's effects in laboratory studies. |
| 153 | Eggs | 100 g | Choline-Rich Protein · Neuroplasticity Support | High source | Choline 294 mg (53% DV) | — | Choline; its EU claims cover lipid metabolism, liver function and homocysteine. |

On the page: 6 foods.

### 22 Neuromuscular Function

Workbook: Omega-3 rich fish (salmon for EPA/DHA motor neuron protection and endogenous creatine), magnesium-rich greens (spinach for nitrate-mediated neuromuscular support and CK regulation), choline-rich eggs (for leucine-mediated mTORC1 activation and acetylcholine synthesis), mineral-dense seeds (pumpkin seeds for zinc/copper myelin integrity and neural efficiency), creatine-rich protein (beef for creatine kinase CK-MM support and B12 nerve function), antioxidant root vegetables (sweet potato for beta-carotene and potassium neuromuscular support).

| Row | Food | Serving | Workbook reason | Grade | Per serving | Data pack | Notes |
|---:|---|---:|---|---|---|---|---|
| 154 | Salmon (Atlantic) | 120 g | Omega-3 Rich Fish · Motor Neuron Protective | Meets the claim amount | EPA + DHA 2.4 g | Omega-3 Fish Oil (EPA+DHA): grade C | EPA and DHA; the motor-neuron reason comes from laboratory studies. claim amount: 250 mg a day in the EU heart-function claim |
| 155 | Spinach | 200 g | Magnesium-Rich Greens · Neuromuscular Support | High source | Magnesium 158 mg (38% DV) | — | Magnesium contributes to normal muscle function (EU claim). nitrate not in the workbook |
| 156 | Eggs | 100 g | Choline-Rich Protein · Muscle Protein Synthesis | High source | Protein 13 g (25% DV) | — | Protein contributes to growth and maintenance of muscle mass (EU claim). |
| 157 | Pumpkin seeds | 40 g | Mineral-Dense Seeds · Neural Efficiency Support | High source | Magnesium 237 mg (56% DV); Copper 0.54 mg (60% DV); Zinc 3.1 mg (28% DV) | — | Magnesium and copper contribute to normal functioning of the nervous system (EU claims). |
| 158 | Lean beef | 120 g | Creatine-Rich Protein · Creatine Kinase Support | High source | Protein 24 g (48% DV); Vitamin B12 2.6 µg (108% DV) | — | Protein and vitamin B12; creatine is not in the workbook. creatine not in the workbook |
| 159 | Sweet potato | 150 g | Antioxidant Root Vegetables · Neuromuscular Antioxidant | High source | Vitamin A 1064 µg (118% DV); Potassium 506 mg (11% DV) | — | Vitamin A from beta-carotene, and potassium, which contributes to normal muscle function (EU claim). |

On the page: 6 foods.

### 23 Mitochondrial Function & Aerobic Capacity

Workbook: Mackerel atlantic (CoQ10-Rich), Salmon atlantic (Omega-3/CoQ10), Spinach (Mitochondrial NO), Dark chocolate 70-85% (PGC-1α Activator), Beef liver (Iron/Copper Source), Oysters (Complex IV Cofactor).

| Row | Food | Serving | Workbook reason | Grade | Per serving | Data pack | Notes |
|---:|---|---:|---|---|---|---|---|
| 160 | Mackerel (Atlantic) | 120 g | Oily Fish · CoQ10-Rich | Not in the data | EPA + DHA 2.8 g | — | Listed for CoQ10, which the workbook does not give; it does give EPA and DHA. CoQ10 not in the workbook |
| 161 | Salmon (Atlantic) | 120 g | Oily Fish · Omega-3/CoQ10 | Meets the claim amount | EPA + DHA 2.4 g | — | EPA and DHA contribute to normal heart function (EU claim); CoQ10 is not in the workbook. CoQ10 not in the workbook claim amount: 250 mg a day in the EU heart-function claim |
| 162 | Spinach | 200 g | Nitrate-Rich Greens · Mitochondrial NO | Not in the data | — | — | Listed for nitrate, which the workbook does not give. nitrate not in the workbook |
| 163 | Dark chocolate (70–85%) | 25 g | Polyphenol-Rich · PGC-1α Activator | Lab studies | — | Cocoa Flavanol Extract: insufficient evidence; Cocoa Powder Non-Alkalized: insufficient evidence | Listed for cocoa flavanols' effects in laboratory studies. |
| 164 | Beef liver | 100 g | Organ Meats · Iron/Copper Source | High source | Iron 4.9 mg (27% DV); Copper 9.8 mg (1084% DV) | — | Iron and copper contribute to normal energy-yielding metabolism (EU claims). Retinol (preformed vitamin A) above the 3000 µg limit Copper above the 5 mg limit |
| 165 | Oysters | 80 g | Mineral-Rich Shellfish · Complex IV Cofactor | High source | Copper 3.6 mg (396% DV); Zinc 13 mg (121% DV) | — | Copper contributes to normal energy-yielding metabolism (EU claim). |

On the page: 6 foods.

### 24 Tendon, Cartilage & Connective Tissue

Workbook: Kiwifruit (Prolyl Hydroxylase), Broccoli (Vitamin C/Sulfur), Beef liver (Lysyl Oxidase Cu), Bone broth gelatin (Glycine/Proline), Green peas (Lysine Substrate), Brussels sprouts (Sulfur Cross-linking).

| Row | Food | Serving | Workbook reason | Grade | Per serving | Data pack | Notes |
|---:|---|---:|---|---|---|---|---|
| 166 | Kiwifruit | 120 g | Vitamin C-Rich Fruit · Prolyl Hydroxylase | High source | Vitamin C 111 mg (124% DV) | — | Vitamin C contributes to normal collagen formation for cartilage and bones (EU claim). |
| 167 | Broccoli | 150 g | Cruciferous · Vitamin C/Sulfur | High source | Vitamin C 134 mg (149% DV) | — | Vitamin C contributes to normal collagen formation for cartilage and bones (EU claim). |
| 168 | Beef liver | 100 g | Organ Meats · Lysyl Oxidase Cu | High source | Copper 9.8 mg (1084% DV) | — | Copper contributes to the maintenance of normal connective tissues (EU claim). Retinol (preformed vitamin A) above the 3000 µg limit Copper above the 5 mg limit |
| 169 | Bone broth | 240 g | Collagen Source · Glycine/Proline | High source | Protein 12 g (24% DV) | Collagen Peptides (Hydrolysed, Types I/III): insufficient evidence; Glycine: insufficient evidence | Gelatin protein; the workbook gives no glycine value. glycine not in the workbook |
| 170 | Green peas | 150 g | Legumes · Lysine Substrate | Source | Protein 8.1 g (16% DV) | — | Plant protein; lysine is not in the workbook. lysine not in the workbook |
| 171 | Brussels sprouts | 150 g | Cruciferous · Sulfur Cross-linking | Lab studies | — | — | Listed for sulfur compounds; laboratory reasoning only. |

On the page: 6 foods.

### 25 Autonomic Function & Recovery

Workbook: Salmon atlantic (Vagal Membrane), Spinach (Parasympathetic Mg), Pumpkin seed kernels dried (Magnesium Source), Blueberries (ANS Polyphenols), Yogurt whole milk (Vagal Activator), Bananas (Potassium/Cardiac).

| Row | Food | Serving | Workbook reason | Grade | Per serving | Data pack | Notes |
|---:|---|---:|---|---|---|---|---|
| 172 | Salmon (Atlantic) | 120 g | Oily Fish · Vagal Membrane | Meets the claim amount | EPA + DHA 2.4 g | Omega-3 Fish Oil (EPA+DHA): grade B | EPA and DHA contribute to normal heart function (EU claim). claim amount: 250 mg a day in the EU heart-function claim |
| 173 | Spinach | 200 g | Mineral-Rich Greens · Parasympathetic Mg | High source | Magnesium 158 mg (38% DV) | — | Magnesium contributes to normal functioning of the nervous system (EU claim). |
| 174 | Pumpkin seeds | 30 g | Seeds · Magnesium Source | High source | Magnesium 178 mg (42% DV) | — | Magnesium contributes to normal functioning of the nervous system (EU claim). |
| 175 | Blueberries | 150 g | Berries · ANS Polyphenols | Lab studies | — | — | Listed for berry polyphenols studied in the laboratory. |
| 176 | Yogurt (plain, whole milk) | 150 g | Fermented Foods · Vagal Activator | Lab studies | — | — | Listed for gut-to-vagus signalling, studied mainly in animals. |
| 177 | Banana | 120 g | Fruits · Potassium/Cardiac | Small amount | Potassium 430 mg (9% DV) | — | Potassium contributes to the maintenance of normal blood pressure (EU claim). |

On the page: 6 foods.

### 27 Muscle Protein Synthesis & Anabolic Signalling

Workbook: Eggs whole (Leucine-Rich), Lean beef (Creatine/Leucine), Salmon atlantic (MPS Sensitizer), Oats (Insulin-mTOR), Lentils (Slow-Release AA), Broccoli (Mg/Vitamin K).

| Row | Food | Serving | Workbook reason | Grade | Per serving | Data pack | Notes |
|---:|---|---:|---|---|---|---|---|
| 178 | Eggs | 150 g | Animal Protein · Leucine-Rich | High source | Protein 19 g (38% DV) | — | Protein contributes to growth in muscle mass (EU claim); leucine is not in the workbook. leucine not in the workbook |
| 179 | Lean beef | 150 g | Animal Protein · Creatine/Leucine | High source | Protein 30 g (60% DV) | — | Protein contributes to growth in muscle mass (EU claim); creatine and leucine are not in the workbook. creatine not in the workbook leucine not in the workbook |
| 180 | Salmon (Atlantic) | 120 g | Oily Fish · MPS Sensitizer | High source | Protein 25 g (49% DV); EPA + DHA 2.4 g | Omega-3 Fish Oil (EPA+DHA): grade C | Protein, with EPA and DHA. |
| 181 | Oats | 50 g | Whole Grains · Insulin-mTOR | Not graded | Carbohydrate 33 g (12% DV) | — | Carbohydrate for the meal around training. |
| 182 | Lentils | 150 g | Legumes · Slow-Release AA | High source | Protein 39 g (77% DV); Fibre 16 g (57% DV) | — | Plant protein with fibre. |
| 183 | Broccoli | 150 g | Cruciferous · Mg/Vitamin K | High source | Vitamin K 152 µg (127% DV); Magnesium 32 mg (8% DV) | — | Vitamin K and magnesium; both contribute to normal bones (EU claims). |

On the page: 6 foods.

### 28 Glycation & Glycaemic Control

Workbook: Blueberries (AGE Inhibitor), Broccoli (Nrf2/Phase II), Spinach (Catalase Support), Ceylon cinnamon (Aldose Reductase↓), Turmeric ground (MGO Scavenger), Lentils (Low-GI/Polyphenol).

| Row | Food | Serving | Workbook reason | Grade | Per serving | Data pack | Notes |
|---:|---|---:|---|---|---|---|---|
| 184 | Blueberries | 150 g | Berries · AGE Inhibitor | Lab studies | — | — | Listed for laboratory studies of glycation. |
| 185 | Broccoli | 150 g | Cruciferous · Nrf2/Phase II | Lab studies | — | Sulforaphane (Broccoli Sprout Extract): insufficient evidence | Listed for sulforaphane's effects in laboratory studies. |
| 186 | Spinach | 200 g | Leafy Greens · Catalase Support | Lab studies | — | — | Listed for laboratory studies. |
| 187 | Ceylon cinnamon | 3 g | Spice · Aldose Reductase↓ | Lab studies | — | — | Listed for laboratory studies. |
| 188 | Turmeric (ground) | 3 g | Spice · MGO Scavenger | Lab studies | — | Turmeric Powder: drop | Listed for laboratory studies. |
| 189 | Lentils | 150 g | Legumes · Low-GI/Polyphenol | High source | Fibre 16 g (57% DV) | — | Fibre; the glycaemic index is not in the workbook. |

On the page: 6 foods.

### 29 Vascular Endothelial Function

Workbook: Beets raw (Nitrate→NO), Arugula (Nitrate-Rich), Blackberries (EPC/Arginase↓), Salmon atlantic (eNOS Membrane), Garlic raw (H2S/eNOS↑), Dark chocolate 70-85% (SIRT1/FMD↑).

| Row | Food | Serving | Workbook reason | Grade | Per serving | Data pack | Notes |
|---:|---|---:|---|---|---|---|---|
| 190 | Beetroot | 200 g | Root Vegetables · Nitrate→NO | Human trials | — | Beetroot Powder: grade B | In 16 short trials (254 adults), nitrate and beetroot juice lowered systolic blood pressure; the workbook gives no nitrate value. nitrate not in the workbook |
| 191 | Rocket (arugula) | 100 g | Leafy Greens · Nitrate-Rich | Not in the data | — | — | Listed for nitrate, which the workbook does not give. nitrate not in the workbook |
| 192 | Blackberries | 150 g | Berries · EPC/Arginase↓ | Lab studies | — | — | Listed for laboratory studies. |
| 193 | Salmon (Atlantic) | 120 g | Oily Fish · eNOS Membrane | Meets the claim amount | EPA + DHA 2.4 g | Omega-3 Fish Oil (EPA+DHA): grade B | EPA and DHA contribute to normal heart function (EU claim). claim amount: 250 mg a day in the EU heart-function claim |
| 194 | Garlic | 10 g | Allium · H2S/eNOS↑ | Lab studies | — | — | Listed for laboratory studies of garlic sulfur compounds. |
| 195 | Dark chocolate (70–85%) | 30 g | Polyphenol-Rich · SIRT1/FMD↑ | EU claim | — | Cocoa Flavanol Extract: insufficient evidence; Cocoa Powder Non-Alkalized: insufficient evidence | Cocoa flavanols help keep blood vessels elastic at 200 mg a day (EU claim); flavanols vary by bar and are not in the workbook. cocoa flavanols not in the workbook |

On the page: 6 foods.

### 30 Antioxidant Defence

Workbook: Brazil nuts (Selenium/GPx), Sardines canned (Selenium/Omega-3), Broccoli (Nrf2/SOD Inducer), Blueberries (Polyphenol/SOD), Dark chocolate 70-85% (Flavanol/Nrf2), Spinach (GSH Support).

| Row | Food | Serving | Workbook reason | Grade | Per serving | Data pack | Notes |
|---:|---|---:|---|---|---|---|---|
| 196 | Brazil nuts | 15 g | Brazil Nuts · Selenium/GPx | High source | Selenium 288 µg (523% DV) | Brazil Nuts: insufficient evidence | Selenium contributes to the protection of cells from oxidative stress (EU claim). Selenium above the 255 µg limit |
| 197 | Sardines (canned in oil) | 80 g | Oily Fish · Selenium/Omega-3 | High source | Selenium 42 µg (77% DV); EPA + DHA 0.78 g | — | Selenium contributes to the protection of cells from oxidative stress (EU claim). |
| 198 | Broccoli | 150 g | Cruciferous · Nrf2/SOD Inducer | Lab studies | — | Sulforaphane (Broccoli Sprout Extract): insufficient evidence | Listed for sulforaphane's effects in laboratory studies. |
| 199 | Blueberries | 150 g | Berries · Polyphenol/SOD | Lab studies | — | — | Listed for laboratory studies. |
| 200 | Dark chocolate (70–85%) | 25 g | Polyphenol-Rich · Flavanol/Nrf2 | Lab studies | — | Cocoa Flavanol Extract: insufficient evidence; Cocoa Powder Non-Alkalized: insufficient evidence | Listed for laboratory studies. |
| 201 | Spinach | 200 g | Leafy Greens · GSH Support | Lab studies | — | — | Listed for laboratory studies. |

On the page: 6 foods.

### 31 Cellular Senescence & SASP

Workbook: Onions raw (Quercetin Source), Strawberries (Fisetin/Senolytic), Green tea brewed (EGCG/Senomorphic), Blueberries (Anthocyanin/p16↓), Broccoli (Nrf2/SASP↓), Pomegranate juice (Punicalagin/Senomorphic).

| Row | Food | Serving | Workbook reason | Grade | Per serving | Data pack | Notes |
|---:|---|---:|---|---|---|---|---|
| 202 | Onion | 100 g | Allium · Quercetin Source | Lab studies | — | Quercetin: insufficient evidence | Listed for quercetin, which the workbook does not give. quercetin not in the workbook |
| 203 | Strawberries | 150 g | Berries · Fisetin/Senolytic | Lab studies | — | Fisetin: insufficient evidence | Listed for fisetin, which the workbook does not give. fisetin not in the workbook |
| 204 | Green tea | 300 g | Green Tea · EGCG/Senomorphic | Lab studies | — | EGCG / Green Tea Extract: insufficient evidence | Listed for EGCG. |
| 205 | Blueberries | 150 g | Berries · Anthocyanin/p16↓ | Lab studies | — | — | Listed for laboratory studies. |
| 206 | Broccoli | 150 g | Cruciferous · Nrf2/SASP↓ | Lab studies | — | Sulforaphane (Broccoli Sprout Extract): insufficient evidence | Listed for sulforaphane's effects in laboratory studies. |
| 207 | Pomegranate juice | 200 g | Pomegranate · Punicalagin/Senomorphic | Lab studies | — | — | Listed for punicalagins in laboratory studies. |

On the page: 6 foods.

### 33 Ocular & Visual Function

Workbook: Kale (Lutein/Zeaxanthin), Egg yolks (Bioavailable L+Z), Salmon atlantic (DHA/Retinal), Sweet potato (Beta-carotene/Retinol), Red bell pepper (Vitamin C/Carotenoid), Spinach (Lutein Dense).

| Row | Food | Serving | Workbook reason | Grade | Per serving | Data pack | Notes |
|---:|---|---:|---|---|---|---|---|
| 208 | Kale | 100 g | Leafy Greens · Lutein/Zeaxanthin | Not graded | Lutein + zeaxanthin 40 mg | — | Lutein and zeaxanthin, the yellow pigments of the macula; they have no Daily Value. |
| 209 | Egg yolks | 50 g | Eggs · Bioavailable L+Z | Not graded | Lutein + zeaxanthin 0.55 mg | — | Lutein and zeaxanthin in a fatty food; they have no Daily Value. |
| 210 | Salmon (Atlantic) | 120 g | Oily Fish · DHA/Retinal | Meets the claim amount | DHA 1.3 g | Omega-3 Fish Oil (EPA+DHA): grade C | DHA contributes to the maintenance of normal vision (EU claim). claim amount: 250 mg a day in the EU brain and vision claims |
| 211 | Sweet potato | 150 g | Root Vegetables · Beta-carotene/Retinol | High source | Vitamin A 1064 µg (118% DV) | — | Vitamin A contributes to the maintenance of normal vision (EU claim). |
| 212 | Red bell pepper | 150 g | Bell Peppers · Vitamin C/Carotenoid | High source | Vitamin C 192 mg (213% DV); Vitamin A 236 µg (26% DV) | — | Vitamin C and vitamin A; vitamin A contributes to normal vision (EU claim). |
| 213 | Spinach | 200 g | Leafy Greens · Lutein Dense | Not graded | Lutein + zeaxanthin 24 mg | — | Lutein and zeaxanthin, the yellow pigments of the macula; they have no Daily Value. |

On the page: 6 foods.

### 35 Angiogenesis & Capillary Density

Workbook: Beets raw (Nitrate/VEGF), Spinach (Nitrate/HIF-1α), Blueberries (Angiogenic Cells), Dark chocolate 70-85% (eNOS/VEGF), Red grapes (Resveratrol/PI3K), Turmeric ground (HIF-1α/VEGF).

| Row | Food | Serving | Workbook reason | Grade | Per serving | Data pack | Notes |
|---:|---|---:|---|---|---|---|---|
| 214 | Beetroot | 200 g | Root Vegetables · Nitrate/VEGF | Lab studies | — | — | Listed for nitrate and blood-vessel growth in laboratory studies. nitrate not in the workbook |
| 215 | Spinach | 200 g | Leafy Greens · Nitrate/HIF-1α | Lab studies | — | — | Listed for nitrate and blood-vessel growth in laboratory studies. nitrate not in the workbook |
| 216 | Blueberries | 150 g | Berries · Angiogenic Cells | Lab studies | — | — | Listed for laboratory studies. |
| 217 | Dark chocolate (70–85%) | 30 g | Polyphenol-Rich · eNOS/VEGF | Lab studies | — | Cocoa Flavanol Extract: insufficient evidence; Cocoa Powder Non-Alkalized: insufficient evidence | Listed for laboratory studies. |
| 218 | Red grapes | 150 g | Fruits · Resveratrol/PI3K | Lab studies | — | Resveratrol: insufficient evidence | Listed for resveratrol, which the workbook does not give. resveratrol not in the workbook |
| 219 | Turmeric (ground) | 3 g | Spice · HIF-1α/VEGF | Lab studies | — | Turmeric Powder: drop | Listed for laboratory studies. |

On the page: 6 foods.

## Sources

- FDA 21 CFR 101.9: [FDA Daily Values, 21 CFR 101.9](https://www.ecfr.gov/current/title-21/chapter-I/subchapter-B/part-101/subpart-A/section-101.9)
- FDA 21 CFR 101.54: [FDA nutrient content claims (high, good source), 21 CFR 101.54](https://www.ecfr.gov/current/title-21/chapter-I/subchapter-B/part-101/subpart-D/section-101.54)
- FDA 21 CFR 101.61: [FDA 'low sodium': 140 mg or less per serving, 21 CFR 101.61](https://www.ecfr.gov/current/title-21/chapter-I/subchapter-B/part-101/subpart-D/section-101.61)
- EU 432/2012: [EU list of permitted health claims, Regulation (EU) No 432/2012 (consolidated)](https://eur-lex.europa.eu/eli/reg/2012/432)
- EFSA 2012: [EFSA 2012: 200 mg cocoa flavanols a day maintain endothelium-dependent vasodilation](https://doi.org/10.2903/j.efsa.2012.2809)
- Wastyk 2021: [Wastyk 2021, Cell: fermented-food diet, 17 weeks, 18 adults per arm](https://doi.org/10.1016/j.cell.2021.06.019)
- Guasch-Ferré 2018: [Guasch-Ferré 2018, AJCN: 26 walnut trials, 1,059 people](https://doi.org/10.1093/ajcn/nqy091)
- Siervo 2013: [Siervo 2013, J Nutr: 16 nitrate and beetroot-juice trials, 254 adults](https://doi.org/10.3945/jn.112.170233)
