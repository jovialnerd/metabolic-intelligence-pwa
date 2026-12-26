import { describe, expect, it } from 'vitest';
import type { MarkerLog } from '../../src/data/db';
import { dexaAge, type DexaAgeInputs } from '../../src/engine/dexa';
import { bioAgeEntries, deltaText, dexaStatus } from '../../src/markers/bioage';
import { UNDATED } from '../../src/markers/dates';
import { METRICS } from '../../src/metrics/registry';

/**
 * Reference outputs from the old dashboard: calculateDEXAAge copied out of
 * Personalized_BioAge_CellHomeostasis.html and run in Node on these made-up inputs.
 * Each case reaches a different branch (above/below peak, T-score, TBS and hip bands,
 * low ALMI, symmetry, A/G, FMI, pillar clamps, the 35 % cap on the calendar-age pull).
 */
const DASHBOARD: [string, number, DexaAgeInputs, { age: number; boneAge: number; muscleAge: number; adiposeAge: number }][] = [
  ['typical below peak', 58, { bmdSpine: 1.1, bmdHip: 0.95, tScore: -0.5, tbs: 1.3, almi: 8, leanSym: 96, vat: 0.8, agRatio: 0.9, fmi: 5 }, { age: 45.9, boneAge: 43.2, muscleAge: 40, adiposeAge: 46 }],
  ['above peak everywhere', 58, { bmdSpine: 1.35, bmdHip: 1.05, tScore: 0.8, tbs: 1.4, almi: 9.6, leanSym: 98, vat: 0.25, agRatio: 0.7, fmi: 3 }, { age: 34.3, boneAge: 25, muscleAge: 25, adiposeAge: 25 }],
  ['osteopenic', 62, { bmdSpine: 0.85, bmdHip: 0.8, tScore: -1.8, tbs: 1.15, almi: 8, leanSym: 96, vat: 0.8, agRatio: 0.9, fmi: 5 }, { age: 57.5, boneAge: 83.2, muscleAge: 40, adiposeAge: 46 }],
  ['osteoporotic T', 70, { bmdSpine: 0.7, bmdHip: 0.7, tScore: -3, tbs: 1.1, almi: 8, leanSym: 96, vat: 0.8, agRatio: 0.9, fmi: 5 }, { age: 61.1, boneAge: 90, muscleAge: 40, adiposeAge: 46 }],
  ['sarcopenic', 72, { bmdSpine: 1.1, bmdHip: 0.95, tScore: -0.5, tbs: 1.3, almi: 6.6, leanSym: 88, vat: 0.8, agRatio: 0.9, fmi: 5 }, { age: 61.1, boneAge: 43.2, muscleAge: 79, adiposeAge: 46 }],
  ['symmetry 92', 55, { bmdSpine: 1.1, bmdHip: 0.95, tScore: -0.5, tbs: 1.3, almi: 8, leanSym: 92, vat: 0.8, agRatio: 0.9, fmi: 5 }, { age: 45.4, boneAge: 43.2, muscleAge: 41, adiposeAge: 46 }],
  ['high adipose', 50, { bmdSpine: 1.1, bmdHip: 0.95, tScore: -0.5, tbs: 1.3, almi: 8, leanSym: 96, vat: 1.8, agRatio: 1.3, fmi: 9 }, { age: 53, boneAge: 43.2, muscleAge: 40, adiposeAge: 90 }],
  ['clamp low pillars', 40, { bmdSpine: 1.6, bmdHip: 1.2, tScore: 2.5, tbs: 1.5, almi: 12, leanSym: 96, vat: 0.05, agRatio: 0.6, fmi: 2 }, { age: 28.2, boneAge: 25, muscleAge: 25, adiposeAge: 25 }],
  ['clamp high pillars', 85, { bmdSpine: 0.4, bmdHip: 0.5, tScore: -4.5, tbs: 0.95, almi: 5, leanSym: 80, vat: 3.5, agRatio: 1.8, fmi: 14 }, { age: 89.2, boneAge: 90, muscleAge: 90, adiposeAge: 90 }],
  ['tbs exactly 1.35 and T exactly 0', 45, { bmdSpine: 1.2, bmdHip: 1, tScore: 0, tbs: 1.35, almi: 8.5, leanSym: 96, vat: 0.4, agRatio: 0.8, fmi: 4 }, { age: 32.1, boneAge: 26, muscleAge: 30, adiposeAge: 30 }]
];

describe('DEXA age: dashboard parity', () => {
  it.each(DASHBOARD)('%s', (_name, age, inputs, want) => {
    expect(dexaAge(age, inputs)).toMatchObject(want);
  });

  it('pulls toward calendar age by 15 % to 35 %', () => {
    const near = dexaAge(45, DASHBOARD[0]![2]);
    expect(near.anchorWeight).toBeGreaterThanOrEqual(0.15);
    const far = dexaAge(90, DASHBOARD[7]![2]);
    expect(far.anchorWeight).toBe(0.35);
  });

  it('a T-score below −2.5 adds only the per-SD penalty, as in the dashboard', () => {
    const base = DASHBOARD[3]![2];
    const a = dexaAge(70, { ...base, tScore: -2.4, bmdSpine: 1.0, bmdHip: 0.95, tbs: 1.4 });
    const b = dexaAge(70, { ...base, tScore: -2.6, bmdSpine: 1.0, bmdHip: 0.95, tbs: 1.4 });
    expect(b.boneAge - a.boneAge).toBeCloseTo(0.8, 5);
  });
});

const row = (metric: string, date: string, value: number, extra: Partial<MarkerLog> = {}): MarkerLog => ({
  metric, date, value, unit: METRICS[metric]!.unit, source: 'dexa', tier: METRICS[metric]!.tier, ...extra
});

/** A made-up scan, matching DASHBOARD[0] once ALMI = 24.5 / 1.75² = 8.0. */
function scan(day: string): MarkerLog[] {
  return [
    row('dexa_bmd_spine', day, 1.1), row('dexa_bmd_hip', day, 0.95), row('dexa_t_score', day, -0.5), row('dexa_z_score', day, 0.3),
    row('dexa_tbs', day, 1.3), row('dexa_alm', day, 24.5), row('dexa_lean_sym', day, 96), row('dexa_vat', day, 0.8),
    row('dexa_ag_ratio', day, 0.9), row('dexa_fmi', day, 5)
  ];
}

describe('DEXA age from stored scans', () => {
  const man = { sex: 'male' as const, birthDate: '1968-06-01' }; // 58.0 y on 2026-06-01

  it('computes from one real scan and a measured height, at the age on the scan date', () => {
    const r = dexaStatus([...scan('2026-06-01'), row('height', '2020-01-01', 1.75, { source: 'withings' })], man, '2026-12-09');
    expect(r.status).toBe('measured');
    if (r.status !== 'measured') return;
    expect(r.almi).toBeCloseTo(8.0, 6);
    expect(r.result).toMatchObject(DASHBOARD[0]![3]);
    expect(r.scanDate).toBe('2026-06-01');
  });

  it('stays locked without a height, and says what is missing', () => {
    const r = dexaStatus(scan('2026-06-01'), man, '2026-12-09');
    expect(r).toMatchObject({ status: 'incomplete', have: 9, need: 10, missing: ['Height'] });
  });

  it('uses the latest complete scan; an older scan never fills a newer one’s gaps', () => {
    const rows = [...scan('2025-06-01'), ...scan('2026-06-01').filter((x) => x.metric !== 'dexa_tbs'), row('height', '2026-06-01', 1.75)];
    const r = dexaStatus(rows, man, '2026-12-09');
    expect(r).toMatchObject({ status: 'measured', scanDate: '2025-06-01' });
  });

  it('estimates never count, so the dashboard import alone shows no scan', () => {
    const rows = scan(UNDATED).map((x) => ({ ...x, source: 'dashboard', estimate: true }));
    expect(dexaStatus([...rows, row('height', UNDATED, 1.85, { source: 'dashboard' })], man, '2026-12-09').status).toBe('no-scan');
  });

  it('asks for a birth date before computing', () => {
    expect(dexaStatus([...scan('2026-06-01'), row('height', '2026-06-01', 1.75)], {}, '2026-12-09').status).toBe('needs-profile');
  });
});

describe('bio-age summary for Today', () => {
  const man = { sex: 'male' as const, birthDate: '1968-06-01' };

  it('lists only methods with a value, with the difference from calendar age on the scan day', () => {
    const e = bioAgeEntries([...scan('2026-06-01'), row('height', '2026-06-01', 1.75)], man, '2026-12-09');
    expect(e).toHaveLength(1);
    expect(e[0]).toMatchObject({ id: 'dexa', age: 45.9, kind: 'scan', date: '2026-06-01', heuristic: true });
    expect(e[0]!.delta).toBeCloseTo(45.9 - 21184 / 365.25, 6);
    expect(deltaText(e[0]!.delta)).toBe('12.1 y younger');
  });

  it('is empty when nothing is measured', () => {
    expect(bioAgeEntries(scan('2026-06-01'), man, '2026-12-09')).toEqual([]);
  });

  it('words the difference as the dashboard did, with half a year either side counted as the same', () => {
    expect(deltaText(-0.4)).toBe('Same as calendar');
    expect(deltaText(0.49)).toBe('Same as calendar');
    expect(deltaText(2.06)).toBe('2.1 y older');
    expect(deltaText(-8.44)).toBe('8.4 y younger');
  });
});
