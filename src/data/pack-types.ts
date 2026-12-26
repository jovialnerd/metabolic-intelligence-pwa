/**
 * Shape of public/data/datapack-vNN.json: schema 1 (schema/datapack.schema.json, workbooks
 * MetabolicMarkers_and_SuperFoodsSupplements_vNN) or schema 2 (schema/datapack-2.schema.json, the merged foods and
 * supplements workbook MetabolicMarkers_Nutrients_SuperFoods_Supplements_vNN; 1.10.0-alpha.61). Schema 2 adds fields;
 * the optional ones below are absent from schema-1 packs.
 */

export type Verdict =
  | 'Keep'
  | 'Keep, fix dose'
  | 'Conditional'
  | 'Optional'
  | 'Recommended food'
  | 'Supportive food'
  | 'Supportive practice'
  | 'Not supported'
  | 'Insufficient evidence'
  | 'Drop';
export type ItemType = 'Supplement' | 'Food' | 'Food powder' | 'Practice';
export type Validity = 'Established' | 'Useful with limits' | 'Research only' | 'Not recommended';
export type Grade = 'A' | 'B' | 'C' | 'D';
export type NsfStatus = 'Yes' | 'Exempt (food)' | 'Partial' | 'Not found' | 'Not checked';
export type StackKey = 'coreGated' | 'fullGated' | 'core' | 'full';
export type Tier = 'R' | 'S' | 'F' | 'X';

export interface Nutrient {
  id: string;
  label: string;
  /** Unit of the amount (composition is this unit per gram of product). */
  unit: string;
  group: string | null;
}

export interface Ingredient {
  id: string;
  name: string;
  /** Earlier names (schema 2: "v09: …; v10: …"). */
  v04Names: string | null;
  verdict: Verdict;
  /** Schema 2: null when the item has no usable 2024–2026 evidence ("—" in the workbook). */
  grade: Grade | null;
  /** Schema 2. Absent: a supplement or food powder (schema 1). */
  type?: ItemType;
  stackRole?: 'Core' | 'Full' | 'None';
  /** Schema 2: the verdict and daily amount in the workbook's previous version (v09), for flagging stack changes. */
  prevVerdict?: string | null;
  prevDoseG?: number | null;
  /** Schema 2: the preparation the composition and amount assume. */
  preparation?: string;
  over65?: string | null;
  sourcing?: string | null;
  /** Pack v11 (workbook v05): the item's AGE methods with verdict and stage (AGE Methods), as the workbook writes them. */
  ageLinks?: string | null;
  /** Pack v11: independent studies 2020–2026 and the early-signal label (Early Signals); never a verdict. */
  earlyCount?: number | null;
  earlySignal?: string | null;
  class: string | null;
  role: string | null;
  doseG: number | null;
  doseBasis: string | null;
  timing: string | null;
  safety: string | null;
  interactions: string | null;
  monitor: string | null;
  sources: string | null;
  qualifyingSources: number | null;
  evidenceSummary: string | null;
  nsf: NsfStatus;
  nsfProducts: string | null;
  nsfLink: string | null;
  compositionSource: string | null;
  stack: Record<StackKey, boolean>;
}

export interface Marker {
  name: string;
  tier: Tier | null;
  altTiers?: Tier[];
  note?: string;
  /** Schema 2: from the Specific Markers sheet. */
  validity?: Validity;
  level?: string | null;
  tells?: string | null;
  howToRead?: string | null;
  profileInput?: string | null;
}

export interface Category {
  id: number;
  name: string;
  v04Name: string | null;
  panel: string | null;
  status: string | null;
  definition: string | null;
  markers: Marker[];
  bestTier: Tier | null;
  bestGrade: string | null;
  recommended: string | null;
  changes?: string | null;
  /** Schema 2. */
  supplementation?: string | null;
  lifestyleShort?: string | null;
}

export interface GradedRow {
  categoryId: number;
  ingredientId: string;
  grade: Grade;
  mechanism: string | null;
  rationale: string | null;
  v04Row: number | null;
  betterNsfOption: string | null;
  /** Schema 2. */
  finding?: string | null;
  doseG?: number | null;
  preparation?: string | null;
  sourcing?: string | null;
}

export interface LedgerEntry {
  ingredientId: string;
  citation: string | null;
  year: number | null;
  yearText: string | null;
  type: string | null;
  leadCountry: string | null;
  countryBasis: string | null;
  funding: string | null;
  finding: string | null;
  link: string | null;
  qualifies: boolean;
  note?: string | null;
}

export interface Limit {
  nutrientId: string;
  /** Set for combined rows such as EPA + DHA. */
  components?: string[];
  label: string;
  unit: string | null;
  usUl: number | null;
  efsaUl: number | null;
  strictestUl: number | null;
  /** "Supplements": the UL covers supplements only; otherwise it covers total intake (food + supplements). */
  ulAppliesTo: string | null;
  dv: number | null;
  note: string | null;
  source: string | null;
}

/** Schema 2: one rule of the workbook's Lifestyle x Food & Supps sheet. */
export interface Pairing {
  id: string;
  actionIds: string[];
  actions: string | null;
  item: string;
  ingredientId: string | null;
  focus: string | null;
  /** "Boosts", "No added benefit", "Avoid together"… as the workbook words it. */
  type: string;
  todo: string | null;
  shows: string | null;
  grade: Grade;
  n: number | null;
  who: string | null;
  verdict: string;
  pmids: string | null;
}

export interface DataPack {
  schema: 1 | 2;
  pack: string;
  source: { workbook: string; sha256: string; title: string | null; summary: string | null };
  counts: Record<string, number | Record<string, number>>;
  nutrients: Nutrient[];
  ingredients: Ingredient[];
  /** Ingredient id → nutrient id → amount per gram of product (zeros left out). */
  composition: Record<string, Record<string, number>>;
  categories: Category[];
  rows: GradedRow[];
  ledger: LedgerEntry[];
  limits: Limit[];
  watchlist: Record<string, unknown>[];
  sources: Record<string, unknown>[];
  notes: { id: string; area: string | null; change: string | null; before: string | null; after: string | null; source: string | null }[];
  /** Schema 2 (empty for schema 1). */
  pairings?: Pairing[];
  /** Schema 2: markers the workbook removed, with the reason. */
  removedMarkers?: { categoryId: number; name: string; reason: string | null }[];
  /** Excel's own numbers, kept so the app's calculations can be tested against them. */
  checks: {
    stackTotals: Record<string, Record<StackKey, number>>;
    stackStatus: Record<string, Record<StackKey, string | null>>;
  };
}

/** Pointer written by the converter (public/data/pack.json) and built into the app. */
export interface PackPointer {
  pack: string | null;
  file?: string;
  sha256?: string;
  schema?: number;
}
