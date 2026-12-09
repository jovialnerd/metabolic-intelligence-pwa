import { describe, expect, it } from 'vitest';
import type { MarkerLog } from '../../src/data/db';
import { CALERIE_MEN, kdmAge } from '../../src/engine/kdm';
import { snapshotObservations } from '../../src/legacy/values';
import { kdmStatus, phenoAgeStatus } from '../../src/markers/bioage';
import { UNDATED } from '../../src/markers/dates';
import { latestByMetric } from '../../src/markers/latest';
import { ageOn } from '../../src/markers/profile';
import { fromCanonical, METRICS, metricByName, toCanonical, unitsOf } from '../../src/metrics/registry';

describe('lab unit conversions (Young 1987 molar masses; Hoelzel 2004; Vølund 1993)', () => {
  const cases: [string, number, string, number][] = [
    ['creatinine', 1, 'mg/dL', 88.4],
    ['glucose', 90, 'mg/dL', 4.996],
    ['hba1c', 48, 'mmol/mol', 6.543],
    ['insulin', 10, 'µIU/mL', 60],
    ['vitamin_d_25oh', 30, 'ng/mL', 74.88],
    ['testosterone', 400, 'ng/dL', 13.869],
    ['urea', 14, 'mg/dL BUN', 4.998],
    ['total_cholesterol', 200, 'mg/dL', 5.173],
    ['triglycerides', 150, 'mg/dL', 1.694],
    ['uric_acid', 6, 'mg/dL', 356.9],
    ['b12', 400, 'pg/mL', 295.1],
    ['free_t4', 1.2, 'ng/dL', 15.45],
    ['albumin', 4.5, 'g/dL', 45],
    ['crp', 0.1, 'mg/dL', 1]
  ];
  it.each(cases)('%s: %d %s', (id, typed, unit, canonical) => {
    expect(toCanonical(id, typed, unit)).toBeCloseTo(canonical, 1);
    expect(fromCanonical(id, toCanonical(id, typed, unit), unit)).toBeCloseTo(typed, 9);
  });
  it('every accepted unit of every metric round-trips', () => {
    for (const id of Object.keys(METRICS)) {
      for (const u of unitsOf(id)) {
        const [lo, hi] = METRICS[id]!.range;
        const v = (lo + hi) / 2;
        expect(toCanonical(id, fromCanonical(id, v, u), u)).toBeCloseTo(v, 6);
      }
    }
  });
  it('Lp(a) is never converted between mg/dL and nmol/L', () => {
    expect(() => toCanonical('lpa_nmol', 50, 'mg/dL')).toThrow(/not accepted/);
  });
  it('finds metrics by the names a lab report uses', () => {
    expect(metricByName('hs-CRP')?.id).toBe('crp');
    expect(metricByName('BUN')?.id).toBe('urea');
    expect(metricByName('Lp(a)')?.id).toBe('lpa_nmol');
    expect(metricByName('25(OH)D')?.id).toBe('vitamin_d_25oh');
    expect(metricByName('nonsense')).toBeUndefined();
  });
});

/** The CALERIE men's expected value of each marker at an age, in the set's own units. */
function expectedAt(age: number): Record<string, number> {
  return Object.fromEntries(
    CALERIE_MEN.parameters.map((p) => {
      const y = p.intercept + p.slope * age;
      return [p.id, p.transform === 'ln1p' ? Math.expm1(y) : y];
    })
  );
}

describe('KDM, CALERIE men', () => {
  it('a man whose markers sit on the reference line gets his own age', () => {
    expect(kdmAge(55, expectedAt(55), CALERIE_MEN)).toEqual({ status: 'computed', age: expect.closeTo(55, 9), markersUsed: 10 });
  });
  it('markers typical of a 70-year-old pull a 55-year-old older, weighted by s_BA', () => {
    const r = kdmAge(55, expectedAt(70), CALERIE_MEN);
    expect(r.status === 'computed' && r.age).toBeGreaterThan(57);
    expect(r.status === 'computed' && r.age).toBeLessThan(70);
  });
  it('needs all ten markers', () => {
    const v = expectedAt(55);
    delete v.uric_acid;
    expect(kdmAge(55, v, CALERIE_MEN).status).toBe('too-few-markers');
  });
});

const row = (metric: string, date: string, value: number, extra: Partial<MarkerLog> = {}): MarkerLog => ({
  metric, date, value, unit: METRICS[metric]!.unit, source: 'lab', tier: METRICS[metric]!.tier, ...extra
});

/** A full draw for an average 55-year-old man, stored in the app's units. */
function averageDraw(day: string): MarkerLog[] {
  const e = expectedAt(55);
  const glucoseMgdl = e.hba1c_from_glucose! * 28.7 - 46.7;
  return [
    row('albumin', day, toCanonical('albumin', e.albumin!, 'g/dL')),
    row('alp', day, e.alp!),
    row('urea', day, toCanonical('urea', e.bun!, 'mg/dL BUN')),
    row('creatinine', day, toCanonical('creatinine', e.creatinine!, 'mg/dL')),
    row('crp', day, toCanonical('crp', e.crp!, 'mg/dL')),
    row('glucose', day, toCanonical('glucose', glucoseMgdl, 'mg/dL')),
    row('total_cholesterol', day, toCanonical('total_cholesterol', e.total_cholesterol!, 'mg/dL')),
    row('uric_acid', day, toCanonical('uric_acid', e.uric_acid!, 'mg/dL')),
    row('wbc', day, e.wbc!),
    row('bp_systolic', '2026-03-20', e.sbp!, { source: 'withings' })
  ];
}

describe('bio-age methods unlock only on one complete real draw', () => {
  const man = { sex: 'male' as const, birthDate: '1971-03-11' };
  it('KDM: measured from stored values; a home BP within 30 days counts', () => {
    const r = kdmStatus(averageDraw('2026-03-11'), man, '2026-12-09');
    expect(r.status).toBe('measured');
    expect(r.status === 'measured' && r.age).toBeCloseTo(55, 2);
  });
  it('KDM: an estimate or a missing marker keeps it locked, and says what is missing', () => {
    const rows = averageDraw('2026-03-11').map((r) => (r.metric === 'albumin' ? { ...r, estimate: true } : r)).filter((r) => r.metric !== 'uric_acid');
    const r = kdmStatus(rows, man, '2026-12-09');
    expect(r).toMatchObject({ status: 'incomplete', have: 8, need: 10, missing: ['Albumin', 'Uric acid'] });
  });
  it('KDM: BP more than 30 days from the draw does not count', () => {
    const rows = averageDraw('2026-03-11').map((r) => (r.metric === 'bp_systolic' ? { ...r, date: '2026-05-01' } : r));
    expect(kdmStatus(rows, man, '2026-12-09')).toMatchObject({ status: 'incomplete', missing: ['Systolic blood pressure'] });
  });
  it('KDM asks for sex, and does not use the unchecked women’s rows', () => {
    expect(kdmStatus([], {}, '2026-12-09').status).toBe('needs-profile');
    expect(kdmStatus(averageDraw('2026-03-11'), { sex: 'female', birthDate: '1971-01-01' }, '2026-12-09').status).toBe('needs-profile');
  });
});

describe('BioAge dashboard values', () => {
  const snap = {
    kind: 'bioage' as const, title: 't', fileName: 'b.html', importedAt: '2026-12-01T10:00:00Z', protocol: [], consts: {},
    inputs: {
      in_age: { value: '65' }, in_creatinine: { value: '104' }, in_glucose: { value: '5.3' }, in_wbc: { value: '4.6' }, in_lymph: { value: '1.2' },
      in_albumin: { value: '4.5', default: '4.5' }, in_alp: { value: '72', default: '60' }, in_bmd_spine: { value: '1.2' }, in_weight: { value: '86' }, in_hgb: { value: '' }
    }
  };
  const obs = snapshotObservations(snap);
  const by = Object.fromEntries(obs.map((o) => [o.metric, o]));
  it('are undated, converted, and keep what was typed', () => {
    expect(obs.every((o) => o.date === UNDATED && o.source === 'dashboard')).toBe(true);
    expect(by.albumin).toMatchObject({ value: 45, originalValue: 4.5, originalUnit: 'g/dL', estimate: true });
    expect(by.creatinine).toMatchObject({ value: 104, tier: 'R' });
    expect(by.creatinine!.estimate).toBeUndefined();
    expect(by.hemoglobin).toBeUndefined();
  });
  it('a PhenoAge field changed from its default counts as typed; DEXA is an estimate', () => {
    expect(by.alp!.estimate).toBeUndefined();
    expect(by.dexa_bmd_spine).toMatchObject({ tier: 'S', estimate: true });
  });
  it('count toward PhenoAge only where they are not defaults (creatinine, glucose, WBC, lymphocytes, typed ALP)', () => {
    const rows = obs.map((o) => ({ ...o }) as MarkerLog);
    const r = phenoAgeStatus(rows, { ageAt: { age: 65, on: '2026-12-01' } }, '2026-12-09');
    expect(r).toMatchObject({ status: 'incomplete', have: 5, need: 9 });
  });
  it('lose to any dated value of the same metric', () => {
    const rows = [row('creatinine', UNDATED, 104, { source: 'dashboard', id: 9 }), row('creatinine', '2025-01-01', 98, { id: 1 })];
    expect(latestByMetric(rows).get('creatinine')?.value).toBe(98);
  });
});

describe('profile age', () => {
  it('from a birth date, or from the dashboard age and its import day', () => {
    expect(ageOn({ birthDate: '1961-06-15' }, '2026-06-15')).toBeCloseTo(65, 2);
    expect(ageOn({ ageAt: { age: 65, on: '2026-01-01' } }, '2027-01-01')).toBeCloseTo(66, 2);
    expect(ageOn({}, '2026-01-01')).toBeNull();
  });
});

import { dietNutrients, kcalCheck, usualDiet } from '../../src/markers/diet';
import { INPUT_SOURCES, sourceState } from '../../src/markers/inputs';

describe('usual diet', () => {
  const d = (metric: string, date: string, value: number, source: string) => row(metric, date, value, { source, tier: 'F' });
  it('averages the latest 7 food-tracker days when they are newer than typed averages', () => {
    const rows = [
      ...Array.from({ length: 9 }, (_, i) => d('diet_zinc', `2026-12-0${i + 1}`, i < 2 ? 100 : 10, 'nutrition')),
      d('diet_zinc', '2026-11-01', 50, 'diet')
    ];
    const u = usualDiet(rows);
    expect(u).toMatchObject({ basis: 'days', days: 7, first: '2026-12-03', last: '2026-12-09' });
    expect(dietNutrients(u)).toEqual({ zinc: 10 });
  });
  it('else uses the latest typed averages, and flags macros that do not add up', () => {
    const rows = [d('diet_kcal', '2026-12-01', 2000, 'diet'), d('diet_protein', '2026-12-01', 140, 'diet'), d('diet_carbs', '2026-12-01', 320, 'diet'), d('diet_fat', '2026-12-01', 90, 'diet')];
    const u = usualDiet(rows);
    expect(u.basis).toBe('entered');
    expect(kcalCheck(u)).toEqual({ fromMacros: 2650, entered: 2000 });
  });
});

describe('inputs hub status', () => {
  const labs = INPUT_SOURCES.find((s) => s.id === 'labs')!;
  it('fresh, due, overdue by the source’s own clock; undated and estimates named', () => {
    expect(sourceState(labs, [row('albumin', '2026-11-01', 43)], [], [], '2026-12-09').status).toBe('fresh');
    expect(sourceState(labs, [row('albumin', '2026-06-01', 43)], [], [], '2026-12-09').status).toBe('due');
    expect(sourceState(labs, [row('albumin', '2026-03-11', 43)], [], [], '2026-12-09').status).toBe('overdue');
    expect(sourceState(labs, [row('albumin', UNDATED, 43, { source: 'dashboard' })], [], [], '2026-12-09').status).toBe('undated');
    const dexa = INPUT_SOURCES.find((s) => s.id === 'dexa')!;
    expect(sourceState(dexa, [row('dexa_t_score', UNDATED, -0.1, { source: 'dashboard', estimate: true })], [], [], '2026-12-09').status).toBe('estimates');
    expect(sourceState(dexa, [], [], [], '2026-12-09').status).toBe('none');
  });
});
