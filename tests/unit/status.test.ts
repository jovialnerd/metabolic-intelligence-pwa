import { describe, expect, it } from 'vitest';
import { avg7, BASE, dayValues, oneSource, shift, usualRange } from '../../src/today/baseline';
import { briefing, footOf, leadOf, noteOf, tilesOf, type StatusInput } from '../../src/today/status';

/** The morning status (Phase 6, build B, 1.10.0-alpha.37): made-up nights and check-ins, worked by hand. */

const DAY = '2026-12-17';
let id = 0;
/** One row a night for `n` nights ending on `end`, value by index (0 = oldest). */
const nights = (n: number, f: (i: number) => number, end = DAY, source = 'polar') =>
  Array.from({ length: n }, (_, i) => ({ date: shift(end, i - n + 1), value: f(i), source, id: ++id }));
/** Morning check-ins: `n` days before DAY with the usual answers, and today's. */
const checkins = (n: number, usual: Partial<Record<'energy' | 'soreness' | 'joints' | 'stress', number>>, today?: Partial<Record<'energy' | 'soreness' | 'joints' | 'stress', number>>) => [
  ...Array.from({ length: n }, (_, i) => Object.entries(usual).map(([metric, value]) => ({ metric, value: value!, date: shift(DAY, -(i + 1)), source: 'self', id: ++id }))).flat(),
  ...Object.entries(today ?? {}).map(([metric, value]) => ({ metric, value: value!, date: DAY, source: 'self', id: ++id }))
];
// HRV around 60 for 70 nights (59, 60, 61 in turn): mean of ln ≈ ln 60, SD of the nights ≈ 1.4%.
const steadyHrv = (i: number) => 60 + (i % 3) - 1;
const steadyPulse = (i: number) => 50 + (i % 3) - 1;
const input = (x: Partial<StatusInput>): StatusInput => ({ day: DAY, hrv: [], pulse: [], sleep: [], checkin: [], efforts: [], ...x });

describe('your usual range (shared with the Recovery Status card)', () => {
  it('averages the 7 nights to this morning from 3 nights on, ln for HRV', () => {
    const d = dayValues(nights(3, (i) => [40, 60, 90][i]!));
    expect(avg7(d, DAY, true)!.v).toBeCloseTo(Math.exp((Math.log(40) + Math.log(60) + Math.log(90)) / 3), 6);
    expect(avg7(d, DAY, false)!.v).toBeCloseTo(190 / 3, 6);
    expect(avg7(dayValues(nights(2, () => 60)), DAY, true)).toBeNull();
  });
  it('takes the 60 days before the 7-day window, mean ± 0.5 SD, from 14 nights, provisional under 28', () => {
    const vals = nights(20, (i) => (i % 2 ? 62 : 58), shift(DAY, -7));
    const r = usualRange(dayValues(vals), DAY, false)!;
    const sd = Math.sqrt((20 * 4) / 19); // ten 58s and ten 62s around 60
    expect(r.mid).toBeCloseTo(60, 6);
    expect(r.lo).toBeCloseTo(60 - BASE.sd * sd, 6);
    expect(r.hi).toBeCloseTo(60 + BASE.sd * sd, 6);
    expect(r).toMatchObject({ n: 20, provisional: true });
    expect(usualRange(dayValues(nights(13, () => 60, shift(DAY, -7))), DAY, false)).toBeNull();
    // the window itself never counts toward its own range
    expect(usualRange(dayValues(nights(21, () => 60)), DAY, false)!.n).toBe(14);
  });
  it('counts one device at a time: the source of the newest reading', () => {
    const rows = [...nights(30, () => 80, shift(DAY, -10), 'oura'), ...nights(5, () => 50, DAY, 'polar')];
    expect(new Set(oneSource(rows).map((r) => r.source))).toEqual(new Set(['polar']));
    expect(oneSource(rows, shift(DAY, -10)).every((r) => r.source === 'oura')).toBe(true);
  });
});

describe('the morning status', () => {
  const history = { energy: 4, soreness: 2, joints: 1, stress: 3 };
  it('has no status before this morning’s check-in', () => {
    const b = briefing(input({ hrv: nights(70, steadyHrv) }));
    expect(b.status).toBeNull();
    expect(leadOf(b, true)).toBe('Your status comes with this morning’s check-in: about 45 seconds.');
    expect(footOf(b)).toBe('Set at the end of the check-in');
  });
  it('Recover: 7-day HRV under your range and a check-in below your spread', () => {
    const b = briefing(input({ hrv: nights(70, (i) => (i < 63 ? steadyHrv(i) : 50)), checkin: checkins(10, history, { energy: 2, soreness: 4, joints: 1, stress: 3 }) }));
    expect(b.hrv.state).toBe('under');
    expect(b.checkin.state).toBe('below');
    expect(b).toMatchObject({ status: 'recover', reasons: ['hrv', 'checkin'] });
    expect(leadOf(b, true)).toBe('A recovery day. Two signals agree: your week has run ahead of your recovery.');
    expect(footOf(b)).toBe('2 signals agree · 7-day trends');
    expect(b.checkin.lead).toMatchObject({ id: 'energy', v: 2, usual: 4 });
  });
  it('one signal alone is a note: HRV under, check-in as usual', () => {
    const b = briefing(input({ hrv: nights(70, (i) => (i < 63 ? steadyHrv(i) : 50)), checkin: checkins(10, history, history) }));
    expect(b).toMatchObject({ status: 'steady', note: 'hrv' });
    expect(noteOf(b)).toMatch(/^7-day HRV 50 ms, under your usual 59\.\d–60\.\d ms\. One signal alone is a note, not a change\.$/); // a narrow range keeps one decimal
    expect(leadOf(b, true)).toBe('A steady day. Train as planned; one soft signal to keep an eye on.');
  });
  it('a check-in one point under your usual, inside your spread, is a normal morning', () => {
    const b = briefing(input({ checkin: checkins(10, history, { ...history, energy: 3 }) }));
    expect(b).toMatchObject({ status: 'steady', note: 'checkin' });
    expect(b.checkin.state).toBe('soft');
    expect(noteOf(b)).toBe('Energy 3, your usual is 4. One morning like this is normal.');
  });
  it('Recover without a watch: effort 7 or more two days running and a low check-in', () => {
    const efforts = [{ day: shift(DAY, -1), rpe: 7 }, { day: shift(DAY, -2), rpe: 8 }, ...[3, 4, 5, 6, 8].map((k) => ({ day: shift(DAY, -k), rpe: 5 }))];
    const b = briefing(input({ efforts, checkin: checkins(10, history, { energy: 2, soreness: 4 }) }));
    expect(b).toMatchObject({ status: 'recover', reasons: ['effort', 'checkin'], watch: false });
    expect(b.effort).toMatchObject({ last2: [7, 8], usual: 5, state: 'high' });
    const t = tilesOf(b, { thisWeek: 2460, lastWeek: 2050 });
    expect(t.map((x) => x.label)).toEqual(['Check-in', 'Session effort', 'Stress', 'Load · this week']);
    expect(t[1]).toMatchObject({ value: '8 then 7', on: true });
    expect(t[3]).toMatchObject({ value: '+20%', arrow: '↑' });
    // effort alone is a note
    expect(briefing(input({ efforts, checkin: checkins(10, history, history) }))).toMatchObject({ status: 'steady', note: 'effort' });
  });
  it('Recover: feeling unwell and night heart rate above your range two nights running', () => {
    const pulse = nights(70, (i) => (i < 65 ? steadyPulse(i) : 58));
    const b = briefing(input({ pulse, checkin: checkins(10, history, history), unwell: true, symptoms: ['cold'] }));
    expect(b.pulse).toMatchObject({ state: 'over', worse: true });
    expect(b).toMatchObject({ status: 'recover', reasons: ['unwell', 'pulse'], guardrail: 'unwell' });
    expect(leadOf(b, false)).toBe('A recovery day. Two signals agree: you feel unwell, and your night heart rate is above your usual.');
    // one night over: watched, not counted
    const once = briefing(input({ pulse: nights(70, (i) => (i === 69 ? 80 : i === 68 ? 49 : steadyPulse(i))), checkin: checkins(10, history, history) }));
    expect(once.pulse).toMatchObject({ state: 'over', worse: false, watch: true });
    expect(once).toMatchObject({ status: 'steady', note: 'pulse' });
    expect(noteOf(once)).toContain('Watched; it counts once it holds 2 nights running.');
  });
  it('feeling unwell alone is a guardrail: Steady, an easy day only, never Primed', () => {
    const b = briefing(input({ hrv: nights(70, (i) => (i < 63 ? steadyHrv(i) : 70)), pulse: nights(70, steadyPulse), checkin: checkins(10, history, { energy: 5, soreness: 1 }), unwell: true }));
    expect(b).toMatchObject({ status: 'steady', guardrail: 'unwell' });
    expect(leadOf(b, true)).toBe('A steady day by your numbers. You feel unwell, so an easy day only.');
  });
  it('a symptom that needs a person pauses the briefing', () => {
    const b = briefing(input({ checkin: checkins(10, history, history), unwell: true, symptoms: ['chest', 'cold'] }));
    expect(b).toMatchObject({ status: null, pause: 'now' });
    expect(leadOf(b, true)).toBe('Today’s briefing is paused. Talk to someone first.');
  });
  it('Primed: check-in at or above your usual and every night signal at or better than its middle', () => {
    const hrv = nights(70, (i) => (i < 63 ? steadyHrv(i) : 64));
    const pulse = nights(70, (i) => (i < 63 ? steadyPulse(i) : 48));
    const b = briefing(input({ hrv, pulse, checkin: checkins(10, history, { energy: 5, soreness: 1, joints: 1, stress: 2 }), efforts: [{ day: shift(DAY, -1), rpe: 3 }] }));
    expect(b.status).toBe('primed');
    expect(leadOf(b, true)).toBe('A primed day. Every signal is at or above your usual: the day for the key session.');
    expect(leadOf(b, false)).toBe('A primed day. Every signal is at or above your usual: a good day for your harder session.');
    expect(tilesOf(b).map((t) => [t.label, t.on])).toEqual([['HRV · 7-day', true], ['Check-in', true], ['Sleep · 7-day', false], ['Resting pulse', true]]);
    // a hard day yesterday, or HRV under its middle, keeps it Steady
    expect(briefing(input({ hrv, pulse, checkin: checkins(10, history, { energy: 5, soreness: 1 }), efforts: [{ day: shift(DAY, -1), rpe: 8 }] })).status).toBe('steady');
    expect(briefing(input({ hrv: nights(70, (i) => (i < 63 ? steadyHrv(i) : 59.5)), pulse, checkin: checkins(10, history, { energy: 5, soreness: 1 }) })).status).toBe('steady');
    // the check-in alone never makes a primed day
    expect(briefing(input({ checkin: checkins(10, history, { energy: 5, soreness: 1 }) })).status).toBe('steady');
  });
  it('says when your usual is still building, and when the range is provisional', () => {
    const b = briefing(input({ hrv: nights(20, steadyHrv), checkin: checkins(3, history, history) }));
    expect(b.hrv.state).toBe('building');
    expect(b.checkin.state).toBe('building');
    expect(b.status).toBe('steady');
    expect(footOf(b)).toBe('Your usual builds over 5 mornings · 3 so far');
    expect(tilesOf(b)[0]).toMatchObject({ label: 'HRV · 7-day', usual: 'Your range builds · 13 of 14 nights' });
    const p = briefing(input({ hrv: nights(30, steadyHrv), checkin: checkins(10, history, { ...history, energy: 3 }) }));
    expect(p.provisional).toBe(true);
    expect(footOf(p)).toBe('1 soft signal · a note, not a change · range provisional');
  });
});
