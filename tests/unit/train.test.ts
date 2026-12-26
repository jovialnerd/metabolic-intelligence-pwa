import { describe, expect, it } from 'vitest';
import { activeStack } from '../../src/stack/active';
import { addDays, baseline, CAFFEINE, caffeineStatus, dayType, DEFAULT_SERVE, firstServeOn, matchDaysFrom, mondayOf, normalizeDays, sortMatches, weekdayOf } from '../../src/train/plan';
import { buildDayPlan, DEFAULT_ANCHORS, nextTimed } from '../../src/today/dayplan';
import { pack } from './pack';

describe('week and day types', () => {
  it('weekdays and Mondays', () => {
    expect(weekdayOf('2026-12-09')).toBe('wed');
    expect(mondayOf('2026-12-09')).toBe('2026-12-07');
    expect(mondayOf('2026-12-13')).toBe('2026-12-07');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
  });
  it('one rule for every screen: Today’s change, then a saved match, then the usual week', () => {
    const week = { sat: 'rest' as const, wed: 'training' as const, sun: 'match' as const };
    const matches = [{ date: '2026-12-12', firstServe: '18:00' }];
    expect(dayType('2026-12-09', { week, matches })).toBe('training');
    expect(dayType('2026-12-12', { week, matches })).toBe('match');
    expect(dayType('2026-12-10', { week, matches })).toBeNull();
    expect(dayType('2026-12-12', { week, matches, dayFor: { date: '2026-12-12', type: 'rest' } })).toBe('rest');
    expect(firstServeOn('2026-12-12', matches)).toBe('18:00');
    expect(firstServeOn('2026-12-13', matches)).toBe(DEFAULT_SERVE); // a match day from the usual week
  });
  it('a match set from Today in v1.6.0 becomes a saved match; a saved one for that date wins', () => {
    const v160 = normalizeDays([{ date: '2026-12-12', firstServe: '18:00' }], { date: '2026-12-10', type: 'match', firstServe: '10:00' });
    expect(v160).toEqual({ matches: [{ date: '2026-12-10', firstServe: '10:00' }, { date: '2026-12-12', firstServe: '18:00' }], dayFor: null });
    expect(normalizeDays([{ date: '2026-12-10', firstServe: '18:00' }], { date: '2026-12-10', type: 'match' }).matches).toEqual([{ date: '2026-12-10', firstServe: '18:00' }]);
    expect(normalizeDays([], { date: '2026-12-10', type: 'rest' }).dayFor).toEqual({ date: '2026-12-10', type: 'rest' });
    expect(sortMatches([{ date: '2026-12-12', firstServe: '09:00' }, { date: '2026-12-11', firstServe: '' }, { date: '2026-12-12', firstServe: '18:00' }])).toEqual([{ date: '2026-12-11', firstServe: '10:00' }, { date: '2026-12-12', firstServe: '18:00' }]);
  });
  it('match days ahead: saved ones, and usual-week ones without a first serve yet', () => {
    const s = { week: { sun: 'match' as const }, matches: [{ date: '2026-12-10', firstServe: '18:00' }, { date: '2027-01-30', firstServe: '09:00' }], dayFor: null };
    expect(matchDaysFrom('2026-12-10', s)).toEqual([
      { date: '2026-12-10', firstServe: '18:00', saved: true },
      { date: '2026-12-13', firstServe: '10:00', saved: false },
      { date: '2026-12-20', firstServe: '10:00', saved: false },
      { date: '2027-01-30', firstServe: '09:00', saved: true }
    ]);
    expect(matchDaysFrom('2026-12-10', { ...s, dayFor: { date: '2026-12-13', type: 'rest' } }).map((m) => m.date)).not.toContain('2026-12-13');
  });
});

describe('match-day plan (the day-plan engine)', () => {
  const full = activeStack(pack, { mode: 'full', gate: true }, [], '2026-12-12');
  const plan = (active = full, firstServe = '10:00') => buildDayPlan({ type: 'match', anchors: DEFAULT_ANCHORS, firstServe, active, pack, weightKg: 82 });
  it('times every window from the first serve, with v08 doses and grades', () => {
    const p = plan();
    expect(p.windows.map((w) => `${w.time} ${w.label}`)).toEqual(['06:45 Breakfast, pre-match', '09:00 Final hour', '09:35 Warm-up and weigh-in', '10:00 Between matches', 'After Post-match recovery', '19:30 Dinner', '21:45 Wind-down']);
    const caf = p.windows[1]!.entries.find((e) => e.id === 'I69')!;
    expect([caf.dose, caf.grade]).toEqual(['200 mg', 'A']); // caffeine is grade A in pack v10
    expect(p.windows[0]!.entries.some((e) => e.id === 'I10')).toBe(true); // beetroot with the pre-match meal
    expect(plan(full, '14:00').windows.find((w) => w.id === 'prematch')?.time).toBe('11:00');
  });
  it('leaves out supplements that are not in the active stack (caffeine needs the full stack)', () => {
    const core = activeStack(pack, { mode: 'core', gate: true }, [], '2026-12-12');
    const p = plan(core);
    expect(p.windows.flatMap((w) => w.entries).some((e) => e.id === 'I69')).toBe(false);
    expect(p.caffeineUntil).toBeNull();
  });
  it('the next timed window is the first not yet past', () => {
    const p = plan();
    expect(nextTimed(p, 8 * 60)?.label).toBe('Final hour');
    expect(nextTimed(p, 11 * 60)?.label).toBe('Dinner');
  });
});

describe('caffeine and field-test baselines', () => {
  it('EFSA limits: 400 mg a day, 200 mg at once', () => {
    expect(CAFFEINE).toEqual({ dailyMg: 400, singleMg: 200 });
    expect(caffeineStatus([100, 200])).toEqual({ total: 300, overDaily: false, overSingle: false });
    expect(caffeineStatus([200, 250])).toEqual({ total: 450, overDaily: true, overSingle: true });
  });
  it('baseline is the mean of the first three entries', () => {
    expect(baseline([{ date: '2026-12-01', value: 0.4 }]).base).toBeNull();
    const b = baseline([{ date: '2026-12-03', value: 0.42 }, { date: '2026-12-01', value: 0.40 }, { date: '2026-12-02', value: 0.41 }, { date: '2026-12-09', value: 0.451 }]);
    expect(b.base).toBeCloseTo(0.41, 9);
    expect(b.change).toBeCloseTo(0.1, 9);
  });
});
