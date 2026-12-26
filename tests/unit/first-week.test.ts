import { describe, expect, it } from 'vitest';
import science from '../../src/content/science-v1.json';
import { FIRST_BARS } from '../../src/setup/blueprint';
import { leadMornings, todayStep, vsLine, weekLine, weekSteps, type WeekFacts } from '../../src/today/first-week';

const base: WeekFacts = {
  day: 2,
  watch: true,
  youth: false,
  first: { label: 'Morning HRV (RMSSD, 7-day rolling)', catId: 25, catName: 'Autonomic Function & Recovery' },
  bars: 'Overnight HRV',
  barsHas: true,
  hrvNights: 2,
  checkIns: 1,
  testDays: 1,
  testTitle: 'Quick Jump Test',
  dietSet: false,
  stackSet: false,
  seen: {}
};

describe('the guided first week (Phase 3, boards 82–85)', () => {
  it('day 2 with a watch: board 82’s seven steps, the first done, the age comparison today', () => {
    const steps = weekSteps(base);
    expect(steps.map((s) => s.title)).toEqual(['First category filled', 'First age comparison', 'Third night', 'Your usual diet', 'Fifth night', 'Your stack', 'Your first week']);
    expect(steps[0]!.sub).toBe('Morning HRV (RMSSD, 7-day rolling) → Autonomic Function & Recovery');
    expect(steps[1]!.sub).toBe('Your overnight HRV beside 25 and your age');
    expect(steps.map((s) => s.done)).toEqual([true, false, false, false, false, false, false]);
    const cur = todayStep(steps, 2);
    expect(cur?.id).toBe('age');
    expect(cur?.cta).toBe('See Where I Stand ›');
    expect(cur?.href).toBe('#/today/first/2');
  });

  it('the watch’s nights follow the briefing’s rule: 7-day HRV from 3 nights, the usual range from 14', () => {
    const steps = weekSteps({ ...base, day: 5, hrvNights: 5, seen: { age: '2026-12-02' } });
    expect(steps.find((s) => s.id === 'third')).toMatchObject({ sub: 'Your 7-day HRV starts: 3 nights in 7', done: true, href: null });
    expect(steps.find((s) => s.id === 'fifth')).toMatchObject({ sub: 'Your usual range builds: 5 of 14 nights, then the briefing gives its status', done: true });
    // nights only wait: they are never today's step
    expect(todayStep(weekSteps({ ...base, day: 3, hrvNights: 2, seen: { age: 'x' } }), 3)).toBeNull();
  });

  it('without a watch: check-ins and a second quick test, and energy is the lead measure', () => {
    const f = { ...base, watch: false, first: { label: 'Jump height, best of 3', catId: 29, catName: 'Neuromuscular Power' }, checkIns: 3, testDays: 1 };
    const steps = weekSteps(f);
    expect(steps.find((s) => s.id === 'third')).toMatchObject({ title: 'Third check-in', done: true, href: '#/today/checkin' });
    expect(steps.find((s) => s.id === 'fifth')).toMatchObject({ title: 'Quick Jump Test', sub: 'Second reading: see what moved', done: false });
    expect(leadMornings(f)).toBe(3);
    expect(steps.find((s) => s.id === 'week')!.sub).toBe('Day pairs so far: 3 of 14 mornings toward your first pattern');
  });

  it('before the first reading, step 1 is the quick test; today’s step is the first one due and not done', () => {
    const steps = weekSteps({ ...base, first: null, day: 4 });
    expect(steps[0]).toMatchObject({ title: 'First category', done: false, href: '#/today/checkin', cta: 'Take My First Reading ›' });
    expect(steps[0]!.sub).toBe('Your first reading fills it: Quick Jump Test, or a night with your watch');
    expect(todayStep(steps, 4)?.id).toBe('first');
    // a step not due yet is never today's, even if earlier ones are done
    const later = weekSteps({ ...base, day: 4, seen: { age: 'x' }, hrvNights: 3 });
    expect(todayStep(later, 4)?.id).toBe('diet');
  });

  it('under 18 (board 115): no stack step', () => {
    const steps = weekSteps({ ...base, youth: true });
    expect(steps).toHaveLength(6);
    expect(steps.some((s) => s.id === 'stack')).toBe(false);
  });

  it('day 2’s line, as board 84 words it, with no verdict', () => {
    expect(vsLine(38, { value: 41.3 }, { value: 20.7, label: '55–64' }, 'ms')).toBe('17.3 ms above the value for 55–64, and 3.3 ms below the value at 25.');
    expect(vsLine(41.3, { value: 41.3 }, { value: 41.3, label: '25–34' }, 'ms', true)).toBe('Level with the value at 25 and for your age, 25–34.');
    expect(vsLine(30, { value: 41.3 }, null, 'ms')).toBe('11.3 ms below the value at 25. Add your birth date in Profile for your age’s value.');
    expect(vsLine(18, { value: 15 }, { value: 12, label: '60–64' }, '')).toBe('6 above the value for 60–64, and 3 above the value at 25.');
  });

  it('day 7 says only what the week holds, and how far the first pattern is', () => {
    expect(weekLine({ ...base, day: 7, hrvNights: 7, seen: { age: 'x' } })).toBe('7 mornings logged, a first category filled and a first age comparison. Your first pattern line comes after 14 mornings: 7 to go.');
    expect(weekLine({ ...base, first: null, hrvNights: 1 })).toBe('1 morning logged. Your first pattern line comes after 14 mornings: 13 to go.');
    expect(weekLine({ ...base, hrvNights: 20 })).toBe('20 mornings logged and a first category filled. Your first pattern line is on Day pairs.');
  });

  it('the first bars’ metrics match the science pack’s references, so the card needs no science to tell a reading exists', () => {
    const refs = (science as { references: { id: string; metrics: string[] }[] }).references;
    for (const [id, b] of Object.entries(FIRST_BARS)) expect(b.metrics).toEqual(refs.find((r) => r.id === id)?.metrics);
  });
});

describe('Edit Today › Your First Week switches (1.10.0-alpha.66)', () => {
  it('start on, and keep only what was stored as true or false', async () => {
    const { cleanFirstWeek, coachOnlySetup } = await import('../../src/today/first-week-prefs');
    expect(cleanFirstWeek(null)).toEqual({ steps: true, test: true });
    expect(cleanFirstWeek({ test: false, steps: 'no' })).toEqual({ steps: true, test: false });
    expect(coachOnlySetup({ picks: ['coach'] } as never)).toBe(true);
    expect(coachOnlySetup({ picks: ['coach', 'athlete'] } as never)).toBe(false);
    expect(coachOnlySetup(null)).toBe(false);
  });
});
