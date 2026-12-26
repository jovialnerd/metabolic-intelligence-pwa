/**
 * Cooking and buying (Phase 15, boards 175–176; Nova, 25 December; 1.10.0-alpha.74). Pure functions over the kitchen
 * pack and the data pack: a food's methods with AGEs as times the lowest for that food, your way (the workbook's own
 * method until you pick one), a day's amounts for your way, an item's buying row, your stack's buying priorities and
 * the foods where the method matters most. Decided: the choice changes only the food's own page (foods never enter a
 * stack); AGEs are compared only within a food; Home › Nutrition has three cards.
 */
import { appText } from '../content/wording';
import type { DataPack } from '../data/pack-types';
import type { CookingRow, KitchenPack, SourcingRow } from './types';

/** Your ways, as kept on the phone: food id → method. */
export type Ways = Record<string, string>;
export const WAYS_KEY = 'kitchen.ways';

/** A workbook text for the screen: source codes such as "(P32)" out (they are listed as links), alcohol out. */
export function kitchenText(t: string | null | undefined): string {
  return appText((t ?? '').replace(/\s*\((?:P\d+(?:,\s*)?)+\)/g, '').trim());
}

export const cookingOf = (k: KitchenPack, id: string): CookingRow[] => k.cooking.filter((c) => c.id === id);
export const sourcingOf = (k: KitchenPack, id: string): SourcingRow | undefined => k.sourcing.find((s) => s.id === id);

/** The methods your way can be: those with their own composition row (or the food's one method). */
export function choosable(k: KitchenPack, id: string): string[] {
  const own = k.preparations[id];
  if (own) return own.map((p) => p.preparation);
  return [];
}

/** Your way: what you picked, if it is still one of the food's methods; else the workbook's own method. */
export function wayOf(k: KitchenPack, pack: DataPack, id: string, ways: Ways): string | null {
  const mine = ways[id];
  if (mine && choosable(k, id).includes(mine)) return mine;
  return k.chosen[id] ?? pack.ingredients.find((i) => i.id === id)?.preparation ?? null;
}

/** A food's composition per g for a method: its own row where it has several, else the data pack's. */
export function compositionFor(k: KitchenPack, pack: DataPack, id: string, way: string | null): Record<string, number> {
  const own = k.preparations[id]?.find((p) => p.preparation === way);
  return own?.values ?? pack.composition[id] ?? {};
}

/** The four day amounts the boards show (protein, potassium, zinc, vitamin B6), for the food's daily amount. */
export const DAY_NUTRIENTS = ['protein', 'potassium', 'zinc', 'vitamin_b6'] as const;
export function dayAmounts(k: KitchenPack, pack: DataPack, id: string, way: string | null) {
  const i = pack.ingredients.find((x) => x.id === id);
  const g = i?.doseG ?? null;
  if (g === null) return null;
  const c = compositionFor(k, pack, id, way);
  return DAY_NUTRIENTS.map((n) => {
    const meta = pack.nutrients.find((x) => x.id === n);
    const v = c[n];
    return { id: n, label: meta?.label ?? n, unit: meta?.unit ?? '', value: v === undefined ? null : v * g };
  });
}

/** The bars: each method's times the lowest as a share of the highest for this food (null where not measured). */
export function bars(rows: CookingRow[]): Array<{ row: CookingRow; share: number | null }> {
  const hi = Math.max(0, ...rows.map((r) => r.times ?? 0));
  return rows.map((row) => ({ row, share: row.times !== null && hi > 0 ? row.times / hi : null }));
}

/** A row of the data pack's Sources (schema 2 carries them untyped). */
export interface PackSource {
  id: string;
  citation: string | null;
  year: string | null;
  link: string | null;
}

/** The data pack's sources a text cites ("P10, P42" or "(P32)"), in the order cited. */
export function citedSources(pack: DataPack, ...texts: Array<string | null | undefined>) {
  const codes = [...new Set(texts.flatMap((t) => (t ?? '').match(/\bP\d+\b/g) ?? []))];
  const all = pack.sources as unknown as PackSource[];
  return codes.map((c) => all.find((s) => s.id === c)).filter((s): s is PackSource => !!s);
}

/** A citation as the boards show it: its first sentence, cut at 46 characters, and the year. */
export function shortCitation(s: { citation: string | null; year: string | null }): string {
  const first = (s.citation ?? 'Source').split('. ')[0]!;
  return `${first.length > 46 ? `${first.slice(0, 46).trimEnd()}…` : first}${s.year ? ` (${s.year})` : ''}`;
}

/** Your stack's items by sourcing priority (Home › Nutrition, Buying your stack). */
export function stackBuying(k: KitchenPack, ids: readonly string[]) {
  const rows = ids.map((id) => sourcingOf(k, id)).filter((x): x is SourcingRow => !!x);
  return { rows: rows.length, high: rows.filter((r) => r.priority === 'High'), medium: rows.filter((r) => r.priority === 'Medium').length };
}

/** The foods where the method changes AGEs most (Home › Nutrition, Cooking): highest times first, with the lowest method. */
export function biggestSpreads(k: KitchenPack, n = 5) {
  const by = new Map<string, CookingRow[]>();
  for (const c of k.cooking) by.set(c.id, [...(by.get(c.id) ?? []), c]);
  return [...by.entries()]
    .filter(([, rows]) => rows.length > 1 && rows.some((r) => r.times !== null))
    .map(([id, rows]) => {
      const measured = rows.filter((r) => r.times !== null);
      const top = Math.max(...measured.map((r) => r.times!));
      const low = measured.reduce((a, b) => (b.times! < a.times! ? b : a));
      return { id, top, lowest: low.preparation };
    })
    .sort((a, b) => b.top - a.top || a.id.localeCompare(b.id, undefined, { numeric: true }))
    .slice(0, n);
}

/** The items where organic matters most (the Organic or not page). */
export const organicHigh = (k: KitchenPack): SourcingRow[] => k.sourcing.filter((s) => s.organic === 'High');

/** "4.80" → "4.8×"; one decimal, as the boards. */
export const timesText = (t: number) => `${t.toFixed(1)}×`;
