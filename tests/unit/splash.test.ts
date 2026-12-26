import { describe, expect, it } from 'vitest';
import { shouldPlaySplash, SPLASH, splashContext, splashPhase } from '../../src/today/splash';

describe('splash timeline', () => {
  it('starts organic, locks at 0.8 s, holds to 4.2 s, and has handed off by 4.85 s', () => {
    expect(splashPhase(0)).toEqual({ morph: 0, locked: false, exit: 0, done: false });
    expect(splashPhase(0.79).locked).toBe(false);
    expect(splashPhase(SPLASH.lock)).toMatchObject({ morph: 1, locked: true, exit: 0 });
    expect(splashPhase(4.19).exit).toBe(0);
    expect(splashPhase(4.5).exit).toBeGreaterThan(0);
    expect(splashPhase(4.84).done).toBe(false);
    expect(splashPhase(4.86)).toMatchObject({ exit: 1, done: true });
  });
  it('morphs smoothly between 0.35 s and 0.8 s', () => {
    const a = splashPhase(0.5).morph, b = splashPhase(0.65).morph;
    expect(a).toBeGreaterThan(0);
    expect(b).toBeGreaterThan(a);
    expect(b).toBeLessThan(1);
  });
});

describe('splash words follow what the app knows', () => {
  const base = { name: 'Vali', day: null, hour: 7, firstOpen: false, review: null } as const;
  it('a first visit welcomes, until a name is given', () => {
    expect(splashContext({ ...base, name: null, firstOpen: true, status: 'primed' })).toMatchObject({ id: 'first', eyebrow: 'WELCOME' });
    expect(splashContext({ ...base, firstOpen: true }).eyebrow).toBe('GOOD MORNING, VALI');
  });
  it('a Recover morning wins over a match day (1.10.0-alpha.37 statuses)', () => {
    expect(splashContext({ ...base, status: 'recover', day: 'match' })).toMatchObject({ id: 'recover', eyebrow: 'RECOVERY DAY, VALI' });
  });
  it('match day follows the status, or asks for the check-in', () => {
    expect(splashContext({ ...base, day: 'match', status: 'primed' }).sub).toBe('Every signal at or above your usual. Go play your game.');
    expect(splashContext({ ...base, day: 'match' }).sub).toBe('Check in to set today’s status for the game.');
  });
  it('a rest day says rest; otherwise Primed or Steady', () => {
    expect(splashContext({ ...base, status: 'primed', day: 'rest' }).id).toBe('rest');
    expect(splashContext({ ...base, status: 'primed', day: 'training' }).eyebrow).toBe('PRIMED, VALI');
    expect(splashContext({ ...base, status: 'steady' })).toMatchObject({ id: 'steady', eyebrow: 'STEADY DAY, VALI', sub: 'Train as planned.' });
  });
  it('before a check-in: the weekly review on Sunday, else the time of day', () => {
    expect(splashContext({ ...base, review: 'sun' }).eyebrow).toBe('SUNDAY REVIEW, VALI');
    expect(splashContext({ ...base, review: 'mon' }).eyebrow).toBe('LAST WEEK’S REVIEW, VALI');
    expect(splashContext({ ...base, hour: 7 }).id).toBe('morning');
    expect(splashContext({ ...base, hour: 14 }).id).toBe('afternoon');
    expect(splashContext({ ...base, hour: 21, name: '' })).toMatchObject({ id: 'evening', eyebrow: 'GOOD EVENING' });
  });
});

describe('when it plays', () => {
  it('only on Today, with motion allowed, not turned off, once per session', () => {
    expect(shouldPlaySplash('', false, false, false)).toBe(true);
    expect(shouldPlaySplash('#/today', false, false, false)).toBe(true);
    expect(shouldPlaySplash('#/today/checkin', false, false, false)).toBe(false);
    expect(shouldPlaySplash('#/markers', false, false, false)).toBe(false);
    expect(shouldPlaySplash('', true, false, false)).toBe(false);
    expect(shouldPlaySplash('', false, true, false)).toBe(false);
    expect(shouldPlaySplash('', false, false, true)).toBe(false);
  });
});
