import { describe, expect, it } from 'vitest';
import type { StackItem } from '../../src/data/db';
import { activeStack, doseWindows, formatDose, keyNutrient, leftOutByGate, limitFlags, stackKey } from '../../src/stack/active';
import { pack } from './pack';

const change = (over: Partial<StackItem>): StackItem => ({ effectiveDate: '2026-12-01', ingredientId: 'I07', product: 'Mg', dose: 1.5, unit: 'g', window: 'winddown', nsf: 'Y', status: 'active', ...over });

describe('active stack', () => {
  it('follows the builder choice: 25 items full, 6 core (pack v10); the gate removes uncertified items', () => {
    expect(activeStack(pack, { mode: 'full', gate: false }, [], '2026-12-09')).toHaveLength(25);
    // v10: beta-alanine and citrulline moved from Keep to Conditional (full stack)
    expect(activeStack(pack, { mode: 'core', gate: false }, [], '2026-12-09').map((i) => i.ingredient.id)).toEqual(['I01', 'I05', 'I06', 'I07', 'I10', 'I11']);
    const gated = activeStack(pack, { mode: 'full', gate: true }, [], '2026-12-09').map((i) => i.ingredient.id);
    expect(gated).not.toContain('I03'); // citrulline: no NSF product
    expect(gated).toContain('I10'); // beetroot: plain food, exempt
    expect(leftOutByGate(pack, 'core').map((i) => i.id)).toEqual([]);
    expect(leftOutByGate(pack, 'full').map((i) => i.id)).toEqual(['I03', 'I20', 'I22', 'I28']);
    expect(stackKey({ mode: 'core', gate: true })).toBe('coreGated');
  });
  it('applies the latest dated change in effect, and ignores future ones', () => {
    const rows = [change({ effectiveDate: '2026-12-01', dose: 1.25 }), change({ effectiveDate: '2026-12-20', dose: 1.0 }), change({ ingredientId: 'I12', status: 'stopped', window: 'lunch' })];
    const items = activeStack(pack, { mode: 'full', gate: true }, rows, '2026-12-09');
    expect(items.find((i) => i.ingredient.id === 'I07')?.doseG).toBe(1.25);
    expect(items.find((i) => i.ingredient.id === 'I12')).toBeUndefined();
    expect(activeStack(pack, { mode: 'full', gate: true }, rows, '2026-12-21').find((i) => i.ingredient.id === 'I07')?.doseG).toBe(1.0);
  });
  it('splits beta-alanine between breakfast and lunch, and a change can move an item', () => {
    const plan = doseWindows(activeStack(pack, { mode: 'full', gate: true }, [change({ window: 'breakfast' })], '2026-12-09'));
    expect(plan.get('breakfast')?.find((x) => x.item.ingredient.id === 'I02')?.doseG).toBe(2);
    expect(plan.get('lunch')?.find((x) => x.item.ingredient.id === 'I02')?.doseG).toBe(2);
    expect(plan.get('breakfast')?.some((x) => x.item.ingredient.id === 'I07')).toBe(true);
    expect(plan.get('winddown')?.some((x) => x.item.ingredient.id === 'I07')).toBe(false);
  });
  it('limit flags rank nutrients by their share of the strictest UL, with the same totals as the workbook', () => {
    const items = activeStack(pack, { mode: 'full', gate: true }, [], '2026-12-09');
    const flags = limitFlags(pack, items);
    expect(flags[0]!.ratio).toBeGreaterThanOrEqual(flags[1]!.ratio);
    const mg = flags.find((f) => f.limit.nutrientId === 'magnesium')!;
    expect(mg.total).toBeCloseTo(pack.checks.stackTotals.magnesium!.fullGated, 6);
  });
  it('names the nutrient behind an ingredient’s upper-limit risk', () => {
    expect(keyNutrient(pack, 'I07')?.nutrientId).toBe('magnesium');
    expect(keyNutrient(pack, 'I12')?.nutrientId).toBe('zinc');
    expect(keyNutrient(pack, 'I11')?.nutrientId).toBe('vitamin_d');
    expect(keyNutrient(pack, 'I01')).toBeNull();
  });
  it('formats doses', () => {
    expect(formatDose(25)).toBe('25 g');
    expect(formatDose(0.25)).toBe('250 mg');
    expect(formatDose(0.00001)).toBe('10 µg');
  });
});
