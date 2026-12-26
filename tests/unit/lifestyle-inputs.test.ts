import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { runEngine } from '../../src/lifestyle/engine';
import {
  ageOn,
  BALANCE_SPORTS,
  CHECKIN_KEYS,
  buildProfileInputs,
  defaultGoals,
  HABIT_KEYS,
  MAPPED,
  NOT_MAPPED,
  SAFETY_KEYS,
  sportOf,
  type AdapterData,
  type AdapterLog,
  type AdapterSession,
  type LifestyleAnswer
} from '../../src/lifestyle/inputs';
import type { LifestylePack } from '../../src/lifestyle/types';
import { LIFESTYLE_ANSWERS } from '../../scripts/demo-kit';
import { metric } from '../../src/metrics/registry';

/**
 * Phase 1 (lifestyle strategy, 23 December 2026): the input adapter turns the app's own rows into the workbook's
 * profile inputs. All data here is made up.
 */
const pack = JSON.parse(readFileSync('staging-data/lifestyle-v05.json', 'utf8')) as LifestylePack;
const TODAY = '2026-12-21';

const day = (n: number) => {
  const d = new Date(`${TODAY}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - n);
  return d.toISOString().slice(0, 10);
};
const log = (metric: string, daysAgo: number, value: number, extra: Partial<AdapterLog> = {}): AdapterLog => ({ metric, date: day(daysAgo), value, source: 'test', ...extra });
const nightly = (metric: string, n: number, f: (i: number) => number) => Array.from({ length: n }, (_, i) => log(metric, i, f(i)));
const empty = (over: Partial<AdapterData> = {}): AdapterData => ({ today: TODAY, birthDate: '1961-05-04', goals: ['Healthy long life', 'No goal set'], logs: [], sessions: [], answers: [], ...over });
const run = (over: Partial<AdapterData>) => buildProfileInputs(pack, empty(over));

/** A full made-up person: every mapped input has data. */
function fullPerson(): AdapterData {
  const logs: AdapterLog[] = [
    log('hba1c', 30, 5.6), log('glucose', 30, 5.2), log('insulin', 30, 54), log('ldl', 30, 3.1), log('apob', 30, 0.95),
    log('triglycerides', 30, 1.2), log('hdl', 30, 1.4), log('crp', 30, 1.1), log('alt', 30, 28), log('ast', 30, 26),
    log('platelets', 30, 240), log('egfr', 30, 88), log('ferritin', 30, 120), log('vitamin_d_25oh', 30, 70),
    log('b12', 30, 400), log('hemoglobin', 30, 150),
    log('dexa_t_score', 200, -0.8), log('dexa_z_score', 200, 0.1), log('dexa_vat', 200, 1.1), log('dexa_vat', 560, 1.25),
    log('hrr_1min', 40, 28), log('height', 900, 1.78), log('weight', 3, 80),
    ...nightly('bp_systolic', 20, () => 128),
    ...nightly('hr_supine', 14, () => 56),
    ...nightly('steps', 28, () => 8500),
    ...nightly('sleep_duration', 14, () => 7 * 3600),
    ...nightly('sleep_efficiency', 14, () => 90),
    ...nightly('sleep_start', 14, (i) => (i % 2 ? 1380 : 1410)),
    ...nightly('hrv_rmssd_night', 67, (i) => (i < 7 ? 50 : i % 2 ? 52 : 48)),
    ...nightly('diet_protein', 14, () => 120),
    ...nightly('diet_fibre', 14, () => 28)
  ];
  const sessions: AdapterSession[] = [0, 7, 14, 21].flatMap((d) => [
    { start: `${day(d)}T07:00:00`, kind: 'polar:Strength training', durationMin: 50 },
    { start: `${day(d + 2)}T07:00:00`, kind: 'hc:Running', durationMin: 40, perceivedLoad: 40 * 7 }
  ]);
  const answers: LifestyleAnswer[] = [
    ...Object.keys(HABIT_KEYS).map((key) => ({ key, value: key === 'waist' ? 89 : key === 'veg' ? 450 : key === 'upf' ? 25 : key === 'daylight' ? 40 : key === 'screens' ? 60 : 0, date: day(10) })),
    ...Object.keys(SAFETY_KEYS).map((key) => ({ key, value: 'No' as const, date: day(10) })),
    // the monthly check-in (set C), mapped since pack v05
    ...CHECKIN_KEYS.map((key) => ({ key, value: 1, date: day(10) }))
  ];
  return empty({ logs, sessions, answers });
}

describe('lifestyle input adapter', () => {
  it('splits the 78 workbook inputs into mapped and not mapped, with nothing left over', () => {
    const ids = pack.inputs.map((i) => i.id);
    for (const id of Object.keys(NOT_MAPPED)) expect(ids).toContain(id);
    expect(MAPPED(pack).length + Object.keys(NOT_MAPPED).length).toBe(ids.length);
    // 43 since pack v05: PHQ-2, GAD-2 and the ONS loneliness question; the skin reading is not mapped yet
    expect(MAPPED(pack)).toHaveLength(43);
    expect(NOT_MAPPED.saf).toBeTruthy();
  });

  it('fills every mapped input for a person with all kinds of data, inside the plausible ranges', () => {
    const r = buildProfileInputs(pack, fullPerson());
    expect(Object.keys(r.inputs.values).sort()).toEqual(MAPPED(pack).sort());
    expect(r.dropped).toEqual({});
    for (const id of MAPPED(pack)) expect(r.provenance[id]?.from).toBeTruthy();
    expect(r.inputs.age).toBe(65);
    expect(Object.keys(r.inputs.flags).sort()).toEqual(Object.values(SAFETY_KEYS).sort());
  });

  it('uses only safety-flag labels that the pack has', () => {
    const labels = new Set(pack.flags.filter((f) => !f.derived).map((f) => f.label));
    for (const l of Object.values(SAFETY_KEYS)) expect(labels.has(l)).toBe(true);
  });

  it('works out age in whole years', () => {
    expect(ageOn('1961-05-04', '2026-05-03')).toBe(64);
    expect(ageOn('1961-05-04', '2026-05-04')).toBe(65);
    expect(run({ birthDate: null }).inputs.age).toBeNull();
    // The old dashboard's age, until a birth date is entered.
    expect(run({ birthDate: null, ageAt: { age: 60, on: '2025-12-20' } }).inputs.age).toBe(61);
  });

  it('takes the latest lab within 12 months and skips older, removed and future rows', () => {
    const r = run({ logs: [log('ldl', 400, 4.0), log('ldl', 200, 3.0), log('ldl', 100, 2.5, { removed: true }), log('ldl', -5, 9)] });
    expect(r.inputs.values.ldl).toBe(3);
    expect(r.provenance.ldl).toMatchObject({ from: 'Labs', date: day(200) });
    expect(run({ logs: [log('ldl', 400, 4.0)] }).inputs.values.ldl).toBeUndefined();
  });

  it('works out HOMA-IR from glucose and insulin of the same draw (Matthews 1985)', () => {
    // 5.0 mmol/L × 10 µU/mL / 22.5 = 2.222; insulin is stored as 60 pmol/L.
    expect(run({ logs: [log('glucose', 5, 5.0), log('insulin', 5, 60)] }).inputs.values.homa).toBeCloseTo(2.222, 3);
    // The pmol/L factor is the registry's, both ways.
    expect(metric('insulin').units?.['µIU/mL']).toBe(6);
    expect((10 * 6) / 6).toBe(10);
    // Different days: no HOMA-IR.
    expect(run({ logs: [log('glucose', 5, 5.0), log('insulin', 6, 60)] }).inputs.values.homa).toBeUndefined();
  });

  it('works out FIB-4 with the age at the draw (Sterling 2006)', () => {
    const r = run({ birthDate: '1966-12-01', logs: [log('ast', 0, 30), log('alt', 0, 25), log('platelets', 0, 250)] });
    // 60 × 30 / (250 × √25) = 1.44
    expect(r.inputs.values.fib4).toBeCloseTo(1.44, 6);
    expect(run({ logs: [log('ast', 0, 30), log('alt', 1, 25), log('platelets', 0, 250)] }).inputs.values.fib4).toBeUndefined();
    expect(run({ birthDate: null, logs: [log('ast', 0, 30), log('alt', 0, 25), log('platelets', 0, 250)] }).inputs.values.fib4).toBeUndefined();
  });

  it('averages home blood pressure over 28 days', () => {
    const r = run({ logs: [log('bp_systolic', 1, 120), log('bp_systolic', 2, 130), log('bp_systolic', 40, 180)] });
    expect(r.inputs.values.hbp).toBe(125);
    expect(r.provenance.hbp?.n).toBe(2);
  });

  it('works out BMI and waist-to-height from weight, height and the waist answer', () => {
    const r = run({ logs: [log('height', 800, 1.8), log('weight', 2, 81)], answers: [{ key: 'waist', value: 90, date: day(3) }] });
    expect(r.inputs.values.bmi).toBe(25);
    expect(r.inputs.values.whtr).toBe(0.5);
    expect(run({ logs: [log('weight', 2, 81)] }).inputs.values.bmi).toBeUndefined();
  });

  it('gives visceral fat as the change between the two latest scans', () => {
    expect(run({ logs: [log('dexa_vat', 10, 0.9), log('dexa_vat', 400, 1.0)] }).inputs.values.vat).toBeCloseTo(-10, 6);
    expect(run({ logs: [log('dexa_vat', 10, 0.9)] }).inputs.values.vat).toBeUndefined();
  });

  it('needs 5 of the last 14 nights for sleep, and turns seconds into hours', () => {
    expect(run({ logs: nightly('sleep_duration', 5, () => 6.5 * 3600) }).inputs.values.sleep).toBe(6.5);
    expect(run({ logs: nightly('sleep_duration', 4, () => 6.5 * 3600) }).inputs.values.sleep).toBeUndefined();
  });

  it('measures bedtime spread across midnight', () => {
    // 23:30 and 00:30 alternate: one hour apart, so the SD is about 31 minutes, not ~11 hours.
    const r = run({ logs: nightly('sleep_start', 8, (i) => (i % 2 ? 1410 : 30)) });
    expect(r.inputs.values.sleepsd).toBeCloseTo(32.07, 1);
    expect(run({ logs: nightly('sleep_start', 6, () => 1400) }).inputs.values.sleepsd).toBeUndefined();
  });

  it('compares the last 7 nights of HRV with your own previous 60', () => {
    // Base nights alternate 48 and 52 (mean 50, SD ≈ 2.02); the last 7 nights are 46.
    const logs = nightly('hrv_rmssd_night', 67, (i) => (i < 7 ? 46 : i % 2 ? 52 : 48));
    const r = run({ logs });
    expect(r.inputs.values.hrvsd).toBeCloseTo(-4 / Math.sqrt((60 * 4) / 59), 3);
    expect(run({ logs: logs.slice(0, 30) }).inputs.values.hrvsd).toBeUndefined();
  });

  it('counts workout minutes, vigorous minutes and strength and balance days per week', () => {
    const sessions: AdapterSession[] = [
      { start: `${day(1)}T07:00:00`, kind: 'polar:Strength training', durationMin: 60, perceivedLoad: 480 },
      { start: `${day(8)}T07:00:00`, kind: 'polar:Strength training', durationMin: 60 },
      { start: `${day(9)}T07:00:00`, kind: 'hc:Yoga', durationMin: 30 },
      { start: `${day(10)}T07:00:00`, kind: 'polar:Golf', durationMin: 120 },
      { start: `${day(40)}T07:00:00`, kind: 'polar:Strength training', durationMin: 60 }
    ];
    const r = run({ sessions });
    // 270 minutes in 28 days, 60 of them rated 8: (270 + 60) × 7 / 28.
    expect(r.inputs.values.mvpa).toBe(82.5);
    expect(r.inputs.values.vig).toBe(15);
    expect(r.inputs.values.str).toBe(0.5);
    expect(r.inputs.values.bal).toBe(0.25);
    expect(BALANCE_SPORTS).not.toContain('golf');
  });

  it('takes your own rating before Polar’s', () => {
    const s: AdapterSession = { start: `${day(1)}T07:00:00`, kind: 'polar:Running', durationMin: 40, perceivedLoad: 40 * 8 };
    expect(run({ sessions: [s] }).inputs.values.vig).toBe(10);
    const rated = run({ sessions: [s], logs: [{ metric: 'session_rpe', date: s.start, value: 4, source: 'self' }] });
    expect(rated.inputs.values.vig).toBe(0);
  });

  it('finds sports by name or id', () => {
    expect(sportOf('polar:Strength training')?.kind).toBe('strength');
    expect(sportOf('hc:yoga')?.id).toBe('yoga');
    expect(sportOf('polar:49')).toBeUndefined();
  });

  it('needs 7 days of steps and of food logs', () => {
    expect(run({ logs: nightly('steps', 6, () => 9000) }).inputs.values.steps).toBeUndefined();
    expect(run({ logs: nightly('steps', 7, () => 9000) }).inputs.values.steps).toBe(9000);
    const food = [log('weight', 1, 80), ...nightly('diet_protein', 7, () => 120)];
    expect(run({ logs: food }).inputs.values.prot).toBe(1.5);
    expect(run({ logs: food.slice(0, 7) }).inputs.values.prot).toBeUndefined();
  });

  it('uses habit answers from the last 45 days, and safety flags whenever answered', () => {
    const r = run({
      answers: [
        { key: 'daylight', value: 30, date: day(50) },
        { key: 'daylight', value: 45, date: day(20) },
        { key: 'smoke', value: 2, date: day(60) },
        { key: 'kidney', value: 'Yes', date: day(400) }
      ]
    });
    expect(r.inputs.values.daylight).toBe(45);
    expect(r.inputs.values.smoke).toBeUndefined();
    expect(r.inputs.flags[SAFETY_KEYS.kidney!]).toBe('Yes');
  });

  it('drops values outside the workbook’s plausible range and says why', () => {
    const r = run({ logs: nightly('steps', 10, () => 70000) });
    expect(r.inputs.values.steps).toBeUndefined();
    expect(r.dropped.steps).toMatch(/outside 0–60000/);
  });

  it('leaves out every input it does not map, even when the app has nearby data', () => {
    const r = run({ logs: [log('bp_diastolic', 1, 80), log('grip_strength', 1, 40), log('vo2max_fitness_test', 1, 45), log('diet_kcal', 1, 2400)] });
    for (const id of Object.keys(NOT_MAPPED)) expect(r.inputs.values[id]).toBeUndefined();
  });

  it('feeds the engine: a full person gets a ranking, the same each time', () => {
    const a = runEngine(pack, buildProfileInputs(pack, fullPerson()).inputs);
    const b = runEngine(pack, buildProfileInputs(pack, fullPerson()).inputs);
    expect(a.top.length).toBeGreaterThan(0);
    expect(a.top).toEqual(b.top);
    expect(runEngine(pack, buildProfileInputs(pack, empty({ birthDate: null })).inputs).top).toEqual([]);
  });

  it('picks provisional goals from onboarding', () => {
    expect(defaultGoals(['athlete'], 'power')).toEqual(['Speed, power and agility', 'No goal set']);
    expect(defaultGoals(['longevity'], null)).toEqual(['Healthy long life', 'No goal set']);
    expect(defaultGoals(['coach'], null)).toEqual(['No goal set', 'No goal set']);
    expect(defaultGoals(['athlete', 'longevity'], 'endurance')).toEqual(['Endurance', 'Healthy long life']);
    for (const g of defaultGoals(['athlete'], 'balance')) expect(pack.goals.map((x) => x.name)).toContain(g);
  });

  it('the demo kit answers every question once, with values the workbook accepts', () => {
    const answers = LIFESTYLE_ANSWERS(TODAY);
    const keys = [...Object.keys(HABIT_KEYS), ...Object.keys(SAFETY_KEYS), ...CHECKIN_KEYS].sort();
    expect(answers.map((a) => a.key).sort()).toEqual(keys);
    const r = run({ logs: [log('height', 300, 1.78)], answers });
    expect(r.dropped).toEqual({});
    expect(Object.keys(r.inputs.values).sort()).toEqual(['daylight', 'gad2', 'lone1', 'phq2', 'screens', 'smoke', 'upf', 'vape', 'veg', 'whtr']);
    expect(Object.values(r.inputs.flags).every((v) => v === 'No')).toBe(true);
    expect(LIFESTYLE_ANSWERS(TODAY)).toEqual(answers);
  });

  it('maps the monthly check-in: PHQ-2 and GAD-2 as answered, loneliness turned to the ONS scale, within 45 days', () => {
    const at = (d: number, lonely: number) => [
      { key: 'phq2', value: 3, date: day(d) },
      { key: 'gad2', value: 2, date: day(d) },
      { key: 'lonely', value: lonely, date: day(d) }
    ];
    // Stored 0 (never) to 4 (often or always); the ONS question runs 1 (often or always) to 5 (never).
    expect(run({ answers: at(5, 4) }).inputs.values).toMatchObject({ phq2: 3, gad2: 2, lone1: 1 });
    expect(run({ answers: at(5, 0) }).inputs.values.lone1).toBe(5);
    // Too old to count.
    const old = run({ answers: at(46, 2) }).inputs.values;
    expect([old.phq2, old.gad2, old.lone1]).toEqual([undefined, undefined, undefined]);
    // The latest answer wins.
    expect(run({ answers: [...at(30, 4), ...at(2, 1)] }).inputs.values.lone1).toBe(4);
    // A pack that has no such inputs (v03) maps none of them.
    const v03 = JSON.parse(readFileSync('staging-data/lifestyle-v03.json', 'utf8')) as LifestylePack;
    const r3 = buildProfileInputs(v03, empty({ answers: at(5, 1) })).inputs.values;
    expect([r3.phq2, r3.gad2, r3.lone1]).toEqual([undefined, undefined, undefined]);
  });

  it('never asks about alcohol, and ignores an alcohol answer if one is stored', () => {
    expect(Object.keys(HABIT_KEYS)).not.toContain('alcohol');
    expect(LIFESTYLE_ANSWERS(TODAY).some((a) => a.key === 'alcohol')).toBe(false);
    expect(run({ answers: [{ key: 'alcohol', value: 4, date: day(1) }] }).inputs.values.alcohol).toBeUndefined();
  });
});
