/** Shape of public/data/datapack-vNN.json, schema 1 (see schema/datapack.schema.json). */

export type Verdict = 'Keep' | 'Keep, fix dose' | 'Conditional' | 'Insufficient evidence' | 'Drop';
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
  v04Names: string | null;
  verdict: Verdict;
  grade: Grade;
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

export interface Category {
  id: number;
  name: string;
  v04Name: string | null;
  panel: string | null;
  status: string | null;
  definition: string | null;
  markers: { name: string; tier: Tier | null; altTiers?: Tier[]; note?: string }[];
  bestTier: Tier | null;
  bestGrade: string | null;
  recommended: string | null;
  changes: string | null;
}

export interface GradedRow {
  categoryId: number;
  ingredientId: string;
  grade: Grade;
  mechanism: string | null;
  rationale: string | null;
  v04Row: number | null;
  betterNsfOption: string | null;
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
  note: string | null;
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

export interface DataPack {
  schema: 1;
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
