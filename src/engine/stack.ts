import type { DataPack, Limit, StackKey } from '../data/pack-types';

export type UlStatus = 'No UL' | 'Within UL' | 'Near UL' | 'Above UL';

/** An ingredient in a stack with a dose in grams of product per day. */
export interface StackDose {
  ingredientId: string;
  doseG: number;
}

/** The four stacks defined in the workbook, using each ingredient's pack dose. */
export function packStack(pack: DataPack, key: StackKey): StackDose[] {
  return pack.ingredients
    .filter((i) => i.stack[key] && i.doseG !== null)
    .map((i) => ({ ingredientId: i.id, doseG: i.doseG as number }));
}

/**
 * Daily amount of one nutrient from a stack: Σ composition per gram × grams per day.
 * Combined rows (EPA + DHA) add their components; "product_mass" is the total grams of product.
 */
export function nutrientTotal(pack: DataPack, stack: StackDose[], limit: Pick<Limit, 'nutrientId' | 'components'>): number {
  const parts = limit.components ?? [limit.nutrientId];
  let total = 0;
  for (const s of stack) {
    if (limit.nutrientId === 'product_mass') {
      total += s.doseG;
      continue;
    }
    const comp = pack.composition[s.ingredientId] ?? {};
    let perGram = 0;
    for (const p of parts) perGram += comp[p] ?? 0;
    total += perGram * s.doseG;
  }
  return total;
}

/**
 * Same rule as the workbook: no UL → "No UL"; above the strictest UL → "Above UL";
 * at least 80 % of it → "Near UL"; otherwise "Within UL". When the UL covers total
 * intake, usual diet intake is added to the supplement total first.
 */
export function ulStatus(limit: Limit, supplementTotal: number, dietIntake = 0): UlStatus {
  if (limit.strictestUl === null) return 'No UL';
  const amount = limit.ulAppliesTo === 'Supplements' ? supplementTotal : supplementTotal + dietIntake;
  if (amount > limit.strictestUl) return 'Above UL';
  if (amount >= 0.8 * limit.strictestUl) return 'Near UL';
  return 'Within UL';
}

export interface TotalRow {
  limit: Limit;
  total: number;
  percentDv: number | null;
  status: UlStatus;
}

/** Totals for every nutrient row of the Stack Totals & Limits sheet. */
export function stackTotals(pack: DataPack, stack: StackDose[], diet: Record<string, number> = {}): TotalRow[] {
  return pack.limits.map((limit) => {
    const total = nutrientTotal(pack, stack, limit);
    return {
      limit,
      total,
      percentDv: limit.dv ? total / limit.dv : null,
      status: ulStatus(limit, total, diet[limit.nutrientId] ?? 0)
    };
  });
}
