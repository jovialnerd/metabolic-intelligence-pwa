import { describe, expect, it } from 'vitest';
import pack from '../../src/content/science-v1.json';
import { ageRefs, almi, coldOnStrengthDays, homaIr, isStrength, outsideStudied, refFor, stsPowerRel, valueAt, YOUNG_AGE, type Claim, type Science, type ScienceRef } from '../../src/content/science';
import { ageRefText, comparable } from '../../src/screens/AgeRef';
import type { MarkerLog } from '../../src/data/db';
import { METRICS } from '../../src/metrics/registry';
import { MEASURABLE, SPECIALTY, UNMEASURED } from '../../src/markers/systems';

const s = pack as unknown as Science;
const text = JSON.stringify(pack);
const claims: Claim[] = [
  ...s.systems.flatMap((x) => x.science ?? []),
  ...s.goals.flatMap((g) => [...g.why.science, ...g.do]),
  ...s.interventions.flatMap((i) => i.science)
];

// The science foundation ships in the public app (1.10.0-alpha.19): sourced, versioned, nothing personal.
describe('science pack: shape and sources', () => {
  it('is versioned and holds the reference values, 20 systems, the power goal and the cold-water rule', () => {
    expect(s.version).toBe(1);
    expect(Object.keys(pack).sort()).toEqual(['checkNote', 'date', 'goals', 'grades', 'interventions', 'ranges', 'references', 'sources', 'systems', 'typicalNote', 'version']);
    expect(s.systems).toHaveLength(20);
    expect(s.systems.filter((x) => x.sourced).map((x) => x.id).sort()).toEqual(['ampk', 'autophagy', 'hormones', 'mito', 'mtor', 'nad', 'nfkb', 'sirtuins']);
    expect(s.goals.map((g) => g.id)).toEqual(['power']);
    expect(s.interventions.map((i) => i.id)).toEqual(['cold']);
  });

  it('uses the same 20 system ids as Markers › Systems, so every name there opens a page', () => {
    expect(s.systems.map((x) => x.id).sort()).toEqual([...MEASURABLE, ...SPECIALTY, ...UNMEASURED].map((x) => x.id).sort());
  });

  it('names only metrics the app stores', () => {
    const ids = [...s.references.flatMap((r) => r.metrics), ...s.systems.flatMap((x) => x.markers), ...s.goals.flatMap((g) => g.measure.map((m) => m.metric))];
    for (const id of ids) expect(METRICS[id], id).toBeDefined();
    expect(new Set(s.references.flatMap((r) => r.metrics)).size).toBe(s.references.flatMap((r) => r.metrics).length);
  });

  it('cites a listed source with a link for every claim and every reference; grades are A to D', () => {
    for (const c of claims) {
      expect(c.sources.length, c.text).toBeGreaterThan(0);
      for (const id of c.sources) expect(s.sources[id], id).toBeDefined();
      if (c.grade) expect(['A', 'B', 'C', 'D']).toContain(c.grade);
    }
    for (const r of s.references) expect(s.sources[r.source], r.id).toBeDefined();
    for (const src of Object.values(s.sources)) expect(src.url).toMatch(/^https:\/\/(doi\.org\/10\.|www150\.statcan\.gc\.ca\/)/);
  });

  it('marks the Statistics Canada values as being checked, and as typical values rather than healthy ranges', () => {
    const statcan = s.references.filter((r) => r.source === 'statcan2013');
    expect(statcan.length).toBe(16);
    for (const r of statcan) expect(r.check, r.id).toBe(true);
    expect(statcan.filter((r) => r.typical).length).toBe(13);
  });
});

describe('science pack: the content rules', () => {
  it('carries nothing personal', () => {
    expect(text).not.toMatch(/\b(my|mine|Nova)\b/i);
    for (const banned of ['"inputs"', '"protocol"', 'SUPP_MAP', 'MATCH_DAY', 'in_age', 'in_weight']) expect(text).not.toContain(banned);
  });

  it('is gender agnostic: no sex-specific wording or values', () => {
    expect(text).not.toMatch(/\b(men|women|man|woman|male|female|males|females|sex|sexes|gender|estrogen|oestrogen|estradiol|menopaus\w*|menstru\w*|prostate|PSA)\b/i);
  });

  it('has no fixed older reference age: every reference reads at 25 and at any adult age', () => {
    expect(text).not.toMatch(/\b(at|vs) (33|65)\b|\b33 vs\b/);
    for (const r of s.references.filter((x) => !x.none)) {
      const y = valueAt(r, YOUNG_AGE)!;
      expect(y, r.id).not.toBeNull();
      expect(y.nearest, `${r.id} has no band holding 25`).toBe(false);
      for (const age of [20, 33, 47, 58, 65, 79]) expect(valueAt(r, age), `${r.id} at ${age}`).not.toBeNull();
    }
  });

  it('has bands that do not overlap or leave gaps, in order', () => {
    for (const r of s.references.filter((x) => x.bands)) {
      const b = r.bands!;
      for (let i = 1; i < b.length; i++) expect(b[i]![0], r.id).toBe(b[i - 1]![1] + 1);
      if (r.upper) expect(r.upper).toHaveLength(b.length);
    }
  });
});

const ref = (id: string) => s.references.find((r) => r.id === id) as ScienceRef;

describe('reading a reference at an age', () => {
  it('takes the band that holds the whole age', () => {
    expect(valueAt(ref('vo2max'), 25)).toEqual({ label: '20–29', value: 42.8, nearest: false });
    expect(valueAt(ref('vo2max'), 59.9)).toEqual({ label: '50–59', value: 28, nearest: false });
    expect(valueAt(ref('vo2max'), 60)).toEqual({ label: '60–69', value: 24.1, nearest: false });
  });
  it('falls back to the nearest band outside the source, and says so', () => {
    expect(valueAt(ref('vo2max'), 84)).toEqual({ label: '70–79', value: 21.4, nearest: true });
    expect(valueAt(ref('rmssd'), 22)).toEqual({ label: '25–34', value: 41.3, nearest: true });
    expect(valueAt(ref('glucose'), 18)).toEqual({ label: '20–39', value: 4.8, nearest: true });
  });
  it('names open-ended bands and reads a second value where the source gives one', () => {
    expect(valueAt(ref('pwv'), 25)!.label).toBe('under 30');
    expect(valueAt(ref('pwv'), 88)).toEqual({ label: '70+', value: 10.6, nearest: false });
    expect(valueAt(ref('hba1c'), 57)).toEqual({ label: '55–59', value: 5.44, upper: 6.0, nearest: false });
  });
  it('reads grip at the nearest 5-year age', () => {
    expect(valueAt(ref('grip'), 25)).toEqual({ label: 'at 25', value: 39, nearest: false });
    expect(valueAt(ref('grip'), 56.9)).toEqual({ label: 'at 55', value: 37.5, nearest: false });
    expect(valueAt(ref('grip'), 58)).toEqual({ label: 'at 60', value: 36, nearest: false });
  });
  it('gives both references, one line when the age shares the age-25 band, and none without an age', () => {
    expect(ageRefs(ref('sbp'), 31)!.same).toBe(true);
    expect(ageRefs(ref('sbp'), 56)).toMatchObject({ young: { value: 105 }, yours: { value: 113, label: '40–59' }, same: false });
    expect(ageRefs(ref('sbp'), null)!.yours).toBeNull();
  });
  it('writes the line every screen shows', () => {
    expect(ageRefText(ref('vo2max'), 56)).toBe('Age 25 · 42.8 · your age, 50–59 · 28 mL/kg/min');
    expect(ageRefText(ref('glucose'), 30)).toBe('Typical at 25 and your age, 20–39 · 4.8 mmol/L');
    expect(ageRefText(ref('almi'), null)).toBe("ALMI: Age 25 · 8.22 kg/m² · add your birth date in Profile for your age's value");
    expect(ageRefText(ref('vo2max'), 84)).toContain('your age, 70–79, nearest band');
    expect(ageRefText(ref('testosterone'), 56)).toMatch(/^No single adult reference/);
  });
  it('maps each marker to one reference', () => {
    expect(refFor(s, 'hrv_rmssd_night')!.id).toBe('rmssd');
    expect(refFor(s, 'dexa_alm')!.derive).toBe('almi');
    expect(refFor(s, 'fat_pct')).toBeUndefined();
  });
});

describe('the measures behind the goal path and the cold rule', () => {
  it('works out relative chair-rise power with Alcazar 2021’s equation', () => {
    // 0.9 · 9.81 · (1.80 · 0.5 − 0.45) / ((30 / 15) · 0.5) = 3.97305 W/kg
    expect(stsPowerRel(15, 1.8, 0.45)).toBeCloseTo(3.97305, 5);
    expect(stsPowerRel(20, 1.7, 0.43)).toBeCloseTo((0.9 * 9.81 * 0.42) / (1.5 * 0.5), 10);
    expect(stsPowerRel(0, 1.8, 0.45)).toBeNull();
    expect(stsPowerRel(15, 0.8, 0.45)).toBeNull();
    expect(METRICS.sts_power_rel).toMatchObject({ unit: 'W/kg', tier: 'F' });
  });
  it('works out ALMI from DXA lean mass and height', () => {
    expect(almi(25, 1.8)).toBeCloseTo(7.716, 3);
  });
  it('finds days with cold water and a strength session', () => {
    const days = coldOnStrengthDays([
      { start: '2026-12-14T07:00:00', kind: 'strength' }, { start: '2026-12-14T19:00:00', kind: 'cold' },
      { start: '2026-12-12T18:00:00', kind: 'polar:Strength training' }, { start: '2026-12-12T20:00:00', kind: 'contrast' },
      { start: '2026-12-13T19:00:00', kind: 'cold' }, { start: '2026-12-13T10:00:00', kind: 'polar:Beach volley' }
    ]);
    expect(days).toEqual(['2026-12-14', '2026-12-12']);
    expect(isStrength('polar:Beach volley')).toBe(false);
  });
  it('says when the user is outside the ages a study included', () => {
    expect(outsideStudied({ ages: [20, 26] }, 56)).toBe(true);
    expect(outsideStudied({ ages: [20, 26] }, 26.5)).toBe(false);
    expect(outsideStudied({}, 56)).toBe(false);
    expect(outsideStudied({ ages: [20, 26] }, null)).toBe(false);
  });
});

import { CAPACITIES } from '../../src/health/capacities';

describe('Health Score capacities (1.10.0-alpha.19)', () => {
  it('measure with stored metrics and point at real system pages', () => {
    expect(CAPACITIES).toHaveLength(8);
    for (const c of CAPACITIES) {
      for (const id of c.metrics) expect(METRICS[id], id).toBeDefined();
      for (const id of c.systems) expect(s.systems.some((x) => x.id === id), `${c.id} → ${id}`).toBe(true);
    }
  });
  it('every capacity starts with a measure that has published values by age (1.10.0-alpha.26)', () => {
    for (const c of CAPACITIES) {
      const ref = refFor(s, c.metrics[0]!);
      expect(ref && !ref.none, c.id).toBe(true);
      expect(ageRefs(ref!, 56)?.young.value, c.id).toBeGreaterThan(0);
    }
    expect(CAPACITIES.map((c) => c.metrics[0])).toEqual(['vo2max_fitness_test', 'grip_strength', 'sts_30s', 'rmssd_supine', 'dexa_alm', 'insulin', 'single_leg_stance_ec', 'gait_speed_max']);
  });

  it('keeps the measure each capacity had before as a fallback, so a reading already entered still counts', () => {
    const by = Object.fromEntries(CAPACITIES.map((c) => [c.id, c.metrics]));
    expect(by.strength).toContain('isometric_pull');
    expect(by.power).toEqual(expect.arrayContaining(['sts_power_rel', 'cmj_height']));
    expect(by.metabolic).toContain('lactate_threshold_hr');
    expect(by.injury).toContain('joints');
  });

  it('reads the new references as the papers give them: midpoints of the two groups', () => {
    const at = (id: string, age: number) => valueAt(s.references.find((r) => r.id === id)!, age)!.value;
    // Suetta 2019 Table 7 (30 s chair stands): 20–29 men 26.07, women 27.09; 50–59 men 23.30, women 22.18
    expect(at('sts30', 25)).toBe(26.6);
    expect(at('sts30', 56)).toBe(22.7);
    // Suetta 2019 Table 6 (maximal gait speed): 50–59 men 2.63, women 2.49
    expect(at('gaitmax', 56)).toBe(2.56);
    // Springer 2007 Table 1 (eyes closed, best of 3): 18–39 men 16.9, women 13.1; 50–59 men 8.6, women 7.9
    expect(at('sls', 25)).toBe(15);
    expect(at('sls', 56)).toBe(8.25);
    // Gayoso-Diz 2013 Table 2 (without diabetes): men 2.1, women 1.9, one value for every adult age
    expect(at('homa', 25)).toBe(2);
    expect(at('homa', 80)).toBe(2);
  });

  it('works out HOMA-IR from fasting insulin and the glucose of the same draw', () => {
    // 10 µU/mL = 60 pmol/L; with glucose 5.0 mmol/L: 10 × 5.0 / 22.5 = 2.22
    expect(homaIr(60, 5)).toBeCloseTo(2.222, 3);
    const ref = s.references.find((r) => r.id === 'homa')!;
    const insulin = { metric: 'insulin', date: '2026-11-03', value: 60, unit: 'pmol/L', source: 'labs', tier: 'R' } as MarkerLog;
    const glucose = (date: string) => ({ metric: 'glucose', date, value: 5, unit: 'mmol/L', source: 'labs', tier: 'R' }) as MarkerLog;
    expect(comparable(ref, insulin, new Map(), [glucose('2026-11-03')])).toBeCloseTo(2.222, 3);
    // A glucose from another day is not the same draw: no HOMA-IR
    expect(comparable(ref, insulin, new Map(), [glucose('2026-11-04')])).toBeNull();
  });
});
