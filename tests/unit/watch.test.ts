import { describe, expect, it } from 'vitest';
import type { MarkerLog } from '../../src/data/db';
import { onPlan, weekMarks, type ActionDayLog } from '../../src/today/action-log';
import { buildAlerts } from '../../src/today/alerts';
import { shift } from '../../src/today/baseline';
import { caffeineCut, caffeineFlag, mgOf } from '../../src/today/caffeine';
import { lastTimeLine } from '../../src/today/last-time';
import { briefing } from '../../src/today/status';
import { levelOf, noted, withJoints } from '../../src/today/symptoms';
import { crisisLine } from '../../src/today/crisis';
import { adjustDays, travelOn } from '../../src/today/travel';
import { watchList, type WatchInput } from '../../src/today/watch';
import { bodyHidden, weightEnergyDrop } from '../../src/today/weight-energy';

/** 1.10.0-alpha.40: Values to Watch, the new red flags, travel, one caffeine rule, youth counting and the last-time line. */

const TODAY = '2026-12-17';
let id = 0;
const r = (metric: string, value: number, date: string, x: Partial<MarkerLog> = {}): MarkerLog => ({ id: ++id, metric, value, unit: '', date, source: 'lab', tier: 'R', ...x } as MarkerLog);
const RANGES = [{ metric: 'vitamin_d_25oh', low: 50, high: 125, source: 'ross2011' }, { metric: 'crp', high: 1, source: 'pearson2003' }, { metric: 'ferritin', lab: true }];
const watch = (rows: MarkerLog[], x: Partial<WatchInput> = {}) => watchList({ rows, ranges: RANGES, today: TODAY, age: 36, lang: 'en-CA', ...x });

describe('Values to Watch', () => {
  it('a lab value outside its printed range stays until a newer reading is back; then "back in range" for a week', () => {
    const ldl = [r('ldl', 4.2, '2026-08-01', { refHigh: 3.4 }), r('ldl', 4.0, '2026-09-10', { refHigh: 3.4 })];
    const w = watch(ldl);
    expect(w.items).toHaveLength(1);
    expect(w.items[0]).toMatchObject({ id: 'ldl', level: 'staff', label: 'LDL-C', value: '4 mmol/L', since: '2026-08-01', date: '2026-09-10', range: 'under 3.4 mmol/L, the lab’s printed range' });
    expect(w.items[0]!.text).toBe('Above the range. A professional may help: share it with your staff or doctor.');
    expect(w.items[0]!.retest).toBe('A re-test shows whether it is back in range; this reading is 14 weeks old.');
    const back = watch([...ldl, r('ldl', 3.1, '2026-12-14', { refHigh: 3.4 })]);
    expect(back.items).toEqual([]);
    expect(back.back).toEqual([{ id: 'ldl', label: 'LDL-C', value: '3.1 mmol/L', date: '2026-12-14' }]);
    expect(watchList({ rows: [...ldl, r('ldl', 3.1, '2026-12-01', { refHigh: 3.4 })], ranges: RANGES, today: TODAY, age: 36 }).back).toEqual([]);
  });
  it('the sourced range where the lab printed none; ferritin at the athlete line', () => {
    const w = watch([r('vitamin_d_25oh', 40, '2026-12-02'), r('ferritin', 28, '2026-12-02', { refLow: 15, refHigh: 200 })]);
    expect(w.items.map((x) => [x.id, x.range])).toEqual([
      ['vitamin_d_25oh', '50–125 nmol/L (Ross 2011)'],
      ['ferritin', '35 µg/L or more, the athlete iron line (AIS 2022)']
    ]);
    expect(w.items[1]!.text).toMatch(/Talk to your staff before any iron/);
  });
  it('DEXA: Z-score at any age, T-score from 50, TBS, ALMI only with a sex in the profile', () => {
    const rows = [r('dexa_t_score', -1.6, '2025-10-01', { source: 'dexa', tier: 'S' }), r('dexa_z_score', -2.1, '2025-10-01', { source: 'dexa', tier: 'S' }), r('dexa_tbs', 1.18, '2025-10-01', { source: 'dexa', tier: 'S' }), r('dexa_alm', 15, '2025-10-01', { source: 'dexa', tier: 'S' }), r('height', 1.6, '2025-10-01', { source: 'self', tier: 'F' })];
    const young = watch(rows);
    expect(young.items.map((x) => x.id)).toEqual(['dexa_z_score', 'dexa_tbs']);
    expect(young.items[0]!.retest).toBe('A new scan shows whether it has changed; this one is 14 months old.');
    expect(watch(rows, { age: 55 }).items.map((x) => x.id)).toEqual(['dexa_z_score', 'dexa_t_score', 'dexa_tbs']);
    expect(watch(rows, { sex: 'male' }).items.map((x) => x.id)).toContain('almi');
    expect(watch(rows, { sex: 'male' }).items.find((x) => x.id === 'almi')!.value).toBe('5.86 kg/m²');
    expect(watch(rows, { sex: 'female' }).items.map((x) => x.id)).not.toContain('almi');
  });
  it('blood pressure: a very high reading asks for a doctor today; the 7-day average over 140/90 to staff', () => {
    const bp = (sys: number, dia: number, date: string) => [r('bp_systolic', sys, `${date}T08:00:00`, { source: 'self', tier: 'F' }), r('bp_diastolic', dia, `${date}T08:00:00`, { source: 'self', tier: 'F' })];
    const w = watch([...bp(144, 92, '2026-12-13'), ...bp(146, 91, '2026-12-15'), ...bp(184, 112, '2026-12-16')]);
    expect(w.items[0]).toMatchObject({ id: 'bp_high', level: 'now', value: '184/112 mmHg' });
    expect(w.items[0]!.text).toMatch(/^Please talk to your doctor today\. If you also have chest pain/);
    expect(w.items.find((x) => x.id === 'bp')).toMatchObject({ level: 'staff', value: '158/98 mmHg' });
    expect(buildAlerts({ limits: [], backupDue: false, lastBackup: null, inputsDue: [], persist: 'persisted', updateWaiting: false, newerPack: null, review: null, health: { n: 2, now: true, labels: ['Blood pressure', 'Blood pressure, 7-day average'] } })[0]).toMatchObject({ id: 'health', tone: 'act', title: 'Talk to your doctor today', href: '#/today/watch' });
  });
  it('resting pulse: 40 for adults, 50 under 18', () => {
    const nights = (v: number) => Array.from({ length: 7 }, (_, i) => r('hr_night', v, shift(TODAY, -i), { source: 'polar', tier: 'F' }));
    expect(watch(nights(45)).items).toEqual([]);
    expect(watch(nights(45), { age: 16 }).items.map((x) => [x.id, x.value])).toEqual([['pulse', '45 bpm'], ['height_due', '']]);
    expect(watch(nights(38)).items[0]!.text).toMatch(/^Below the range/);
  });
  it('weight and energy dropping together, and high stress most days with the crisis line', () => {
    const rows: MarkerLog[] = [r('weight', 70, shift(TODAY, -20), { source: 'withings', tier: 'F' }), r('weight', 68.2, shift(TODAY, -1), { source: 'withings', tier: 'F' })];
    for (let k = 0; k < 42; k++) rows.push(r('energy', k < 14 ? 2 : 4, shift(TODAY, -k), { source: 'self', tier: 'F' }));
    for (let k = 0; k < 14; k++) rows.push(r('stress', k < 9 ? 5 : 2, shift(TODAY, -k), { source: 'self', tier: 'F' }));
    expect(weightEnergyDrop(rows, TODAY)?.pct).toBeCloseTo(-2.57, 1);
    const w = watch(rows);
    expect(w.items.map((x) => x.id)).toEqual(['weight_energy', 'stress_sleep']);
    expect(w.items[1]!.text).toBe('This has lasted a while: talk to someone you trust or your staff. If you ever have thoughts of harming yourself, call or text 988 now.');
    expect(watch(rows, { age: 16 }).items.find((x) => x.id === 'weight_energy')!.value).toBe('');
    expect(bodyHidden(rows, TODAY, 36)).toBe('flag');
    expect(bodyHidden([], TODAY, 16)).toBe('youth');
    expect(bodyHidden([], TODAY, 36)).toBeNull();
    expect([crisisLine('en-GB'), crisisLine('fr-FR')]).toEqual(['If you ever have thoughts of harming yourself, call Samaritans on 116 123 now.', 'If you ever have thoughts of harming yourself, call your local emergency number now.']);
  });
  it('under 18: height each quarter and fast growth', () => {
    const h = (v: number, date: string) => r('height', v, date, { source: 'self', tier: 'F' });
    expect(watch([h(1.62, '2026-06-01')], { age: 15 }).items.map((x) => x.id)).toEqual(['height_due']);
    const g = watch([h(1.6, '2026-09-01'), h(1.625, '2026-12-01')], { age: 15 });
    expect(g.items.map((x) => [x.id, x.value])).toEqual([['growth', '2.5 cm in 13 weeks']]);
    expect(g.items[0]!.text).toBe('Talk to your staff: training may need to change during a growth spurt.');
  });
  it('never names a cause or a diagnosis', () => {
    const all = watch([r('ldl', 5, TODAY, { refHigh: 3.4 }), r('dexa_t_score', -2.8, TODAY, { source: 'dexa', tier: 'S' })], { age: 60 });
    expect(JSON.stringify(all)).not.toMatch(/osteopor|osteopen|hypertens|deficien|diagnos|because|abnormal/i);
  });
});

describe('red flags, travel, caffeine and youth', () => {
  it('joint pain of 4 or more opens "have it checked"', () => {
    expect(levelOf(false, withJoints([], 4))).toBe('check');
    expect(levelOf(false, withJoints([], 3))).toBeNull();
    expect(noted(withJoints(['cold'], 5), 'check')).toBe('joint pain of 4 or more');
    const d = '2026-12-17';
    const checkin = [{ metric: 'joints', value: 4, date: d, source: 'self', id: ++id }, { metric: 'energy', value: 4, date: d, source: 'self', id: ++id }];
    expect(briefing({ day: d, hrv: [], pulse: [], sleep: [], checkin, efforts: [] }).pause).toBe('check');
  });
  it('time zones: a day per zone east, half a day west, from 3 zones', () => {
    expect(adjustDays({ zones: 6, east: true })).toBe(6);
    expect(adjustDays({ zones: 5, east: false })).toBe(3);
    expect(travelOn([{ day: '2026-12-15', zones: 6, east: true }], TODAY)).toMatchObject({ left: 4 });
    expect(travelOn([{ day: '2026-12-15', zones: 4, east: false }], TODAY)).toBeNull();
    expect(travelOn([{ day: '2026-12-16', zones: 2, east: true }], TODAY)).toBeNull();
    const g = briefing({ day: TODAY, hrv: [], pulse: [], sleep: [], checkin: [], efforts: [], travel: [{ day: '2026-12-15', zones: 6, east: true }] }).guards;
    expect(g.map((x) => [x.id, x.detail])).toEqual([['travel', '6 time zones east on Tue 15 Dec: 4 more days to adjust.']]);
  });
  it('one caffeine rule: 9 h before bed for every dose (Nova, 23 December; 13 h at 200 mg until alpha.62)', () => {
    expect(caffeineCut('22:30', 200)).toBe('13:30');
    expect(mgOf('0.2 g')).toBe(200);
    expect(caffeineFlag('Caffeine', '200 mg', '12:00', '22:30')).toBeNull();
    expect(caffeineFlag('Caffeine', '200 mg', '14:00', '22:30')!.detail).toBe('Caffeine at 14:00 leaves 8 h 30 before your 22:30 bedtime; the sleep studies point to about 9 h.');
    expect(caffeineFlag('Coffee', '100 mg', '13:00', '22:30')).toBeNull();
  });
  it('under 18 the week counts training and sleep only', () => {
    const e = (done: string[]): ActionDayLog => ({ day: '2026-12-14', status: 'steady', acts: [], done, not: [], guard: null });
    expect(onPlan(e(['fuel-protein']))).toBe(true);
    expect(onPlan(e(['fuel-protein']), true)).toBe(false);
    expect(onPlan(e(['sleep']), true)).toBe(true);
    expect(weekMarks({ '2026-12-14': { ...e(['fuel-protein']), acts: [{ id: 'fuel-protein', tag: 'Fuel', title: 'Protein' }] } }, '2026-12-14', TODAY, true).marks[0]!.kind).toBe('fix');
  });
  it('the last-time line, from your own log', () => {
    const d = (day: string, status: ActionDayLog['status'], done: string[] = []): ActionDayLog => ({ day, status, acts: [], done, not: [], guard: null });
    const log = Object.fromEntries([d('2026-11-10', 'recover', ['train-easy']), d('2026-11-11', 'recover', ['train-easy']), d('2026-11-12', 'steady'), d('2026-11-20', 'recover', ['sleep']), d('2026-11-24', 'recover')].map((x) => [x.day, x]));
    expect(lastTimeLine(log, 'recover', TODAY, new Map())).toBe('Last time: 1 recovery day in November. That came before in 1 of your last 2 recovery blocks.');
    const log2 = Object.fromEntries([d('2026-11-10', 'recover', ['train-easy']), d('2026-11-11', 'recover', ['train-easy']), d('2026-11-12', 'steady')].map((x) => [x.day, x]));
    expect(lastTimeLine(log2, 'recover', TODAY, new Map())).toBe('Last time: after 2 recovery days in November, you were back to Steady on day 3. That came before in 1 of your last 1 recovery block.');
    expect(lastTimeLine({}, 'recover', TODAY, new Map())).toBeNull();
    const pr = Object.fromEntries(['2026-12-01', '2026-12-05', '2026-12-09'].map((x) => [x, d(x, 'primed')]));
    expect(lastTimeLine(pr, 'primed', TODAY, new Map([['2026-12-01', 27500], ['2026-12-05', 28800], ['2026-12-09', 27100]]))).toBe('Your last 3 Primed days followed nights of 7 h 30 or more.');
  });
});
