import type { MarkerLog } from '../data/db';
import { liveRows } from '../import/pipeline';
import { DIET_DEFS } from '../metrics/labs';
import { latestByMetric } from './latest';

export interface UsualDiet {
  /** Daily averages by diet metric id (food only). */
  values: Record<string, number>;
  /** 'days': average of the latest days from a food tracker; 'entered': averages typed in or from the old dashboard. */
  basis: 'days' | 'entered' | 'none';
  days?: number;
  first?: string;
  last?: string;
  source?: string;
}

const DIET = new Set(DIET_DEFS.map((d) => d.id));
/** Hand-entered averages ('diet') and the old dashboard's ('dashboard'); daily food-tracker rows are 'nutrition'. */
const ENTERED = new Set(['diet', 'dashboard']);

export function usualDiet(rows: MarkerLog[], days = 7): UsualDiet {
  const live = liveRows(rows.filter((r) => DIET.has(r.metric)));
  const daily = live.filter((r) => r.source === 'nutrition');
  const entered = live.filter((r) => ENTERED.has(r.source));
  const lastDaily = daily.reduce((a, r) => (r.date > a ? r.date : a), '');
  const lastEntered = entered.reduce((a, r) => (r.date > a ? r.date : a), '');
  if (lastDaily && lastDaily >= lastEntered) {
    const dates = [...new Set(daily.map((r) => r.date.slice(0, 10)))].sort().slice(-days);
    const keep = new Set(dates);
    const sums = new Map<string, { s: number; n: number }>();
    for (const r of daily) {
      if (!keep.has(r.date.slice(0, 10))) continue;
      const a = sums.get(r.metric) ?? { s: 0, n: 0 };
      sums.set(r.metric, { s: a.s + r.value, n: a.n + 1 });
    }
    return { values: Object.fromEntries([...sums].map(([m, a]) => [m, a.s / a.n])), basis: 'days', days: dates.length, first: dates[0], last: dates[dates.length - 1] };
  }
  if (entered.length) {
    const latest = latestByMetric(entered);
    const any = [...latest.values()][0]!;
    return { values: Object.fromEntries([...latest].map(([m, r]) => [m, r.value])), basis: 'entered', last: lastEntered, source: any.source };
  }
  return { values: {}, basis: 'none' };
}

/** Diet amounts by data-pack nutrient id, for the Stack totals (food only). */
export function dietNutrients(d: UsualDiet): Record<string, number> {
  const out: Record<string, number> = {};
  for (const def of DIET_DEFS) if (def.nutrient && d.values[def.id] !== undefined) out[def.nutrient] = d.values[def.id]!;
  return out;
}

/**
 * Energy from the macros with the general Atwater factors (4 kcal/g protein and
 * carbohydrate, 9 kcal/g fat), compared with the energy entered. Flagged when they differ
 * by more than 15 %, a sign that one of the numbers is off.
 */
export function kcalCheck(d: UsualDiet): { fromMacros: number; entered: number } | null {
  const { diet_kcal: kcal, diet_protein: p, diet_carbs: c, diet_fat: f } = d.values;
  if (kcal === undefined || p === undefined || c === undefined || f === undefined) return null;
  const fromMacros = 4 * p + 4 * c + 9 * f;
  return Math.abs(fromMacros - kcal) / kcal > 0.15 ? { fromMacros, entered: kcal } : null;
}
