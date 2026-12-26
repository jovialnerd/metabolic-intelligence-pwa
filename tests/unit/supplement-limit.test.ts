import { describe, expect, it } from 'vitest';
import { ulStatus } from '../../src/engine/stack';
import { activeStack, countsForSupplementLimit, limitFlags, type ActiveItem } from '../../src/stack/active';
import { pack } from './pack';

// 1.10.0-alpha.29: an upper limit that the workbook sets for supplements only ("UL applies to: Supplements", magnesium's
// 250 mg EFSA / 350 mg US limit) is compared with the supplement forms of the stack alone. The food powders, which the
// workbook marks NSF "Exempt (food)" (beetroot, fenugreek, spirulina, chlorella, cinnamon, pomegranate), add the
// nutrient as food does, so they stay in the daily total but not in that comparison. Whey and capsules still count.
// The user chose this rule on 17 Dec 2026 ("Supplement forms only").

const core = activeStack(pack, { mode: 'core', gate: true }, [], '2026-12-17');
const full = activeStack(pack, { mode: 'full', gate: true }, [], '2026-12-17');
const mgOf = (items: ActiveItem[]) => items.reduce((t, i) => t + (pack.composition[i.ingredient.id]?.['magnesium'] ?? 0) * i.doseG, 0);

describe('supplement-only upper limits', () => {
  it('counts every ingredient but the food powders', () => {
    const food = pack.ingredients.filter((i) => !countsForSupplementLimit(i)).map((i) => i.id);
    expect(food.length).toBeGreaterThan(0);
    for (const id of food) expect(pack.ingredients.find((i) => i.id === id)!.nsf).toBe('Exempt (food)');
    for (const id of ['I07', 'I03', 'I06', 'I12']) expect(countsForSupplementLimit(pack.ingredients.find((i) => i.id === id)!), id).toBe(true);
    for (const id of ['I10', 'I24', 'I25']) expect(countsForSupplementLimit(pack.ingredients.find((i) => i.id === id)!), id).toBe(false);
  });

  it('compares magnesium from glycinate and whey with the supplement limit (core 90.5 mg), not the 99 mg total', () => {
    const mg = limitFlags(pack, core).find((f) => f.limit.nutrientId === 'magnesium')!;
    expect(mg.limit.ulAppliesTo).toBe('Supplements');
    expect(mg.supplementOnly).toBe(true);
    expect(mg.total).toBeCloseTo(pack.checks.stackTotals['magnesium']!.coreGated, 6); // the daily total still matches Excel
    expect(mg.compared).toBeCloseTo(mgOf(core.filter((i) => countsForSupplementLimit(i.ingredient))), 9);
    expect(mg.compared).toBeCloseTo(90.5, 1);
    expect(mg.ratio).toBeCloseTo(mg.compared / mg.limit.strictestUl!, 9);
    expect(mg.status).toBe(ulStatus(mg.limit, mg.compared));
  });

  it('adds only ashwagandha’s trace in the full stack (≈90.8 mg); the food powders stay out', () => {
    const mg = limitFlags(pack, full).find((f) => f.limit.nutrientId === 'magnesium')!;
    expect(mg.total).toBeCloseTo(pack.checks.stackTotals['magnesium']!.fullGated, 6);
    expect(mg.compared).toBeCloseTo(90.8, 1);
    expect(mg.total - mg.compared).toBeCloseTo(mgOf(full.filter((i) => !countsForSupplementLimit(i.ingredient))), 9);
    expect(mg.status).toBe('Within UL');
  });

  it('a limit on all intake still adds the stack and the usual diet', () => {
    const diet = { magnesium: 300, vitamin_d: 10 };
    const vd = limitFlags(pack, full, diet).find((f) => f.limit.nutrientId === 'vitamin_d');
    if (vd && vd.limit.ulAppliesTo !== 'Supplements') {
      expect(vd.supplementOnly).toBe(false);
      expect(vd.compared).toBeCloseTo(vd.total + 10, 9);
    }
    // the usual diet never counts against a supplement-only limit
    const mg = limitFlags(pack, full, diet).find((f) => f.limit.nutrientId === 'magnesium')!;
    expect(mg.compared).toBeCloseTo(90.8, 1);
  });

  it('flags a supplement form above its limit and lets a food powder through', () => {
    const glycinate = pack.ingredients.find((i) => i.id === 'I07')!;
    const spirulina = pack.ingredients.find((i) => i.id === 'I24')!;
    const heavy = [{ ingredient: glycinate, doseG: 2.5 } as ActiveItem];
    const mgHeavy = limitFlags(pack, heavy).find((f) => f.limit.nutrientId === 'magnesium')!;
    expect(mgHeavy.compared).toBeGreaterThan(mgHeavy.limit.strictestUl!);
    expect(mgHeavy.status).toBe('Above UL');
    const greens = [{ ingredient: spirulina, doseG: 50 } as ActiveItem];
    const mgGreens = limitFlags(pack, greens).find((f) => f.limit.nutrientId === 'magnesium');
    if (mgGreens) {
      expect(mgGreens.compared).toBe(0);
      expect(mgGreens.ratio).toBe(0);
    }
  });
});
