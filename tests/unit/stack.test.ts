import { describe, expect, it } from 'vitest';
import { packStack, stackTotals, ulStatus } from '../../src/engine/stack';
import type { Limit, StackKey } from '../../src/data/pack-types';
import { pack } from './pack';

const KEYS: StackKey[] = ['coreGated', 'fullGated', 'core', 'full'];

describe('stack totals', () => {
  for (const key of KEYS) {
    it(`match Excel for the ${key} stack, every nutrient`, () => {
      const rows = stackTotals(pack, packStack(pack, key));
      expect(rows.length).toBe(pack.limits.length);
      for (const r of rows) {
        const excel = pack.checks.stackTotals[r.limit.nutrientId]![key];
        expect(r.total).toBeCloseTo(excel, 9);
      }
    });

    it(`give Excel's UL status for the ${key} stack (no diet entered)`, () => {
      for (const r of stackTotals(pack, packStack(pack, key))) {
        expect(r.status).toBe(pack.checks.stackStatus[r.limit.nutrientId]![key]);
      }
    });
  }

  it('adds EPA and DHA for the combined row', () => {
    const combined = pack.limits.find((l) => l.components?.length);
    expect(combined?.components).toEqual(['epa_20_5_n_3', 'dha_22_6_n_3']);
  });
});

describe('UL status rule', () => {
  const lim = (strictestUl: number | null, ulAppliesTo = 'Supplements'): Limit => ({
    nutrientId: 'x', label: 'X', unit: 'mg', usUl: null, efsaUl: null, strictestUl, ulAppliesTo, dv: null, note: null, source: null
  });
  it('follows the workbook thresholds', () => {
    expect(ulStatus(lim(null), 999)).toBe('No UL');
    expect(ulStatus(lim(250), 251)).toBe('Above UL');
    expect(ulStatus(lim(250), 200)).toBe('Near UL');
    expect(ulStatus(lim(250), 199.9)).toBe('Within UL');
  });
  it('adds diet only when the UL covers total intake', () => {
    expect(ulStatus(lim(100, 'Supplements'), 50, 60)).toBe('Within UL');
    expect(ulStatus(lim(100, 'Total intake'), 50, 60)).toBe('Above UL');
  });
});
