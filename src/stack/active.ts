import type { StackItem } from '../data/db';
import type { DataPack, Ingredient, Limit, StackKey } from '../data/pack-types';
import { nutrientTotal, stackTotals, ulStatus, type StackDose, type TotalRow } from '../engine/stack';
import { windowsFor, type WindowId, type WindowShare } from './windows';
import { prevRole } from '../content/verdicts';

export type StackMode = 'core' | 'full';

/** The builder's choice: core (Keep) or full (+ Conditional), with or without the NSF gate. */
export interface StackChoice {
  mode: StackMode;
  gate: boolean;
  /** Set once a phone that ran a schema-1 pack moves to a schema-2 pack (src/stack/keep.ts). */
  keep?: StackKeep | null;
}

/**
 * 1.10.0-alpha.61, Nova's choice ("flag, keep as is"): after the swap from pack `from` on `date`, an item whose
 * workbook verdict, stack or daily amount changed stays as the previous pack had it until you change that item
 * (a stack row added after the swap, id above `lastId`).
 */
export interface StackKeep {
  from: string;
  date: string;
  lastId: number;
}

export const DEFAULT_CHOICE: StackChoice = { mode: 'full', gate: true };

export function stackKey(c: StackChoice): StackKey {
  return c.mode === 'core' ? (c.gate ? 'coreGated' : 'core') : c.gate ? 'fullGated' : 'full';
}

/** The NSF gate passes certified products and plain foods (exempt), nothing else. */
export function passesGate(i: Ingredient): boolean {
  return i.nsf === 'Yes' || i.nsf === 'Exempt (food)';
}

export interface ActiveItem {
  ingredient: Ingredient;
  /** Grams of product per day: the pack dose, or the latest dated change in effect. */
  doseG: number;
  windows: WindowShare[];
  /** The dated change in effect, if any. */
  change?: StackItem;
}

/** The latest dated change per ingredient in effect on `date` (YYYY-MM-DD). */
export function changesInEffect(rows: StackItem[], date: string): Map<string, StackItem> {
  const out = new Map<string, StackItem>();
  for (const r of [...rows].sort((a, b) => (a.effectiveDate === b.effectiveDate ? (a.id ?? 0) - (b.id ?? 0) : a.effectiveDate.localeCompare(b.effectiveDate)))) {
    if (r.effectiveDate <= date) out.set(r.ingredientId, r);
  }
  return out;
}

/**
 * The stack in effect: the builder's v08 stack, with dated dose changes applied.
 * A change can set a dose, a window, or stop an item.
 */
export function activeStack(pack: DataPack, choice: StackChoice, rows: StackItem[], date: string): ActiveItem[] {
  const key = stackKey(choice);
  const changes = changesInEffect(rows, date);
  const out: ActiveItem[] = [];
  for (const i of pack.ingredients) {
    const c = changes.get(i.id);
    const base = keptBase(i, choice, c);
    if (!base) continue;
    if (c?.status === 'stopped') continue;
    out.push({ ingredient: i, doseG: c ? c.dose : base.doseG, windows: windowsFor(i.id, c?.window as WindowId | undefined), ...(c ? { change: c } : {}) });
  }
  return out;

  /** Whether the item is in the stack and its pack amount: this pack's, or the previous pack's while kept. */
  function keptBase(i: Ingredient, ch: StackChoice, c: StackItem | undefined): { doseG: number } | null {
    const k = ch.keep;
    const acted = !!k && !!c && (c.id ?? 0) > k.lastId;
    if (k && !acted && i.prevVerdict !== undefined) {
      const dose = i.prevDoseG ?? i.doseG;
      return wasInStack(i, ch) && dose !== null ? { doseG: dose } : null;
    }
    if (i.stack[key] && i.doseG !== null) return { doseG: i.doseG };
    // A row added after the swap keeps an item the new pack moved out of the stack.
    if (acted && c!.status === 'active') return { doseG: c!.dose };
    return null;
  }
}

/** In the stack the previous workbook built for this choice (its verdict read with the schema-1 rule; today's NSF status). */
export function wasInStack(i: Ingredient, choice: StackChoice): boolean {
  const role = prevRole(i);
  if (!role || role === 'None') return false;
  if (choice.mode === 'core' && role !== 'Core') return false;
  return !choice.gate || passesGate(i);
}

/** Items the gate removes from the chosen mode (no single-ingredient NSF product). */
export function leftOutByGate(pack: DataPack, mode: StackMode): Ingredient[] {
  const ungated = mode === 'core' ? 'core' : 'full';
  return pack.ingredients.filter((i) => i.stack[ungated] && !passesGate(i));
}

export function doses(items: ActiveItem[]): StackDose[] {
  return items.map((i) => ({ ingredientId: i.ingredient.id, doseG: i.doseG }));
}

export interface LimitFlag extends TotalRow {
  /**
   * Amount compared with the UL: your stack plus usual diet where the UL covers total intake; only the stack's
   * supplement forms where it covers supplements (1.10.0-alpha.29).
   */
  compared: number;
  ratio: number;
  /** The UL covers supplemental forms only, so food powders were left out of `compared`. */
  supplementOnly: boolean;
}

/**
 * Counts toward a limit that covers supplements only (EFSA's magnesium, niacin and folic acid limits; EPA + DHA):
 * every ingredient but the plain food powders the workbook marks NSF "Exempt (food)", whose magnesium is naturally
 * present in the food. Nova's decision of 17 Dec 2026. Whey and capsules still count, which errs on the safe side.
 */
export const countsForSupplementLimit = (i: Ingredient): boolean => i.nsf !== 'Exempt (food)';

/**
 * Nutrients with an upper limit, worst first. `diet` adds usual intake where the UL covers total intake; where it
 * covers supplements only (magnesium, for example), only the stack's supplement forms are compared, and the status
 * follows that amount. `total` stays the whole stack's amount, as in the workbook's Stack Totals sheet.
 */
export function limitFlags(pack: DataPack, items: ActiveItem[], diet: Record<string, number> = {}): LimitFlag[] {
  const supplementDoses = doses(items.filter((i) => countsForSupplementLimit(i.ingredient)));
  return stackTotals(pack, doses(items), diet)
    .filter((t) => t.limit.strictestUl !== null && t.limit.strictestUl > 0 && t.total > 0)
    .map((t) => {
      const supplementOnly = t.limit.ulAppliesTo === 'Supplements';
      const compared = supplementOnly ? nutrientTotal(pack, supplementDoses, t.limit) : t.total + (diet[t.limit.nutrientId] ?? 0);
      const status = supplementOnly ? ulStatus(t.limit, compared) : t.status;
      return { ...t, status, compared, ratio: compared / (t.limit.strictestUl as number), supplementOnly };
    })
    .sort((a, b) => b.ratio - a.ratio);
}

/** The nutrient that carries an ingredient's upper-limit risk (its largest share of a UL per gram), if any. */
export function keyNutrient(pack: DataPack, ingredientId: string): Limit | null {
  const comp = pack.composition[ingredientId] ?? {};
  let best: { limit: Limit; score: number } | null = null;
  for (const l of pack.limits) {
    if (!l.strictestUl || l.components || l.nutrientId === 'product_mass') continue;
    const per = comp[l.nutrientId];
    if (!per) continue;
    const score = per / l.strictestUl;
    if (!best || score > best.score) best = { limit: l, score };
  }
  return best?.limit ?? null;
}

/** Plan of one day's doses by window, for Today. */
export function doseWindows(items: ActiveItem[]): Map<WindowId, { item: ActiveItem; doseG: number }[]> {
  const out = new Map<WindowId, { item: ActiveItem; doseG: number }[]>();
  for (const item of items) {
    for (const w of item.windows) {
      const list = out.get(w.window) ?? [];
      list.push({ item, doseG: item.doseG * w.share });
      out.set(w.window, list);
    }
  }
  return out;
}

/** "5 g", "250 mg", "12 mg", "2 mg" from grams. */
export function formatDose(g: number): string {
  if (g >= 1) return `${Number(g.toFixed(2))} g`;
  if (g >= 0.001) return `${Number((g * 1000).toFixed(1))} mg`;
  return `${Number((g * 1e6).toFixed(0))} µg`;
}

/**
 * Dated stack changes whose ingredient is not in this data pack (after a pack swap).
 * They are kept, never deleted; the Stack shows them so they can be re-entered.
 */
export function missingFromPack(pack: DataPack, rows: StackItem[]): StackItem[] {
  const ids = new Set(pack.ingredients.map((i) => i.id));
  return rows.filter((r) => !ids.has(r.ingredientId));
}
