import type { MetricDef } from './registry';

/**
 * Lab, DEXA and usual-diet metrics.
 *
 * Canonical units are the SI units Canadian labs (LifeLabs) report; the conventional
 * US units are accepted and converted. Molar conversions follow the SI tables in
 * Young DS. Implementation of SI units for clinical laboratory data. Ann Intern Med
 * 1987;106(1):114-129. doi:10.7326/0003-4819-106-1-114 — factor = 10 / molar mass
 * (g/mol) × 1000 for mg/dL → µmol/L, with the molar mass named on each line.
 *
 * Two conversions are not molar:
 * - HbA1c IFCC (mmol/mol) → NGSP (%): % = 0.09148 × IFCC + 2.152, the master equation in
 *   Hoelzel W et al. Clin Chem 2004;50(1):166-174. doi:10.1373/clinchem.2003.024802
 * - Insulin µIU/mL → pmol/L: × 6.00, Vølund A. Am J Clin Nutr 1993;58(5):714-715.
 *   doi:10.1093/ajcn/58.5.714
 *
 * Lp(a) is not converted: mg/dL and nmol/L measure different things (mass vs particle
 * count) and the ratio depends on the assay, so each unit is its own metric.
 */

type Def = MetricDef;
const R = 'R' as const;
const S = 'S' as const;
const F = 'F' as const;

/** mg/dL of a substance with molar mass `m` (g/mol) → µmol/L. */
const mgdlToUmol = (m: number) => 10_000 / m;
/** mg/dL → mmol/L. */
const mgdlToMmol = (m: number) => 10 / m;

export const LAB_DEFS: Def[] = [
  // PhenoAge inputs not covered elsewhere
  { id: 'albumin', label: 'Albumin', unit: 'g/L', units: { 'g/dL': 10 }, range: [15, 60], tier: R, category: 15, group: 'PhenoAge', decimals: 0, list: true, aliases: ['alb', 'albumin_gl'] },
  { id: 'alp', label: 'ALP (alkaline phosphatase)', unit: 'U/L', units: { 'IU/L': 1 }, range: [10, 1000], tier: R, category: 15, group: 'PhenoAge', decimals: 0, list: true, aliases: ['alkaline_phosphatase', 'alk_phos'] },
  { id: 'mcv', label: 'MCV', unit: 'fL', range: [50, 130], tier: R, group: 'PhenoAge', decimals: 1, list: true, aliases: ['mean_cell_volume'] },
  { id: 'rdw', label: 'RDW (RDW-CV)', unit: '%', range: [8, 30], tier: R, group: 'PhenoAge', decimals: 1, list: true, aliases: ['rdw_cv'] },
  // CRP mg/dL → mg/L: × 10 (unit definition).
  { id: 'crp', label: 'hs-CRP', unit: 'mg/L', units: { 'mg/dL': 10 }, range: [0.01, 300], tier: R, category: 3, group: 'PhenoAge', decimals: 2, list: true, aliases: ['hs_crp', 'hscrp', 'c_reactive_protein'] },
  // Glucose: molar mass 180.16 g/mol.
  { id: 'glucose', label: 'Fasting glucose', unit: 'mmol/L', units: { 'mg/dL': mgdlToMmol(180.16) }, range: [1.5, 35], tier: R, category: 1, group: 'Glucose', decimals: 1, list: true, aliases: ['fasting_glucose', 'glucose_fasting'] },
  { id: 'hba1c', label: 'HbA1c', unit: '%', affine: { 'mmol/mol': [0.09148, 2.152] }, range: [3, 18], tier: R, category: 28, group: 'Glucose', decimals: 1, list: true, aliases: ['a1c', 'glycated_haemoglobin', 'glycated_hemoglobin'] },
  { id: 'insulin', label: 'Fasting insulin', unit: 'pmol/L', units: { 'µIU/mL': 6, 'uIU/mL': 6, 'mU/L': 6 }, range: [5, 3000], tier: R, category: 1, group: 'Glucose', decimals: 0, list: true, aliases: ['fasting_insulin'] },
  // Kidney. Creatinine 113.12 g/mol; uric acid 168.11 g/mol; urea from BUN: 2 N per urea, 28.014 g/mol of N.
  { id: 'creatinine', label: 'Creatinine', unit: 'µmol/L', units: { 'mg/dL': mgdlToUmol(113.12), 'umol/L': 1 }, range: [20, 1500], tier: R, category: 14, group: 'Kidney', decimals: 0, list: true },
  { id: 'egfr', label: 'eGFR (creatinine)', unit: 'mL/min/1.73m²', units: { 'mL/min': 1, 'mL/min/1.73m2': 1 }, range: [5, 200], tier: R, category: 14, group: 'Kidney', decimals: 0, list: true, aliases: ['egfr_creatinine'] },
  { id: 'cystatin_c', label: 'Cystatin C', unit: 'mg/L', range: [0.3, 8], tier: R, category: 14, group: 'Kidney', decimals: 2, list: true, aliases: ['cystatin'] },
  { id: 'urea', label: 'Urea (BUN)', unit: 'mmol/L', units: { 'mg/dL BUN': mgdlToMmol(28.014), 'mg/dL': mgdlToMmol(28.014) }, range: [0.5, 60], tier: R, category: 14, group: 'Kidney', decimals: 1, list: true, aliases: ['bun', 'blood_urea_nitrogen'] },
  { id: 'uric_acid', label: 'Uric acid', unit: 'µmol/L', units: { 'mg/dL': mgdlToUmol(168.11), 'umol/L': 1 }, range: [50, 1000], tier: R, category: 11, group: 'Kidney', decimals: 0, list: true, aliases: ['urate'] },
  // Lipids. Cholesterol 386.65 g/mol; triglycerides as triolein 885.7 g/mol; ApoB mg/dL → g/L × 0.01.
  { id: 'total_cholesterol', label: 'Total cholesterol', unit: 'mmol/L', units: { 'mg/dL': mgdlToMmol(386.65) }, range: [1, 20], tier: R, category: 13, group: 'Lipids', decimals: 2, list: true, aliases: ['tchol', 'cholesterol', 'tc'] },
  { id: 'ldl', label: 'LDL-C', unit: 'mmol/L', units: { 'mg/dL': mgdlToMmol(386.65) }, range: [0.2, 15], tier: R, category: 13, group: 'Lipids', decimals: 2, list: true, aliases: ['ldl_c', 'ldl_cholesterol'] },
  { id: 'hdl', label: 'HDL-C', unit: 'mmol/L', units: { 'mg/dL': mgdlToMmol(386.65) }, range: [0.2, 5], tier: R, category: 13, group: 'Lipids', decimals: 2, list: true, aliases: ['hdl_c', 'hdl_cholesterol'] },
  { id: 'non_hdl', label: 'Non-HDL-C', unit: 'mmol/L', units: { 'mg/dL': mgdlToMmol(386.65) }, range: [0.2, 15], tier: R, category: 13, group: 'Lipids', decimals: 2, list: true, aliases: ['non_hdl_c'] },
  { id: 'triglycerides', label: 'Triglycerides', unit: 'mmol/L', units: { 'mg/dL': mgdlToMmol(885.7) }, range: [0.1, 50], tier: R, category: 13, group: 'Lipids', decimals: 2, list: true, aliases: ['tg', 'trig'] },
  { id: 'apob', label: 'ApoB', unit: 'g/L', units: { 'mg/dL': 0.01 }, range: [0.2, 3], tier: R, category: 13, group: 'Lipids', decimals: 2, list: true, aliases: ['apolipoprotein_b'] },
  { id: 'lpa_nmol', label: 'Lp(a)', unit: 'nmol/L', range: [0, 1000], tier: R, category: 13, group: 'Lipids', decimals: 0, list: true },
  { id: 'lpa_mgdl', label: 'Lp(a), mass', unit: 'mg/dL', range: [0, 400], tier: R, category: 13, group: 'Lipids', decimals: 0, list: true },
  // Liver
  { id: 'alt', label: 'ALT', unit: 'U/L', units: { 'IU/L': 1 }, range: [2, 2000], tier: R, category: 15, group: 'Liver', decimals: 0, list: true },
  { id: 'ast', label: 'AST', unit: 'U/L', units: { 'IU/L': 1 }, range: [2, 2000], tier: R, category: 15, group: 'Liver', decimals: 0, list: true },
  { id: 'ggt', label: 'GGT', unit: 'U/L', units: { 'IU/L': 1 }, range: [2, 2000], tier: R, category: 15, group: 'Liver', decimals: 0, list: true },
  // Blood count
  { id: 'wbc', label: 'White blood cells', unit: '10⁹/L', units: { '10^9/L': 1, 'x10^9/L': 1, '10^3/uL': 1, '10³/µL': 1 }, range: [0.5, 100], tier: R, group: 'Blood', decimals: 1, list: true, aliases: ['white_blood_cells', 'leukocytes'] },
  { id: 'lymphocyte_pct', label: 'Lymphocytes', unit: '%', range: [1, 90], tier: R, group: 'Blood', decimals: 1, list: true, aliases: ['lymph_pct', 'lymphocytes_pct'] },
  { id: 'lymphocytes_abs', label: 'Lymphocytes, count', unit: '10⁹/L', units: { '10^9/L': 1, 'x10^9/L': 1, '10^3/uL': 1, '10³/µL': 1 }, range: [0.1, 50], tier: R, group: 'Blood', decimals: 2, list: true, aliases: ['lymph', 'lymphocytes'] },
  { id: 'hemoglobin', label: 'Hemoglobin', unit: 'g/L', units: { 'g/dL': 10 }, range: [40, 220], tier: R, group: 'Blood', decimals: 0, list: true, aliases: ['hgb', 'haemoglobin', 'hb'] },
  { id: 'rbc', label: 'Red blood cells', unit: '10¹²/L', units: { '10^12/L': 1, 'x10^12/L': 1, '10^6/uL': 1 }, range: [1.5, 8], tier: R, group: 'Blood', decimals: 2, list: true },
  { id: 'platelets', label: 'Platelets', unit: '10⁹/L', units: { '10^9/L': 1, 'x10^9/L': 1, '10^3/uL': 1 }, range: [10, 1500], tier: R, category: 16, group: 'Blood', decimals: 0, list: true, aliases: ['plt'] },
  // Hormones. Testosterone 288.42 g/mol; free T4 776.87 g/mol.
  { id: 'testosterone', label: 'Total testosterone', unit: 'nmol/L', units: { 'ng/dL': 10 / 288.42 }, range: [0.1, 80], tier: R, category: 2, group: 'Hormones', decimals: 1, list: true, aliases: ['testo', 'total_testosterone'] },
  { id: 'free_testosterone', label: 'Free testosterone', unit: 'pmol/L', units: { 'pg/mL': 1000 / 288.42 }, range: [1, 2000], tier: R, category: 2, group: 'Hormones', decimals: 0, list: true, aliases: ['free_t'] },
  { id: 'bioavailable_testosterone', label: 'Bioavailable testosterone', unit: 'nmol/L', units: { 'ng/dL': 10 / 288.42 }, range: [0.1, 40], tier: R, category: 2, group: 'Hormones', decimals: 1, list: true, aliases: ['bio_t'] },
  { id: 'shbg', label: 'SHBG', unit: 'nmol/L', range: [2, 250], tier: R, category: 2, group: 'Hormones', decimals: 0, list: true },
  { id: 'tsh', label: 'TSH', unit: 'mU/L', units: { 'mIU/L': 1, 'µIU/mL': 1, 'uIU/mL': 1 }, range: [0.005, 100], tier: R, category: 2, group: 'Hormones', decimals: 2, list: true },
  { id: 'free_t4', label: 'Free T4', unit: 'pmol/L', units: { 'ng/dL': 10_000 / 776.87 }, range: [2, 100], tier: R, category: 2, group: 'Hormones', decimals: 1, list: true, aliases: ['ft4'] },
  { id: 'psa', label: 'PSA', unit: 'µg/L', units: { 'ng/mL': 1, 'ug/L': 1 }, range: [0, 200], tier: R, category: 20, group: 'Hormones', decimals: 2, list: true },
  // Vitamins and minerals. 25(OH)D 400.64 g/mol; cobalamin 1355.37 g/mol.
  { id: 'vitamin_d_25oh', label: '25(OH)D', unit: 'nmol/L', units: { 'ng/mL': 1000 / 400.64 }, range: [5, 500], tier: R, category: 12, group: 'Vitamins', decimals: 1, list: true, aliases: ['vitamin_d', '25ohd', '25_oh_vitamin_d', 'vitd'] },
  { id: 'b12', label: 'Vitamin B12', unit: 'pmol/L', units: { 'pg/mL': 1000 / 1355.37 }, range: [30, 2000], tier: R, category: 12, group: 'Vitamins', decimals: 0, list: true, aliases: ['vitamin_b12', 'cobalamin'] },
  { id: 'ferritin', label: 'Ferritin', unit: 'µg/L', units: { 'ng/mL': 1, 'ug/L': 1 }, range: [2, 5000], tier: R, category: 12, group: 'Vitamins', decimals: 0, list: true },
  { id: 'omega3_index', label: 'Omega-3 Index', unit: '%', range: [1, 20], tier: S, category: 11, group: 'Vitamins', decimals: 1, list: true, aliases: ['omega_3_index'] },
  // 1.10.0-alpha.29: the routine and specialty tests the Metabolism categories list (Micronutrient Status, Hydration,
  // Bleeding-Risk Monitoring, Hormonal, Genetic & Epigenetic). Molar masses: folic acid 441.40 g/mol; homocysteine
  // 135.18 g/mol; zinc 65.38 g/mol; IGF-1 (mature peptide, 70 amino acids) 7,649 g/mol. Sodium and potassium are
  // monovalent, so mEq/L = mmol/L.
  { id: 'folate', label: 'Folate (serum)', unit: 'nmol/L', units: { 'ng/mL': 1000 / 441.4, 'µg/L': 1000 / 441.4, 'ug/L': 1000 / 441.4 }, range: [1, 150], tier: R, category: 12, group: 'Vitamins', decimals: 1, list: true, aliases: ['serum_folate', 'folic_acid'] },
  { id: 'homocysteine', label: 'Homocysteine', unit: 'µmol/L', units: { 'umol/L': 1, 'mg/L': 1000 / 135.18 }, range: [1, 200], tier: R, category: 12, group: 'Vitamins', decimals: 1, list: true, aliases: ['hcy', 'total_homocysteine'] },
  { id: 'zinc_plasma', label: 'Zinc (plasma)', unit: 'µmol/L', units: { 'umol/L': 1, 'µg/dL': 10 / 65.38, 'ug/dL': 10 / 65.38 }, range: [2, 50], tier: R, category: 12, group: 'Vitamins', decimals: 1, list: true, aliases: ['zinc', 'serum_zinc', 'plasma_zinc'] },
  { id: 'transferrin_sat', label: 'Transferrin saturation', unit: '%', range: [1, 100], tier: R, category: 12, group: 'Vitamins', decimals: 0, list: true, aliases: ['tsat', 'iron_saturation', 'transferrin_saturation'] },
  { id: 'sodium', label: 'Sodium', unit: 'mmol/L', units: { 'mEq/L': 1 }, range: [100, 180], tier: R, category: 18, group: 'Electrolytes', decimals: 0, list: true, aliases: ['na', 'serum_sodium'] },
  { id: 'potassium', label: 'Potassium', unit: 'mmol/L', units: { 'mEq/L': 1 }, range: [1.5, 9], tier: R, category: 18, group: 'Electrolytes', decimals: 1, list: true, aliases: ['k', 'serum_potassium'] },
  { id: 'inr', label: 'PT/INR', unit: 'INR', range: [0.5, 10], tier: R, category: 16, group: 'Blood', decimals: 1, list: true, aliases: ['pt_inr', 'international_normalized_ratio'] },
  { id: 'igf1', label: 'IGF-1', unit: 'nmol/L', units: { 'ng/mL': 1 / 7.649, 'µg/L': 1 / 7.649, 'ug/L': 1 / 7.649 }, range: [1, 150], tier: R, category: 2, group: 'Hormones', decimals: 1, list: true, aliases: ['igf_1', 'somatomedin_c'] },
  // Epigenetic clocks are a specialty test: DunedinPACE is years of biological ageing per calendar year (1.0 is the
  // average pace); GrimAge2 is reported as an age in years.
  { id: 'dunedinpace', label: 'DunedinPACE', unit: 'y/y', range: [0.4, 2], tier: S, category: 19, group: 'Ageing tests', decimals: 2, list: true, aliases: ['dunedin_pace', 'pace_of_aging'] },
  { id: 'grimage2', label: 'GrimAge2', unit: 'y', range: [15, 120], tier: S, category: 19, group: 'Ageing tests', decimals: 1, list: true, aliases: ['grimage', 'grim_age'] },
  // 1.10.0-alpha.57: a marker for each of the seven categories that had none (4, 9, 10, 17, 30, 31, 33). The extra units
  // are the same quantity under another name, not conversions: 1 pg/mL = 1 ng/L, 1 µg/g = 1 mg/kg, 1 µM = 1 µmol/L,
  // and bicarbonate is monovalent, so mEq/L = mmol/L.
  // Gut Microbiome (4): faecal calprotectin, a routine stool test of inflammation in the gut.
  { id: 'calprotectin', label: 'Faecal calprotectin', unit: 'µg/g', units: { 'mg/kg': 1, 'ug/g': 1 }, range: [0, 6000], tier: R, category: 4, group: 'Gut', decimals: 0, list: true, aliases: ['fecal_calprotectin', 'faecal_calprotectin'] },
  // Respiratory & Acid-Base (17): venous bicarbonate, on a routine electrolyte panel.
  { id: 'bicarbonate', label: 'Bicarbonate (venous)', unit: 'mmol/L', units: { 'mEq/L': 1 }, range: [5, 50], tier: R, category: 17, group: 'Electrolytes', decimals: 0, list: true, aliases: ['hco3', 'bicarb', 'total_co2'] },
  // Ocular & Visual Function (33): eye pressure from an eye check.
  { id: 'iop', label: 'Eye pressure (IOP)', unit: 'mmHg', range: [3, 70], tier: R, category: 33, group: 'Eyes', decimals: 0, list: true, aliases: ['intraocular_pressure'] },
  // Specialty tests: Cytokines & Myokines (10, also Inflammation 3 and the SASP 31), Cellular Senescence & SASP (31),
  // Cell Homeostasis (9), Antioxidant Defence (30).
  { id: 'il6', label: 'IL-6', unit: 'pg/mL', units: { 'ng/L': 1 }, range: [0, 1000], tier: S, category: 10, group: 'Ageing tests', decimals: 1, list: true, aliases: ['interleukin_6', 'il_6'] },
  { id: 'gdf15', label: 'GDF-15', unit: 'pg/mL', units: { 'ng/L': 1 }, range: [50, 20000], tier: S, category: 31, group: 'Ageing tests', decimals: 0, list: true, aliases: ['gdf_15'] },
  { id: 'nad_blood', label: 'NAD+ (whole blood)', unit: 'µmol/L', units: { 'µM': 1, uM: 1, 'umol/L': 1 }, range: [1, 150], tier: S, category: 9, group: 'Ageing tests', decimals: 1, list: true, aliases: ['nad', 'nad_plus', 'whole_blood_nad'] },
  { id: 'gsh_gssg', label: 'GSH:GSSG ratio (whole blood)', unit: 'ratio', range: [0.5, 1000], tier: S, category: 30, group: 'Ageing tests', decimals: 0, list: true, aliases: ['gsh_gssg_ratio', 'glutathione_ratio'] }
];

/** DEXA (copied from the clinic report). ALMI is derived from ALM and height, not stored. */
export const DEXA_DEFS: Def[] = [
  { id: 'dexa_bmd_spine', label: 'BMD, lumbar spine', unit: 'g/cm²', units: { 'g/cm2': 1 }, range: [0.3, 2.5], tier: S, category: 5, group: 'DEXA', decimals: 3, list: true },
  { id: 'dexa_bmd_hip', label: 'BMD, total hip', unit: 'g/cm²', units: { 'g/cm2': 1 }, range: [0.3, 2.5], tier: S, category: 5, group: 'DEXA', decimals: 3, list: true },
  { id: 'dexa_t_score', label: 'T-score (spine)', unit: 'SD', range: [-6, 6], tier: S, category: 5, group: 'DEXA', decimals: 1, list: true },
  { id: 'dexa_z_score', label: 'Z-score (spine)', unit: 'SD', range: [-6, 6], tier: S, category: 5, group: 'DEXA', decimals: 1, list: true },
  { id: 'dexa_tbs', label: 'Trabecular bone score', unit: 'index', range: [0.8, 2], tier: S, category: 5, group: 'DEXA', decimals: 2, list: true },
  { id: 'dexa_alm', label: 'Appendicular lean mass', unit: 'kg', range: [5, 50], tier: S, category: 5, group: 'DEXA', decimals: 1, list: true },
  { id: 'dexa_lean_sym', label: 'Lean mass symmetry', unit: '%', range: [50, 150], tier: S, category: 5, group: 'DEXA', decimals: 0, list: true },
  { id: 'dexa_vat', label: 'Visceral adipose tissue', unit: 'kg', units: { g: 0.001 }, range: [0, 10], tier: S, category: 5, group: 'DEXA', decimals: 2, list: true },
  { id: 'dexa_ag_ratio', label: 'Android/gynoid ratio', unit: 'ratio', range: [0.2, 3], tier: S, category: 5, group: 'DEXA', decimals: 2, list: true },
  { id: 'dexa_fmi', label: 'Fat mass index', unit: 'kg/m²', units: { 'kg/m2': 1 }, range: [1, 30], tier: S, category: 5, group: 'DEXA', decimals: 1, list: true }
];

/** Usual diet: daily averages of food only (supplements are counted from the Stack). */
export const DIET_DEFS: Def[] = [
  { id: 'diet_kcal', label: 'Energy', unit: 'kcal', range: [500, 8000], tier: F, group: 'Diet', decimals: 0 },
  { id: 'diet_protein', label: 'Protein', unit: 'g', range: [10, 500], tier: F, group: 'Diet', decimals: 0 },
  { id: 'diet_carbs', label: 'Carbohydrates', unit: 'g', range: [10, 1200], tier: F, group: 'Diet', decimals: 0 },
  { id: 'diet_fat', label: 'Fat', unit: 'g', range: [5, 400], tier: F, group: 'Diet', decimals: 0 },
  { id: 'diet_fibre', label: 'Fibre', unit: 'g', range: [0, 150], tier: F, group: 'Diet', decimals: 0 },
  { id: 'diet_epa_dha', label: 'EPA + DHA from food', unit: 'g', range: [0, 15], tier: F, group: 'Diet', decimals: 2, nutrient: 'epa_dha_combined' },
  { id: 'diet_magnesium', label: 'Magnesium from food', unit: 'mg', range: [50, 2000], tier: F, group: 'Diet', decimals: 0, nutrient: 'magnesium' },
  { id: 'diet_zinc', label: 'Zinc from food', unit: 'mg', range: [1, 100], tier: F, group: 'Diet', decimals: 1, nutrient: 'zinc' },
  { id: 'diet_vitamin_c', label: 'Vitamin C from food', unit: 'mg', range: [5, 5000], tier: F, group: 'Diet', decimals: 0, nutrient: 'vitamin_c' },
  { id: 'diet_selenium', label: 'Selenium from food', unit: 'µg', units: { ug: 1, mcg: 1 }, range: [5, 1000], tier: F, group: 'Diet', decimals: 0, nutrient: 'selenium' }
];

/**
 * Monthly field tests (Train › RFD & tests), tier F. Isometric pull in newtons converts
 * to kilograms-force with standard gravity, 9.80665 m/s² (3rd CGPM, 1901).
 */
export const FIELD_DEFS: Def[] = [
  { id: 'grip_strength', label: 'Grip strength', unit: 'kg', units: { lb: 0.45359237 }, range: [5, 100], tier: F, category: 22, group: 'Field tests', decimals: 1, list: true },
  { id: 'isometric_pull', label: 'Isometric pull, peak', unit: 'kg', units: { lb: 0.45359237, N: 1 / 9.80665 }, range: [20, 500], tier: F, category: 27, group: 'Field tests', decimals: 0, list: true },
  { id: 'hrr_1min', label: 'Heart-rate recovery, 1 min', unit: 'bpm', range: [2, 80], tier: F, category: 25, group: 'Field tests', decimals: 0, list: true },
  { id: 'lactate_threshold_hr', label: 'Heart rate at lactate threshold', unit: 'bpm', range: [80, 210], tier: F, category: 23, group: 'Field tests', decimals: 0, list: true },
  // 1.10.0-alpha.19: relative 30-second sit-to-stand power, worked out from rises, chair height and body height
  // with Alcazar 2021's equation (src/content/science.ts, stsPowerRel). No other unit: W/kg is how it is reported.
  { id: 'sts_power_rel', label: 'Chair-rise power (30 s)', unit: 'W/kg', range: [0.5, 15], tier: F, category: 22, group: 'Field tests', decimals: 2, list: true },
  // 1.10.0-alpha.26: three field tests with published values by age (src/content/science-v1.json).
  // Chair stands: the count of the same 30-second chair rise, 45 cm chair, arms crossed (Suetta 2019).
  { id: 'sts_30s', label: 'Chair stands in 30 s', unit: 'stands', range: [0, 60], tier: F, category: 22, group: 'Field tests', decimals: 0, list: true },
  // Fastest safe walk over 10 m from a standing start (Suetta 2019); entered as seconds, stored as speed.
  { id: 'gait_speed_max', label: 'Fastest walk, 10 m', unit: 'm/s', range: [0.3, 4], tier: F, category: 22, group: 'Field tests', decimals: 2, list: true },
  // One leg, eyes closed, barefoot, arms crossed; best of 3, stopped at 45 s (Springer 2007).
  { id: 'single_leg_stance_ec', label: 'Single-leg balance, eyes closed', unit: 's', range: [0, 120], tier: F, category: 24, group: 'Field tests', decimals: 1, list: true },
  // 1.10.0-alpha.57: two home readings. Oxygen saturation at rest from a finger oximeter (Respiratory & Acid-Base, 17).
  // Visual acuity in logMAR from a printed chart, both eyes with your usual glasses (Ocular & Visual Function, 33):
  // 0.0 is 6/6 (20/20); lower is sharper. Only logMAR is taken, so no Snellen fraction is converted.
  { id: 'spo2', label: 'Oxygen saturation (SpO₂, at rest)', unit: '%', range: [50, 100], tier: F, category: 17, group: 'Field tests', decimals: 0, list: true, aliases: ['oxygen_saturation', 'sao2'] },
  { id: 'visual_acuity', label: 'Visual acuity (logMAR)', unit: 'logMAR', range: [-0.3, 1.6], tier: F, category: 33, group: 'Field tests', decimals: 2, list: true, aliases: ['va_logmar', 'logmar'] }
];
