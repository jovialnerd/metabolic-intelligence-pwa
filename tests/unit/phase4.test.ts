import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import sci from '../../src/content/science-v1.json';
import type { Science } from '../../src/content/science';
import { categoryGrades, GRADES, gradedFor, ledgerCounts, VERDICT_ORDER, verdictCounts } from '../../src/content/graded';
import type { MarkerLog } from '../../src/data/db';
import type { DataPack } from '../../src/data/pack-types';
import { CAPACITIES } from '../../src/health/capacities';
import { capacityLinks } from '../../src/health/capacity-links';
import { DEVICE, nextBest } from '../../src/health/next-best';
import { addHref } from '../../src/markers/add-href';
import { slots } from '../../src/markers/categories';
import { coachOnly, opensFor, OPENS_DEFAULT } from '../../src/setup/opens';
import { opensOf } from '../../src/setup/opens-of';
import { planOf } from '../../src/setup/polar';
import { KEPT, type Goal, type Setup } from '../../src/setup/rules';
import { sampleById, sampleFor, SAMPLES } from '../../src/setup/samples';

// Design Phase 4's leftovers (1.10.0-alpha.45): where each screen opens by profile, the next best reading, the
// Library graded for your capacity, and the coach's sample profiles.

const pack = JSON.parse(readFileSync('public/data/datapack-v09.json', 'utf8')) as DataPack;
const science = sci as unknown as Science;
const capOf = (id: string) => CAPACITIES.find((c) => c.id === id)!;
const setupOf = (picks: Goal[], polar: string[] = [], has: Setup['has'] = []): Setup => ({ v: 1, picks, tags: {}, sports: [], polar, has, matchSport: {}, science: true, at: '2026-12-01' });
const reading = (metric: string, estimate = false): MarkerLog => ({ metric, date: '2026-12-01', value: 1, unit: '', source: 'manual', tier: 'F', ...(estimate ? { estimate } : {}) });

describe('where each screen opens', () => {
  it('stays as the app came without a profile, or with a setup kept simple', () => {
    expect(opensFor(null)).toEqual(OPENS_DEFAULT);
    expect(opensFor(KEPT)).toEqual(OPENS_DEFAULT);
    expect(opensFor(setupOf([]))).toEqual(OPENS_DEFAULT);
    expect(OPENS_DEFAULT).toMatchObject({ map: 'caps', cats: 'all', library: 'ingredients', train: '', stack: '' });
  });
  it('follows the design table for each main goal', () => {
    expect(opensFor(setupOf(['coach']))).toEqual({ main: 'coach', map: 'caps', cats: 'all', library: 'evidence', train: '', stack: 'audit' });
    expect(opensFor(setupOf(['longevity']))).toEqual({ main: 'longevity', map: 'cap', cats: 'lab', library: 'evidence', train: 'recovery', stack: 'audit' });
    expect(opensFor(setupOf(['everyday']))).toEqual({ main: 'everyday', map: 'cap', cats: 'home', library: 'ingredients', train: '', stack: '' });
    expect(opensOf(setupOf(['athlete'], ['volleyball']))).toMatchObject({ map: 'cap', cats: 'direct', library: 'ingredients', train: 'rfd', stack: 'timing' });
  });
  it('opens an athlete’s Training from the main sport’s kind: Power, Workouts or Week', () => {
    expect(opensOf(setupOf(['athlete'], ['padel'])).train).toBe('rfd');
    expect(opensOf(setupOf(['athlete'], ['running'])).train).toBe('workouts');
    expect(opensOf(setupOf(['athlete'], ['yoga'])).train).toBe('');
    expect(opensOf(setupOf(['athlete'])).train).toBe('rfd');
    // without the kind (the start-up bundle has no sport list), an athlete's Training waits for it
    expect(opensFor(setupOf(['athlete'], ['running'])).train).toBeNull();
    expect(opensFor(setupOf(['athlete'], ['running']), 'endurance').train).toBe('workouts');
  });
  it('goes by the main goal only: a coach who also trains opens as an athlete', () => {
    expect(opensOf(setupOf(['athlete', 'coach'], ['running'])).main).toBe('athlete');
    expect(opensFor(setupOf(['coach', 'athlete'])).map).toBe('caps');
  });
  it('knows a coach-only setup', () => {
    expect(coachOnly(setupOf(['coach']))).toBe(true);
    expect(coachOnly(setupOf(['coach', 'longevity']))).toBe(false);
    expect(coachOnly(setupOf([]))).toBe(false);
    expect(coachOnly(null)).toBe(false);
  });
});

describe('your next best reading', () => {
  const links = (id: string) => capacityLinks(capOf(id));

  it('never suggests research-only markers, ones the app cannot record, or one already measured', () => {
    for (const c of CAPACITIES) {
      const list = nextBest(capacityLinks(c), pack.categories, new Map(), science, false);
      for (const n of list) {
        expect(n.tier).not.toBe('X');
        const cat = pack.categories.find((x) => x.id === n.cat)!;
        const slot = slots(cat).find((s) => s.name.toLowerCase() === n.name.toLowerCase())!;
        expect(slot.metrics).toContain(n.metric);
      }
      expect(new Set(list.map((n) => n.metric)).size).toBe(list.length);
    }
    const before = nextBest(links('injury'), pack.categories, new Map(), science, false);
    expect(before[0]!.metric).toBe('single_leg_stance_ec');
    const after = nextBest(links('injury'), pack.categories, new Map([['single_leg_stance_ec', reading('single_leg_stance_ec')]]), science, false);
    expect(after.map((n) => n.metric)).not.toContain('single_leg_stance_ec');
    // an estimate is not a measurement, so the marker is still suggested
    const est = nextBest(links('injury'), pack.categories, new Map([['single_leg_stance_ec', reading('single_leg_stance_ec', true)]]), science, false);
    expect(est[0]!.metric).toBe('single_leg_stance_ec');
  });
  it('scores easiest first, direct before indirect, published values by age, and a device only with a watch', () => {
    const list = nextBest(links('power'), pack.categories, new Map(), science, false);
    const top = list[0]!;
    expect(top.tier).toBe('F');
    expect(top.via).toBeNull();
    expect(top.ref).not.toBeNull();
    expect(top.score).toBe(3 + 2 + 1.5);
    for (let i = 1; i < list.length; i++) expect(list[i]!.score).toBeLessThanOrEqual(list[i - 1]!.score);
    const none = nextBest(links('recovery'), pack.categories, new Map(), science, false);
    const watch = nextBest(links('recovery'), pack.categories, new Map(), science, true);
    const hrv = (l: typeof none) => l.find((n) => /HRV/.test(n.name))!;
    expect(hrv(none).device).toBe(true);
    expect(hrv(watch).score - hrv(none).score).toBe(2);
    expect(none.indexOf(hrv(none))).toBeGreaterThan(watch.indexOf(hrv(watch)));
  });
  it('recognises the readings that need a device', () => {
    for (const s of ['Morning HRV (RMSSD, 7-day rolling)', 'heart-rate recovery at 1 min', 'Continuous glucose (CGM)', 'Blood lactate'])
      expect(DEVICE.test(s)).toBe(true);
    for (const s of ['resting heart rate', 'grip strength', 'Fasting glucose']) expect(DEVICE.test(s)).toBe(false);
  });
  it('sends each marker to the same form its category page does', () => {
    expect(addHref('dexa_alm', 'S')).toBe('#/markers/profile/dexa');
    expect(addHref('weight', 'F')).toBe('#/markers/profile/body');
    expect(addHref('cmj_height', 'F')).toBe('#/train/rfd');
    expect(addHref('glucose', 'R')).toBe('#/markers/lab');
    expect(addHref('hr_supine', 'F')).toBe('#/markers/inputs');
  });
});

describe('the Library for your capacity', () => {
  it('grades for a capacity: best grade, then verdict, then qualifying sources', () => {
    const ids = new Set(capacityLinks(capOf('power')).map((l) => l.id));
    const g = gradedFor(pack, ids);
    expect(g.length).toBeGreaterThan(0);
    for (const x of g) {
      expect(x.cats.every((c) => ids.has(c))).toBe(true);
      const best = pack.rows.filter((r) => r.ingredientId === x.id && ids.has(r.categoryId)).map((r) => r.grade).sort((a, b) => GRADES.indexOf(a) - GRADES.indexOf(b))[0];
      expect(x.grade).toBe(best);
    }
    const key = (x: (typeof g)[number]) => [GRADES.indexOf(x.grade), VERDICT_ORDER.indexOf(x.verdict), -x.q];
    const cmp = (a: number[], b: number[]) => { for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i]! - b[i]!; return 0; };
    for (let i = 1; i < g.length; i++) expect(cmp(key(g[i - 1]!), key(g[i]!))).toBeLessThanOrEqual(0);
  });
  it('counts the evidence as the workbook does (v09)', () => {
    const cg = categoryGrades(pack);
    expect(cg.length).toBe(26);
    expect(cg.reduce((a, c) => a + c.n, 0)).toBe(pack.rows.length);
    for (let i = 1; i < cg.length; i++) expect(GRADES.indexOf(cg[i]!.best)).toBeGreaterThanOrEqual(GRADES.indexOf(cg[i - 1]!.best));
    const v = verdictCounts(pack);
    expect(v.reduce((a, [, n]) => a + n, 0)).toBe(pack.ingredients.length);
    expect(Object.fromEntries(v)).toEqual({ Keep: 4, 'Keep, fix dose': 4, Conditional: 17, 'Insufficient evidence': 48, Drop: 2 });
    expect(ledgerCounts(pack)).toEqual({ screened: 436, qualify: 242 });
  });
});

describe('See It As', () => {
  it('has the design’s sample profiles, none of them a coach', () => {
    expect(SAMPLES.map((x) => x.id)).toEqual(['court', 'runner', 'padel', 'longevity', 'everyday', 'yoga']);
    expect(SAMPLES.every((x) => !x.s.picks.includes('coach'))).toBe(true);
    expect(sampleFor('athlete')?.id).toBe('court');
    expect(sampleFor('longevity')?.id).toBe('longevity');
    expect(sampleFor('everyday')?.id).toBe('everyday');
    expect(sampleById('nobody')).toBeUndefined();
  });
  it('sets each one up through the same rules as onboarding', () => {
    const got = Object.fromEntries(SAMPLES.map((x) => { const p = planOf(x.s); return [x.id, `${p.rule.cap}/${p.test.id}/${p.bars}`]; }));
    expect(got).toEqual({ court: 'power/jump/rmssd', runner: 'aerobic/rhr/rmssd', padel: 'power/jump/sts30', longevity: 'recovery/sts/glucose', everyday: 'recovery/sts/sts30', yoga: 'injury/sls/sls' });
    expect(opensOf(sampleById('runner')!.s).train).toBe('workouts');
    expect(opensOf(sampleById('longevity')!.s).library).toBe('evidence');
  });
});
