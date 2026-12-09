import { describe, expect, it } from 'vitest';
import { activeStack } from '../../src/stack/active';
import { addDays, baseline, CAFFEINE, caffeineStatus, dayType, matchPlan, mondayOf, nextStep, weekdayOf } from '../../src/train/plan';
import { pack } from './pack';

describe('week and day types', () => {
  it('weekdays and Mondays', () => {
    expect(weekdayOf('2026-12-09')).toBe('wed');
    expect(mondayOf('2026-12-09')).toBe('2026-12-07');
    expect(mondayOf('2026-12-13')).toBe('2026-12-07');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
  });
  it('a set match date wins over the weekly pattern', () => {
    const week = { sat: 'rest' as const, wed: 'training' as const };
    expect(dayType('2026-12-09', week, null)).toBe('training');
    expect(dayType('2026-12-12', week, { date: '2026-12-12', firstServe: '10:00' })).toBe('match');
    expect(dayType('2026-12-10', week, null)).toBeNull();
  });
});

describe('match-day plan', () => {
  const full = activeStack(pack, { mode: 'full', gate: true }, [], '2026-12-12');
  it('times every step from the first serve, with v08 doses and grades', () => {
    const steps = matchPlan(pack, full, '10:00');
    expect(steps.map((s) => `${s.time} ${s.title}`)).toEqual([
      '07:00 Meal + Beetroot Powder 5 g',
      '09:00 Caffeine 200 mg',
      '09:35 Warm-up + jump primer',
      '09:55 Weigh in',
      'Between Fluids, salt, carbs',
      'After Whey Protein Isolate 25 g + meal'
    ]);
    expect(steps[1]!.grade).toBe('B');
    expect(steps[5]!.note).toMatch(/Creatine Monohydrate 5 g any time today/);
    expect(matchPlan(pack, full, '08:30')[0]!.time).toBe('05:30');
  });
  it('leaves out supplements that are not in the active stack (caffeine needs the full stack)', () => {
    const core = activeStack(pack, { mode: 'core', gate: true }, [], '2026-12-12');
    const steps = matchPlan(pack, core, '10:00');
    expect(steps.some((s) => /Caffeine/.test(s.title))).toBe(false);
    expect(steps).toHaveLength(5);
  });
  it('the next step is the first timed one not yet past', () => {
    const steps = matchPlan(pack, full, '10:00');
    expect(nextStep(steps, 8 * 60)?.title).toBe('Caffeine 200 mg');
    expect(nextStep(steps, 11 * 60)).toBeUndefined();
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
