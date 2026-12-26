/** The kitchen pack (tools/build-kitchen.mjs, schema/kitchen.schema.json; 1.10.0-alpha.74). Texts as the workbook wrote them. */
export interface CookingRow {
  id: string;
  preparation: string;
  /** The method has its own Composition per g row, so it can be your way. */
  choosable: boolean;
  /** AGEs as times the lowest method for this food (2010 CML test); compare only within the food. */
  times: number | null;
  acrylamide: number | null;
  acrylTested: string | null;
  grill: string | null;
  heat: string | null;
  nutrients: string | null;
  how: string | null;
}
export interface SourcingRow {
  id: string;
  risk: string;
  found: string | null;
  limit: string | null;
  buy: string | null;
  cut: string | null;
  test: string | null;
  priority: 'High' | 'Medium' | 'Low' | '—';
  organic: 'High' | 'Medium' | 'Low' | 'Not relevant' | '—';
  why: string | null;
  sources: string | null;
}
export interface KitchenPack {
  schema: 1;
  pack: string;
  source: { workbook: string; sha256: string };
  counts: Record<string, number>;
  /** Each choosable food's method in the workbook (Ingredient Master's Preparation (choose)): where your way starts. */
  chosen: Record<string, string>;
  cooking: CookingRow[];
  /** Composition per g for each method of the foods with more than one, in the data pack's nutrient ids. */
  preparations: Record<string, Array<{ preparation: string; values: Record<string, number> }>>;
  sourcing: SourcingRow[];
  organic: Array<{ label: string; text: string }>;
}
