import type { DataPack, Grade, Verdict } from '../data/pack-types';

/**
 * Foods on the category pages (1.10.0-alpha.29), from the user's workbook MetabolicMarkers_and_Nutrients_v10.xlsx,
 * researched row by row (reports/foods-v10.md). tools/build-foods.mjs reads the workbook and tools/foods-map.json and
 * writes src/content/foods-v1.json; this file grades each row the same way for the app and for that report, so it has
 * type imports only (the build runs it with Node's type stripping).
 *
 * How a row is graded, by what its reason can be checked against:
 * - a nutrient with an FDA Daily Value: 20% or more of it in the workbook's serving is "high", 10–19% "source"
 *   (FDA 21 CFR 101.54), less "small amount";
 * - a nutrient with no Daily Value but an EU claim amount (EPA + DHA, DHA, ALA): the serving meets it or not;
 * - sodium: "low" at 140 mg or less a serving (FDA 21 CFR 101.61);
 * - a human trial or an authorised EU claim on the food itself: "human trials" or "EU claim";
 * - a reason that rests on laboratory studies, names a nutrient the workbook does not give, or has no source: shown,
 *   folded, and not graded.
 * Where the data pack grades the concentrated form for the same category (beetroot, cinnamon, fish oil…), its grade
 * is shown beside the food. One serving above an upper limit for total intake in the pack is flagged.
 */

export type FoodKind = 'nutrient' | 'low' | 'amount' | 'claim' | 'trial' | 'lab' | 'notindata' | 'unsupported';
export type FoodLevel = 'trial' | 'claim' | 'high' | 'meets' | 'source' | 'low' | 'small' | 'below' | 'amount' | 'notindata' | 'lab' | 'unsupported';

export interface FoodSource { cite: string; label: string; url: string }
export interface FoodRef { amount: number; unit: string; source: string; text: string }

export interface FoodRow {
  /** Workbook row number. */
  row: number;
  cat: number;
  /** Key into foods. */
  food: string;
  /** Serving in grams (the workbook's "Daily Value" column). */
  g: number;
  /** The workbook's food group (column F) and reason (column G), as written. */
  group: string;
  reason: string;
  kind: FoodKind;
  show: string[];
  ref?: string;
  notInData?: string[];
  evidence?: string[];
  pack?: string[];
  why: string;
  source?: string;
}

export interface FoodsContent {
  workbook: { file: string; sha256: string; sheet: string; rows: number };
  sources: Record<string, FoodSource>;
  refs: Record<string, FoodRef>;
  /** Food key → display name and nutrients per gram, in the data pack's units. */
  foods: Record<string, { name: string; raw: string; perGram: Record<string, number> }>;
  /** Category id → the workbook's recommended-nutrition text. */
  recommended: Record<string, string>;
  rows: FoodRow[];
}

export interface FoodLine {
  id: string;
  label: string;
  amount: number;
  unit: string;
  /** Share of the FDA Daily Value, where there is one. */
  dv: number | null;
}

export interface FoodFlag {
  nutrientId: string;
  label: string;
  amount: number;
  ul: number;
  unit: string;
  over: boolean;
}

export interface FoodView {
  row: FoodRow;
  name: string;
  level: FoodLevel;
  lines: FoodLine[];
  refText: string | null;
  flags: FoodFlag[];
  /** The data pack's view of the concentrated form: its grade for this category, or its verdict where it grades none. */
  graded: { ingredientId: string; name: string; grade: Grade | null; verdict: Verdict }[];
  sources: FoodSource[];
}

/** Synthetic ids the map uses: EPA + DHA together. */
const PARTS: Record<string, string[]> = { epa_dha: ['epa_20_5_n_3', 'dha_22_6_n_3'] };
const LABELS: Record<string, string> = {
  epa_dha: 'EPA + DHA',
  dha: 'DHA',
  ala: 'ALA (plant omega-3)',
  fibre: 'Fibre',
  monounsaturated_fat: 'Monounsaturated fat',
  lutein_zeaxanthin: 'Lutein + zeaxanthin',
  vitamin_a: 'Vitamin A',
  vitamin_k: 'Vitamin K',
  water: 'Water'
};
/** The map's short ids for pack nutrient ids. */
const ALIAS: Record<string, string> = { dha: 'dha_22_6_n_3', ala: 'ala_18_3_n_3' };

export const NOT_IN_DATA_LABEL: Record<string, string> = {
  folate: 'folate', nitrate: 'nitrate', beta_glucan: 'beta-glucan', inulin: 'inulin', sulforaphane: 'sulforaphane', vitamin_k2: 'vitamin K2',
  coq10: 'CoQ10', creatine: 'creatine', leucine: 'leucine', lysine: 'lysine', glycine: 'glycine', betaine: 'betaine', cocoa_flavanols: 'cocoa flavanols',
  quercetin: 'quercetin', fisetin: 'fisetin', resveratrol: 'resveratrol', olive_polyphenols: 'olive oil polyphenols'
};

export const LEVEL_TEXT: Record<FoodLevel, string> = {
  trial: 'Human trials', claim: 'EU claim', high: 'High source', meets: 'Meets the claim amount', source: 'Source', low: 'Low sodium',
  small: 'Small amount', below: 'Below the claim amount', amount: 'Not graded', notindata: 'Not in the data', lab: 'Lab studies', unsupported: 'No source'
};
const RANK: Record<FoodLevel, number> = { trial: 0, claim: 1, high: 2, meets: 2, source: 3, low: 3, small: 4, below: 4, amount: 5, notindata: 6, lab: 7, unsupported: 8 };
/** Levels shown open on a category page; the rest fold under "Listed for other reasons". */
export const OPEN_LEVELS: FoodLevel[] = ['trial', 'claim', 'high', 'meets', 'source', 'low'];

const packId = (id: string) => ALIAS[id] ?? id;

/** Amount in one serving, in the pack's unit for that nutrient; null when the workbook gives none. */
export function amountOf(content: FoodsContent, row: FoodRow, id: string): number | null {
  const per = content.foods[row.food]?.perGram ?? {};
  const parts = PARTS[id] ?? [packId(id)];
  let total = 0;
  let any = false;
  for (const p of parts) {
    const v = per[p];
    if (v === undefined) continue;
    any = true;
    total += v * row.g;
  }
  return any ? total : null;
}

function unitOf(pack: DataPack, id: string): string {
  const p = PARTS[id]?.[0] ?? packId(id);
  return pack.nutrients.find((n) => n.id === p)?.unit ?? '';
}

function labelOf(pack: DataPack, id: string): string {
  return LABELS[id] ?? pack.nutrients.find((n) => n.id === packId(id))?.label ?? id;
}

const dvOf = (pack: DataPack, id: string) => pack.limits.find((l) => l.nutrientId === packId(id))?.dv ?? null;

export function foodView(pack: DataPack, content: FoodsContent, row: FoodRow): FoodView {
  const lines: FoodLine[] = [];
  for (const id of row.show) {
    const amount = amountOf(content, row, id);
    if (amount === null) continue;
    const dvBase = dvOf(pack, id);
    lines.push({ id, label: labelOf(pack, id), amount, unit: unitOf(pack, id), dv: dvBase ? amount / dvBase : null });
  }
  const ref = row.ref ? content.refs[row.ref] ?? null : null;
  let level: FoodLevel;
  switch (row.kind) {
    case 'nutrient': {
      const withDv = lines.filter((l) => l.dv !== null);
      if (withDv.length) {
        const best = Math.max(...withDv.map((l) => l.dv!));
        level = best >= 0.2 ? 'high' : best >= 0.1 ? 'source' : 'small';
      } else if (ref && lines[0]) level = lines[0].amount >= ref.amount ? 'meets' : 'below';
      else level = 'amount';
      break;
    }
    case 'low': {
      const na = lines.find((l) => l.id === 'sodium');
      level = na && na.amount <= 140 ? 'low' : 'amount';
      break;
    }
    default:
      level = row.kind;
  }
  const flags: FoodFlag[] = [];
  for (const l of pack.limits) {
    if (!l.strictestUl || l.ulAppliesTo === 'Supplements' || l.components) continue;
    const amount = amountOf(content, row, l.nutrientId);
    if (amount === null || amount < 0.8 * l.strictestUl) continue;
    flags.push({ nutrientId: l.nutrientId, label: l.label, amount, ul: l.strictestUl, unit: l.unit ?? '', over: amount > l.strictestUl });
  }
  const linked = (row.pack ?? []).flatMap((id) => {
    const ing = pack.ingredients.find((i) => i.id === id);
    const r = pack.rows.find((x) => x.categoryId === row.cat && x.ingredientId === id);
    return ing ? [{ ingredientId: id, name: ing.name, grade: r?.grade ?? null, verdict: ing.verdict }] : [];
  });
  // A grade for this category wins; otherwise only verdicts that say the evidence is thin (a Keep graded elsewhere says
  // nothing about this category).
  const withGrade = linked.filter((x) => x.grade !== null);
  const graded = withGrade.length ? withGrade : linked.filter((x) => x.verdict === 'Insufficient evidence' || x.verdict === 'Drop');
  const keys = [...new Set([...(row.evidence ?? []), ...(row.source ? [row.source] : []), ...(ref ? [ref.source] : [])])];
  return {
    row,
    name: content.foods[row.food]?.name ?? row.food,
    level,
    lines,
    refText: ref?.text ?? null,
    flags,
    graded,
    sources: keys.flatMap((k) => (content.sources[k] ? [content.sources[k]] : []))
  };
}

/** A category's foods, best supported first; a food listed twice in one category shows once (the first row). */
export function categoryFoods(pack: DataPack, content: FoodsContent, cat: number): FoodView[] {
  const seen = new Set<string>();
  const views: FoodView[] = [];
  for (const row of content.rows) {
    if (row.cat !== cat || seen.has(row.food)) continue;
    seen.add(row.food);
    views.push(foodView(pack, content, row));
  }
  return views.sort((a, b) => RANK[a.level] - RANK[b.level] || bestShare(b) - bestShare(a) || a.name.localeCompare(b.name));
}

const bestShare = (v: FoodView) => Math.max(0, ...v.lines.map((l) => l.dv ?? 0));

export const isOpen = (v: FoodView) => OPEN_LEVELS.includes(v.level);
