import { describe, expect, it } from 'vitest';
import type { SkinCheck, SkinSession } from '../../src/data/db';
import { SIGN_RULES, type SignKey, type Signs } from '../../src/skin/signs';
import { SKIN_ACTIONS, skinState } from '../../src/skin/state';

// Made-up sign values only. Noise session: lines and texture steady, spots steady, redness too noisy to follow.

const TODAY = '2026-12-13';
const ago = (n: number) => new Date(Date.parse(`${TODAY}T00:00:00Z`) - n * 86400000).toISOString().slice(0, 10);
type V = Record<SignKey, number>;
const BASE: V = { lines: 0.4, texture: 3.0, spots: 0.3, redness: 1.0 };

function check(daysAgo: number, v: Partial<V> = {}, extra: Partial<SkinCheck> = {}): SkinCheck {
  const s = { ...BASE, ...v };
  const signs: Signs = { rules: SIGN_RULES, ...s, detail: { spotCount: 1, spread: 1, linesForehead: s.lines, linesBrows: 0, linesEyes: 0, aCheeks: 13, aForehead: 12 } };
  return { id: 100 - daysAgo, date: `${ago(daysAgo)}T08:00:00`, gates: { eyeSpan: 0.34, turn: 1, lightRatio: 1, sharpness: 200 }, frame: { w: 960, h: 1280 }, detector: 'test', app: 't', signs, ...extra };
}
// Spread: lines ±0.01 (step 0.02 = 5%), texture ±0.05, spots ±0.01, redness ±2 (step far over 2 a*: dropped).
const session = (rules = SIGN_RULES): SkinSession => ({
  startedAt: `${ago(30)}T08:00:00`, endedAt: `${ago(30)}T08:06:00`, rules, app: 't',
  values: [-1, 1, -1, 1, 0, 0, -1, 1, 0, 0].map((d) => ({ lines: 0.4 + d * 0.01, texture: 3 + d * 0.05, spots: 0.3 + d * 0.01, redness: 1 + d * 2 }))
});
const baseline = [check(28), check(21), check(14)];

describe('skin state', () => {
  it('waits for a first check, then the noise session, then the baseline', () => {
    expect(skinState([], null, {}, TODAY)).toMatchObject({ card: 'waiting', headline: 'No check yet', count: 0 });
    const noNoise = skinState([check(7)], null, {}, TODAY);
    expect(noNoise).toMatchObject({ card: 'waiting', headline: 'Measure your noise first', nextCheck: 'after your noise session' });
    expect(noNoise.actions).toContain(SKIN_ACTIONS.noise);
    expect(skinState([check(7), check(0)], session(), {}, TODAY)).toMatchObject({ card: 'waiting', headline: 'Baseline: 2 of 3 checks' });
    const set = skinState(baseline, session(), {}, TODAY);
    expect(set).toMatchObject({ card: 'waiting', headline: 'Baseline set' });
    expect(set.detail).toContain('Fine lines, Texture and Spots');
  });

  it('a session read under other rules does not count', () => {
    expect(skinState([...baseline, check(7), check(0)], session('signs-0'), {}, TODAY).headline).toBe('Measure your noise first');
  });

  it('steady while the last two checks stay within the smallest change', () => {
    const s = skinState([...baseline, check(7, { spots: 0.315 }), check(0, { lines: 0.41 })], session(), {}, TODAY);
    expect(s).toMatchObject({ card: 'steady', headline: 'Steady over 4 weeks', gap: 0 });
    expect(s.detail).toContain('Not followed, too noisy: Redness.');
    expect(s.signs.find((t) => t.key === 'redness')!.status).toBe('dropped');
    expect(s.signs.find((t) => t.key === 'lines')!.series).toHaveLength(5);
  });

  it('one check beyond the band alone never moves the card', () => {
    const s = skinState([...baseline, check(7), check(0, { spots: 0.5 })], session(), {}, TODAY);
    expect(s.card).toBe('steady');
  });

  it('two checks in a row beyond the band, the same way: to be improved, naming the sign', () => {
    const s = skinState([...baseline, check(7, { spots: 0.36 }), check(0, { spots: 0.4 })], session(), {}, TODAY);
    expect(s).toMatchObject({ card: 'improve', moved: 'spots', headline: 'Spots up on your last 2 checks' });
    expect(s.detail).toBe('Spots read 0.36% and 0.40% on your last 2 checks, above your baseline of 0.30%; the smallest change your photos can show is ±0.02%. Not followed, too noisy: Redness.');
    expect(s.gap).toBeGreaterThan(0);
    expect(s.actions).toContain(SKIN_ACTIONS.retinoid);
  });

  it('two checks in a row below the band: an accomplishment', () => {
    const s = skinState([...baseline, check(7, { texture: 2.7 }), check(0, { texture: 2.6 })], session(), {}, TODAY);
    expect(s).toMatchObject({ card: 'win', moved: 'texture', headline: 'Texture down on your last 2 checks' });
  });

  it('up then down is not a change; a sign up beats a sign down; a dropped sign never moves the card', () => {
    expect(skinState([...baseline, check(7, { spots: 0.4 }), check(0, { spots: 0.2 })], session(), {}, TODAY).card).toBe('steady');
    expect(skinState([...baseline, check(7, { spots: 0.4, texture: 2.6 }), check(0, { spots: 0.4, texture: 2.6 })], session(), {}, TODAY).moved).toBe('spots');
    expect(skinState([...baseline, check(7, { redness: 9 }), check(0, { redness: 9 })], session(), {}, TODAY).card).toBe('steady');
  });

  it('a last check over 3 weeks old waits, grey', () => {
    const s = skinState([check(70), check(63), check(56), check(49), check(42)], session(), {}, TODAY);
    expect(s).toMatchObject({ card: 'waiting', stale: true, headline: 'Last check over 3 weeks ago' });
    expect(s.actions).toContain(SKIN_ACTIONS.check);
  });

  it('actions: SPF first on a sun week, then what was reported and the routine, at most 3', () => {
    const sunny = check(0, { spots: 0.4 }, { drivers: { sun: '1-3', spfDays: 2, symptoms: ['irritated', 'dry'] } });
    const s = skinState([...baseline, check(7, { spots: 0.4 }), sunny], session(), { smoking: 'yes' }, TODAY);
    expect(s.actions).toEqual([SKIN_ACTIONS.spf, SKIN_ACTIONS.retinoid, SKIN_ACTIONS.gentle]);
    const shaded = check(0, {}, { drivers: { sun: '1-3', spfDays: 7, symptoms: [] } });
    expect(skinState([...baseline, check(7), shaded], session(), { spf: 'rarely', retinoid: true }, TODAY).actions).toEqual([SKIN_ACTIONS.spfHabit]);
    expect(skinState([...baseline, check(7), check(0)], session(), { smoking: 'yes' }, TODAY).actions).toEqual([SKIN_ACTIONS.smoking]);
  });
});
