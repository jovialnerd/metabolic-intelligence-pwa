import { describe, expect, it } from 'vitest';
import type { MarkerLog } from '../../src/data/db';
import { evaluate, type InsightInput } from '../../src/insights/engine';
import { ACTIONS } from '../../src/insights/rulepack';
import { ageFor, BP_GROUPS, bpAverage, groupOf, pwvAt, pwvWindow, VASC, vascular, type BpGroupId } from '../../src/markers/vascular';
import { addDays } from '../../src/train/plan';

/** Made-up readings for one person; no real values. */
const TODAY = '2026-12-11';
let id = 1;
const row = (metric: string, date: string, value: number): MarkerLog => ({ id: id++, metric, date, value, unit: '', source: 'test', tier: 'F' });
/** ±0.3 m/s from reading to reading, the latest three averaging exactly the centre. */
const wobble = (k: number) => (k < 3 ? [0, 0.1, -0.1][k]! : Math.round(Math.sin(k * 1.7) * 30) / 100);
/** A weigh-in every 10 days for a year, the latest `lastAgo` days ago, around `pwv`; the latest 3 at `latest` when given. */
function scale(pwv: number, lastAgo = 5, latest?: number): MarkerLog[] {
  return Array.from({ length: 36 }, (_, k) => row('pwv', addDays(TODAY, -(lastAgo + 10 * k)), k < 3 && latest !== undefined ? latest : pwv + wobble(k)));
}
/** Cuff readings every 15 days, never on a weigh-in day. */
function cuff(sys: number, dia: number, n = 24, startAgo = 3): MarkerLog[] {
  return Array.from({ length: n }, (_, k) => addDays(TODAY, -(startAgo + 15 * k))).flatMap((d) => [row('bp_systolic', `${d}T07:30`, sys), row('bp_diastolic', `${d}T07:30`, dia)]);
}
const input = (rows: MarkerLog[]): InsightInput => ({ today: TODAY, rows, sessions: [], profile: { sex: 'male', birthDate: '1970-03-01' }, days: { week: {}, matches: [] } });
const card = (rows: MarkerLog[]) => evaluate(input(rows)).find((c) => c.id === 'vascular')!;

describe('RVAS 2010 reference curves', () => {
  it('match the paper’s Table 6 coefficients', () => {
    const by = Object.fromEntries(BP_GROUPS.map((g) => [g.id, [g.a2, g.a1, g.a0]]));
    expect(by).toEqual({ optimal: [0.83e-3, 0, 5.55], normal: [0.99e-3, 0, 5.69], highNormal: [1.05e-3, 0, 5.91], raised: [1.18e-3, 0, 6.17], high: [0.85e-3, 0.044, 5.73] });
    expect(pwvAt('optimal', 55)).toBeCloseTo(8.061, 3);
    expect(pwvAt('high', 55)).toBeCloseTo(10.721, 3);
  });

  it('sit within 0.5 m/s of the Table 5 group means for the 50s and 60s', () => {
    const t5: Record<BpGroupId, [number, number]> = { optimal: [7.6, 9.1], normal: [8.4, 9.7], highNormal: [8.8, 10.3], raised: [9.6, 11.1], high: [10.5, 12.2] };
    for (const g of BP_GROUPS) {
      expect(Math.abs(pwvAt(g.id, 55) - t5[g.id][0])).toBeLessThan(0.5);
      expect(Math.abs(pwvAt(g.id, 65) - t5[g.id][1])).toBeLessThan(0.5);
    }
  });

  it('reads an age back off each curve, and says when a value is outside the curve’s ages', () => {
    for (const g of BP_GROUPS) for (const a of [25, 40, 55, 70, 85]) expect(ageFor(g.id, pwvAt(g.id, a)).age).toBeCloseTo(a, 6);
    expect(ageFor('normal', 4)).toEqual({ age: VASC.ageMin, clamp: -1 });
    expect(ageFor('normal', 20)).toEqual({ age: VASC.ageMax, clamp: 1 });
  });

  it('the worked example: 8.6 m/s reads about 54 against normal blood pressure, 61 optimal, 51 high normal', () => {
    expect(Math.round(ageFor('normal', 8.6).age)).toBe(54);
    expect(Math.round(ageFor('optimal', 8.6).age)).toBe(61);
    expect(Math.round(ageFor('highNormal', 8.6).age)).toBe(51);
    expect(Math.round(ageFor('normal', 8.6 - VASC.scaleSd).age)).toBe(39);
    expect(Math.round(ageFor('normal', 8.6 + VASC.scaleSd).age)).toBe(66);
  });
});

describe('blood pressure group', () => {
  it('uses the 2007 ESH/ESC lines on whole numbers, the higher reading deciding', () => {
    expect(groupOf(119, 79)).toBe('optimal');
    expect(groupOf(120, 79)).toBe('normal');
    expect(groupOf(118, 80)).toBe('normal');
    expect(groupOf(129, 84)).toBe('normal');
    expect(groupOf(130, 80)).toBe('highNormal');
    expect(groupOf(125, 85)).toBe('highNormal');
    expect(groupOf(129.6, 80)).toBe('highNormal'); // shown as 130/80, so grouped as 130/80
    expect(groupOf(140, 70)).toBe('raised');
    expect(groupOf(159, 99)).toBe('raised');
    expect(groupOf(160, 80)).toBe('high');
    expect(groupOf(110, 100)).toBe('high');
  });

  it('averages every cuff reading in the window, and needs 3', () => {
    const rows = [...cuff(128, 81, 2), row('bp_systolic', `${addDays(TODAY, -400)}T07:00`, 180), row('bp_diastolic', `${addDays(TODAY, -400)}T07:00`, 110)];
    expect(bpAverage(rows, TODAY, 365)).toBeNull();
    expect(bpAverage([...rows, ...cuff(122, 79, 1, 1)], TODAY, 365)).toEqual({ sys: 126, dia: 80, n: 3, group: 'normal' });
  });
});

describe('the estimate', () => {
  it('reads the 4 weeks to your latest weigh-in, even when that was weeks ago', () => {
    const w = pwvWindow(scale(8.6, 35), TODAY);
    expect(w.last).toBe(addDays(TODAY, -35));
    expect(w.values).toHaveLength(3);
  });

  it('a year of readings around 8.6 m/s with a normal home average gives about 54, a usual range and a 12-month line', () => {
    const v = vascular([...scale(8.6), ...cuff(128, 81)], TODAY);
    expect(v.kind).toBe('ok');
    if (v.kind !== 'ok') return;
    const r = v.r;
    expect(r.bp.group).toBe('normal');
    expect(Math.round(r.est.age)).toBe(54);
    expect([Math.round(r.lo.age), Math.round(r.hi.age)]).toEqual([39, 66]);
    expect(r.band).not.toBeNull();
    expect(r.band!.lo).toBeLessThan(r.est.age);
    expect(r.band!.hi).toBeGreaterThan(r.est.age);
    expect(r.series.length).toBeGreaterThanOrEqual(35);
    expect(r.series.every((p) => p.date >= addDays(TODAY, -364))).toBe(true);
    expect(r.recent).toBeUndefined();
    expect(r.stale).toBe(false);
    expect(r.sameDayBp).toBe(false);
    expect(r.byGroup.map((g) => Math.round(g.est.age))).toEqual([61, 54, 51, 45, 38]);
  });

  it('names the last 90 days when they put you in another group, and what the estimate would read', () => {
    const v = vascular([...scale(8.6), ...cuff(127, 81, 24, 100), ...cuff(132, 82, 6, 2)], TODAY);
    if (v.kind !== 'ok') throw new Error(v.kind);
    expect(v.r.bp.group).toBe('normal');
    expect(v.r.recent?.group).toBe('highNormal');
    expect(Math.round(v.r.recent!.est.age)).toBe(51);
  });

  it('says what it waits for', () => {
    expect(vascular(cuff(128, 81), TODAY).kind).toBe('noPwv');
    expect(vascular([row('pwv', addDays(TODAY, -3), 8.6), ...cuff(128, 81)], TODAY)).toMatchObject({ kind: 'fewPwv', n: 1 });
    expect(vascular([...scale(8.6), ...cuff(128, 81, 2)], TODAY)).toMatchObject({ kind: 'noBp', bpN: 2 });
    const old = vascular([...scale(8.6, 100), ...cuff(128, 81)], TODAY);
    expect(old.kind === 'ok' && old.r.stale).toBe(true);
  });
});

describe('the Vascular age card', () => {
  it('steady: about 54, the range, your age, your group in words, and the cuff nudge; never a clinician card', () => {
    const c = card([...scale(8.6), ...cuff(128, 81)]);
    expect(c.state).toBe('steady');
    expect(c.headline).toMatch(/^Steady over 1[12] months$/);
    expect([c.prefix, c.value, c.unit]).toEqual(['about', '54', 'y']);
    expect(c.valueNote).toBe('you’re 56 · could be 39–66');
    expect(c.detail).toBe('Compared with healthy people whose blood pressure is like yours: normal, 128/81 on average over 12 months.');
    expect(c.bandLabel).toMatch(/^Your usual range: \d\d–\d\d$/);
    expect(c.actions).toEqual([ACTIONS.cuffSameDay]);
    expect(c.vascular?.calendar).toBe(56);
  });

  it('younger or older only when the 4-week estimate leaves your usual range', () => {
    const lower = card([...scale(8.6, 5, 7.9), ...cuff(128, 81)]);
    expect(lower.state).toBe('win');
    expect(lower.headline).toMatch(/^About \d+ years younger than your usual$/);
    const higher = card([...scale(8.6, 5, 9.4), ...cuff(128, 81)]);
    expect(higher.state).toBe('improve');
    expect(higher.headline).toMatch(/^About \d+ years older than your usual$/);
    expect(higher.gap).toBeGreaterThan(0);
    const all = [lower, higher, card([...scale(9.9, 5, 11.5), ...cuff(150, 95)])];
    expect(all.map((c) => c.state)).not.toContain('clinician');
  });

  it('a weigh-in on a cuff morning drops the nudge; Withings’ own number rides along for the detail', () => {
    const d = addDays(TODAY, -5);
    const c = card([...scale(8.6), ...cuff(128, 81), row('bp_systolic', `${d}T07:00`, 128), row('bp_diastolic', `${d}T07:00`, 81), row('vascular_age', `${d}T07:05`, 66)]);
    expect(c.actions).toEqual([]);
    expect(c.vascular?.withings).toEqual({ value: 66, date: d });
  });

  it('shows the same 4-week PWV as the Arterial stiffness card', () => {
    const cards = evaluate(input([...scale(8.6, 35), ...cuff(128, 81)]));
    const v = cards.find((c) => c.id === 'vascular')!;
    const p = cards.find((c) => c.id === 'pwv')!;
    expect(p.value).toBe(v.vascular!.pwv.toFixed(1));
    expect(p.valueNote).toBe('4-week average');
  });

  it('greys out after 3 months without a reading, and waits for a cuff group', () => {
    const stale = card([...scale(8.6, 100), ...cuff(128, 81)]);
    expect([stale.state, stale.stale, stale.headline]).toEqual(['waiting', true, 'Last reading over 3 months ago']);
    const noBp = card(scale(8.6));
    expect([noBp.state, noBp.headline]).toEqual(['waiting', 'Needs your blood pressure group']);
  });
});
