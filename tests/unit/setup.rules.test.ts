import { describe, expect, it } from 'vitest';
import { asksFor, cardsFor, feedPrefs, focusFor, questionsFor, scienceDefault } from '../../src/setup/goals';
import { KEPT, setupLine, sportOn, tailorDue, type Setup } from '../../src/setup/rules';
import { addToTally, appName, LEGACY, leader, MOST, offers, pinMost, POLAR, resolve, WITHINGS } from '../../src/import/sources/hc-choice';
import { parseHealthConnect, type HcRecord } from '../../src/import/sources/healthconnect';
import { platform, weekSummary } from '../../src/screens/Onboarding';
import { FOCUS_CARDS, FOCUS_INSIGHTS } from '../../src/today/focus';

/** Onboarding's rules (design board 58, 1.10.0-alpha.21). */

const base: Setup = { v: 1, picks: [], tags: {}, sports: [], matchSport: {}, science: false, at: '2026-12-15' };

describe('what each pick sets in My focus (board 58)', () => {
  it('one pick: its own cards, then its insight cards', () => {
    expect(focusFor({ picks: ['athlete'], tags: {} })).toEqual(['actions', 'pairs', 'next', 'motion', 'plan', 'readiness', 'workout', 'cardio', 'week', 'signals', 'matchday', 'jump']);
    expect(focusFor({ picks: ['longevity'], tags: {} })).toEqual(['actions', 'pairs', 'next', 'motion', 'insights', 'body', 'signals', 'flags']);
    expect(focusFor({ picks: ['everyday'], tags: {} })).toEqual(['actions', 'pairs', 'next', 'motion', 'readiness', 'line', 'signals', 'week']);
    expect(focusFor({ picks: ['coach'], tags: {} })).toEqual(['explore']);
  });

  it('Not sure yet: the everyday set', () => {
    expect(focusFor({ picks: [], tags: {} })).toEqual(focusFor({ picks: ['everyday'], tags: {} }));
  });

  it('two picks: the main pick’s cards, then the other’s first two not already there, then insight cards of both', () => {
    // Board 57: athlete (main) with longevity.
    expect(focusFor({ picks: ['athlete', 'longevity'], tags: {} })).toEqual(['actions', 'pairs', 'next', 'motion', 'plan', 'readiness', 'workout', 'cardio', 'week', 'signals', 'insights', 'body', 'matchday', 'jump']);
    expect(focusFor({ picks: ['longevity', 'athlete'], tags: {} })).toEqual(['actions', 'pairs', 'next', 'motion', 'insights', 'body', 'signals', 'flags', 'plan', 'readiness', 'matchday', 'jump']);
  });

  it('three picks (1.10.0-alpha.33): each other pick adds its first two not already there, in the order picked', () => {
    expect(focusFor({ picks: ['athlete', 'longevity', 'everyday'], tags: {} })).toEqual(['actions', 'pairs', 'next', 'motion', 'plan', 'readiness', 'workout', 'cardio', 'week', 'signals', 'insights', 'body', 'line', 'matchday', 'jump']);
    expect(focusFor({ picks: ['everyday', 'longevity', 'athlete'], tags: {} })).toEqual(['actions', 'pairs', 'next', 'motion', 'readiness', 'line', 'signals', 'week', 'insights', 'body', 'plan', 'workout', 'matchday', 'jump']);
    // Coach as one of three: the other two set the cards, Coach adds its shortcuts
    expect(focusFor({ picks: ['longevity', 'coach', 'athlete'], tags: {} })).toEqual(['actions', 'pairs', 'next', 'motion', 'insights', 'body', 'signals', 'flags', 'plan', 'readiness', 'matchday', 'jump', 'explore']);
    expect(feedPrefs({ ...base, picks: ['everyday', 'longevity', 'athlete'] }).slice(0, 5)).toEqual(['sleeptime', 'sleepreg', 'recovery', 'fitness', 'glucose']);
    expect(scienceDefault(['athlete', 'everyday', 'longevity'])).toBe(true);
    expect(questionsFor(['longevity', 'everyday', 'athlete'])).toEqual({ person: true, sports: true, week: 'full', times: true });
  });

  it('Coach with another pick: the other sets the cards, Coach adds its shortcuts', () => {
    expect(focusFor({ picks: ['coach', 'everyday'], tags: {} })).toEqual(['actions', 'pairs', 'next', 'motion', 'readiness', 'line', 'signals', 'week', 'explore']);
    expect(focusFor({ picks: ['athlete', 'coach'], tags: {} }).at(-1)).toBe('explore');
  });

  it('focus tags move a card or two', () => {
    expect(focusFor({ picks: ['athlete'], tags: { athlete: ['power'] } }).slice(-2)).toEqual(['jump', 'matchday']);
    expect(focusFor({ picks: ['athlete'], tags: { athlete: ['mix'] } }).slice(-3)).toEqual(['recovery', 'matchday', 'jump']);
    expect(cardsFor('longevity', ['dexa'])[0]).toBe('body');
    expect(cardsFor('longevity', ['timing']).slice(0, 2)).toEqual(['plan', 'flags']);
    expect(cardsFor('everyday', ['sleep'])[0]).toBe('signals');
    expect(cardsFor('everyday', ['strength'])[0]).toBe('week');
    expect(cardsFor('everyday', ['food'])[0]).toBe('plan');
    // "first" wins over "up", whatever order the tags were picked in
    expect(cardsFor('everyday', ['sleep', 'strength'])[0]).toBe('signals');
    expect(cardsFor('everyday', ['strength', 'sleep'])[0]).toBe('signals');
    expect(cardsFor('coach', ['sc', 'explore'])).toEqual(['explore']);
  });

  it('every card a pick sets is one My focus knows', () => {
    const known = new Set<string>([...Object.keys(FOCUS_CARDS), 'insights', ...FOCUS_INSIGHTS]);
    for (const picks of [['athlete'], ['longevity'], ['everyday'], ['coach'], ['athlete', 'longevity'], ['everyday', 'coach']] as const) {
      for (const c of focusFor({ picks: [...picks], tags: { athlete: ['power', 'mix'], longevity: ['dexa', 'timing'], everyday: ['sleep', 'food'] } })) expect(known.has(c)).toBe(true);
    }
  });
});

describe('the rest of what a pick sets', () => {
  it('the insight feed leads with the picks’ insights, main pick first; none for a phone that kept its setup', () => {
    expect(feedPrefs({ ...base, picks: ['athlete', 'longevity'] }).slice(0, 5)).toEqual(['matchday', 'matches', 'jump', 'recovery', 'glucose']);
    expect(feedPrefs(KEPT)).toEqual([]);
    expect(feedPrefs(null)).toEqual([]);
  });

  it('Show the science starts on if either pick has it on, off for Not sure', () => {
    expect(scienceDefault(['athlete'])).toBe(false);
    expect(scienceDefault(['athlete', 'longevity'])).toBe(true);
    expect(scienceDefault(['coach'])).toBe(true);
    expect(scienceDefault([])).toBe(false);
  });

  it('the first things it asks: main pick’s first, nothing twice, a tag’s ask leads', () => {
    expect(asksFor({ picks: ['athlete', 'longevity'], tags: {} })).toEqual(['watch', 'labs', 'scan', 'supplements']);
    expect(asksFor({ picks: ['longevity'], tags: { longevity: ['dexa'] } })).toEqual(['scan', 'labs', 'supplements']);
    expect(asksFor({ picks: ['coach'], tags: {} })).toEqual([]);
  });

  it('step 2 asks only what the picks need; Coach alone asks nothing personal', () => {
    expect(questionsFor(['athlete'])).toEqual({ person: true, sports: true, week: 'full', times: false });
    expect(questionsFor(['everyday'])).toEqual({ person: true, sports: false, week: 'training', times: true });
    expect(questionsFor(['longevity'])).toEqual({ person: true, sports: false, week: null, times: false });
    expect(questionsFor(['coach'])).toEqual({ person: false, sports: false, week: null, times: false });
    expect(questionsFor([])).toEqual(questionsFor(['everyday']));
  });

  it('the Set up for line', () => {
    expect(setupLine({ ...base, picks: ['athlete', 'longevity'] })).toBe('Set up for: athlete (main), with longevity.');
    expect(setupLine({ ...base, picks: ['athlete', 'longevity', 'everyday'] })).toBe('Set up for: athlete (main), with longevity, plus energy and fitness.');
    expect(setupLine({ ...base, picks: ['everyday'] })).toBe('Set up for: energy and fitness.');
    expect(setupLine(base)).toBe('Set up to keep it simple.');
  });

  it('a match day’s sport: its own, else the main sport; none for a phone that kept its setup', () => {
    const s = { ...base, picks: ['athlete' as const], sports: ['beach' as const, 'tennis' as const], matchSport: { 6: 'tennis' as const } };
    expect(sportOn(s, 5)).toBe('beach');
    expect(sportOn(s, 6)).toBe('tennis');
    expect(sportOn({ ...s, sports: ['beach'] }, 6)).toBe('beach'); // a sport no longer picked falls back to the main one
    expect(sportOn(KEPT, 5)).toBeNull();
  });

  it('Not sure: "Want to tailor this?" after a week, once', () => {
    expect(tailorDue(base, '2026-12-21')).toBe(false);
    expect(tailorDue(base, '2026-12-22')).toBe(true);
    expect(tailorDue({ ...base, tailorAnswered: true }, '2026-12-30')).toBe(false);
    expect(tailorDue({ ...base, picks: ['everyday'] }, '2026-12-30')).toBe(false);
    expect(tailorDue(KEPT, '2026-12-30')).toBe(false);
  });

  it('the data step follows the phone', () => {
    expect(platform('Mozilla/5.0 (Linux; Android 14; Pixel 7)', true)).toBe('androidApp');
    expect(platform('Mozilla/5.0 (Linux; Android 14; Pixel 7)', false)).toBe('androidBrowser');
    expect(platform('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)', false)).toBe('iphone');
    expect(platform('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', false, true)).toBe('iphone');
    expect(platform('Mozilla/5.0 (Windows NT 10.0; Win64; x64)', false)).toBe('other');
  });

  it('the usual week in words', () => {
    expect(weekSummary(['training', 'rest', 'training', 'training', 'rest', 'match', 'match'])).toBe('3 training days · 2 match days · 2 rest days');
    expect(weekSummary(['training', 'rest', 'rest', 'rest', 'rest', 'rest', 'rest'])).toBe('1 training day · 6 rest days');
  });
});

describe('one source for each kind of data (board 60)', () => {
  const rec = (id: string, origin: string, type: string, extra: object = {}) => ({ id, origin, method: 2, type, ...extra });

  it('counts records per kind and app; Polar profile values are not data', () => {
    const t = addToTally({}, [
      rec('1', POLAR, 'ExerciseSession'),
      rec('2', POLAR, 'Vo2Max'),
      rec('3', 'com.garmin.android.apps.connectmobile', 'ExerciseSession'),
      { id: '4', origin: POLAR, method: 0, type: 'Weight' },
      rec('5', WITHINGS, 'Weight', { device: { type: 3 } }),
      rec('6', WITHINGS, 'HeartRate', { device: { type: 3 }, samples: [{}] }),
      rec('7', POLAR, 'HeartRate', { samples: [{}, {}] })
    ]);
    expect(t).toEqual({ workouts: { [POLAR]: 2, 'com.garmin.android.apps.connectmobile': 1 }, body: { [WITHINGS]: 1 }, heart: { [WITHINGS]: 1 } });
    expect(addToTally(t, [rec('8', 'com.garmin.android.apps.connectmobile', 'ExerciseSession')]).workouts).toEqual({ [POLAR]: 2, 'com.garmin.android.apps.connectmobile': 2 });
  });

  it('"most data" becomes the leading app once there is data, and stays put', () => {
    const t = { sleep: { a: 3, b: 5 } };
    expect(leader(t, 'sleep')).toBe('b');
    const pinned = pinMost(MOST, t);
    expect(pinned).toEqual({ ...MOST, sleep: 'b' });
    expect(pinMost(pinned, { sleep: { a: 9, b: 5 } }).sleep).toBe('b');
    expect(resolve(pinned)).toEqual({ workouts: null, sleep: 'b', heart: null, body: null, bp: null });
  });

  it('an app writing a kind the chosen app does not is offered once; never on a phone with the checked rule', () => {
    const t = { sleep: { [POLAR]: 20, 'com.fitbit.FitbitMobile': 4 } };
    expect(offers({ choice: { ...LEGACY }, from: 'chosen' }, t, {})).toEqual([{ kind: 'sleep', origin: 'com.fitbit.FitbitMobile', count: 4 }]);
    expect(offers({ choice: { ...LEGACY }, from: 'chosen' }, t, { sleep: ['com.fitbit.FitbitMobile'] })).toEqual([]);
    expect(offers({ choice: { ...LEGACY }, from: 'legacy' }, t, {})).toEqual([]);
    expect(appName('com.fitbit.FitbitMobile')).toBe('Fitbit');
  });

  const garminRun: HcRecord = { id: 'g1', origin: 'com.garmin.android.apps.connectmobile', method: 1, type: 'ExerciseSession', start: '2026-12-14T17:00:00Z', end: '2026-12-14T18:00:00Z', offset: '-05:00', exerciseType: 56, title: 'Running', hrAvg: 140, activeKcal: 600 };

  it('without a choice the import keeps the checked rule: Polar workouts only', () => {
    const p = parseHealthConnect({ records: [garminRun], deletedIds: [] });
    expect(p.sessions).toEqual([]);
    expect(p.skipped).toEqual([{ what: '1 workouts from com.garmin.android.apps.connectmobile', count: 1, why: 'workouts come from Polar Flow only' }]);
  });

  it('with another app chosen for workouts, its workouts come in under its own name', () => {
    const p = parseHealthConnect({ records: [garminRun], deletedIds: [] }, undefined, resolve({ ...LEGACY, workouts: 'com.garmin.android.apps.connectmobile' }));
    expect(p.sessions).toEqual([expect.objectContaining({ source: 'com.garmin.android.apps.connectmobile', kind: 'hc:Running', durationMin: 60, hrAvg: 140, kcal: 600, kcalKind: 'active' })]);
  });

  it('"Don’t use" brings nothing of that kind in, and says so', () => {
    const p = parseHealthConnect({ records: [{ ...garminRun, origin: POLAR }], deletedIds: [] }, undefined, resolve({ ...LEGACY, workouts: 'none' }));
    expect(p.sessions).toEqual([]);
    expect(p.skipped[0]?.why).toBe('you chose not to bring in workouts');
  });
});

describe('where each kind comes from, in words', () => {
  it('the checked rule keeps its sentence; any other choice is spelled out', async () => {
    const { sourcesLine } = await import('../../src/app/hcsync');
    expect(sourcesLine(LEGACY)).toBe('Workouts and sleep from Polar Flow, body scans from Withings');
    expect(sourcesLine({ ...LEGACY, sleep: 'com.fitbit.FitbitMobile', bp: 'none' })).toBe('Workouts from Polar Flow; sleep from Fitbit; scale heart rate and body readings from Withings');
    expect(sourcesLine(MOST)).toBe('Workouts, sleep, scale heart rate, body readings and blood pressure from the first app to share them');
    expect(sourcesLine({ ...MOST, sleep: 'com.fitbit.FitbitMobile' })).toBe('Sleep from Fitbit; workouts, scale heart rate, body readings and blood pressure from the first app to share them');
  });
});
