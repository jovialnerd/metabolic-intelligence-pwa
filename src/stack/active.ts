import type { StackItem } from '../data/db';
import type { DataPack, Ingredient, Limit, StackKey } from '../data/pack-types';
import { stackTotals, type StackDose, type TotalRow } from '../engine/stack';
import { windowsFor, type WindowId, type WindowShare } from './windows';

export type StackMode = 'core' | 'full';

/** The builder's choice: core (Keep) or full (+ Conditional), with or without the NSF gate. */
export interface StackChoice {
  mode: StackMode;
  gate: boolean;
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
    if (!i.stack[key] || i.doseG === null) continue;
    const c = changes.get(i.id);
    if (c?.status === 'stopped') continue;
    out.push({ ingredient: i, doseG: c ? c.dose : i.doseG, windows: windowsFor(i.id, c?.window as WindowId | undefined), ...(c ? { change: c } : {}) });
  }
  return out;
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
  /** Amount compared with the UL (with usual diet where the UL covers total intake). */
  compared: number;
  ratio: number;
}

/**
 * Nutrients with an upper limit, worst first. `diet` adds usual intake where the UL covers
 * total intake (it covers supplements only for magnesium, for example).
 */
export function limitFlags(pack: DataPack, items: ActiveItem[], diet: Record<string, number> = {}): LimitFlag[] {
  return stackTotals(pack, doses(items), diet)
    .filter((t) => t.limit.strictestUl !== null && t.limit.strictestUl > 0 && t.total > 0)
    .map((t) => {
      const compared = t.limit.ulAppliesTo === 'Supplements' ? t.total : t.total + (diet[t.limit.nutrientId] ?? 0);
      return { ...t, compared, ratio: compared / (t.limit.strictestUl as number) };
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
