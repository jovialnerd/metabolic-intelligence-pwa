import { afterEach, describe, expect, it } from 'vitest';
import { personalDb } from '../../src/data/personal';
import { getSetting, setSetting } from '../../src/data/settings';
import { goBack, keepPrevious, loadPrevious, PREVIOUS_KEY } from '../../src/setup/previous';
import { KEPT, SPORTS, sportOn, type Setup } from '../../src/setup/rules';
import { saveSetup } from '../../src/setup/setup';
import { FOCUS_DEFAULT, FOCUS_KEY, saveFocus } from '../../src/today/focus';
import { saveWeek } from '../../src/train/store';

/** Running onboarding again and going back (1.10.0-alpha.25), and the sports added to Step 2. */

afterEach(async () => {
  const db = personalDb();
  await Promise.all(db.tables.map((t) => t.clear()));
});

const setupOf = (over: Partial<Setup>): Setup => ({ v: 1, picks: ['athlete'], tags: {}, sports: ['beach'], matchSport: {}, science: false, at: '2026-12-16', ...over });

describe('the sports of Step 2', () => {
  it('offers the seven added sports, with Other last', () => {
    const labels = SPORTS.map((s) => s[1]);
    for (const l of ['Table tennis', 'HIIT', 'Walking', 'Hiking', 'Running', 'Cycling', 'Gym']) expect(labels).toContain(l);
    expect(labels.at(-1)).toBe('Other');
    expect(new Set(SPORTS.map((s) => s[0])).size).toBe(SPORTS.length);
  });

  it('a match day takes the first sport with matches or races, never HIIT, gym, walking or hiking', () => {
    expect(sportOn(setupOf({ sports: ['gym', 'beach'] }), 5)).toBe('beach');
    expect(sportOn(setupOf({ sports: ['hiit', 'running'] }), 5)).toBe('running');
    expect(sportOn(setupOf({ sports: ['tabletennis'] }), 5)).toBe('tabletennis');
    expect(sportOn(setupOf({ sports: ['gym', 'walking', 'hiking'] }), 5)).toBeNull();
    // A day set to a training activity (an older setup) falls back to the first sport with matches.
    expect(sportOn(setupOf({ sports: ['gym', 'tennis'], matchSport: { 5: 'gym' } }), 5)).toBe('tennis');
    expect(sportOn(setupOf({ sports: ['gym', 'tennis', 'beach'], matchSport: { 5: 'beach' } }), 5)).toBe('beach');
  });
});

describe('going back to the previous setup', () => {
  async function athleteNow() {
    await saveSetup(setupOf({}));
    await saveFocus(['plan', 'readiness', 'workout']);
    await saveWeek({ sat: 'match', sun: 'match', mon: 'training' });
    await setSetting('display.science', false);
  }

  it('keeps nothing until onboarding runs again', async () => {
    expect(await loadPrevious()).toBeNull();
    await keepPrevious(); // no setup yet
    expect(await loadPrevious()).toBeNull();
  });

  it('swaps back and forth, and touches only what a setup holds', async () => {
    const db = personalDb();
    await db.markerLogs.add({ metric: 'hba1c', date: '2026-11-03', value: 5.3, unit: '%', source: 'labs', tier: 'R' } as never);
    await setSetting('profile', { birthDate: '1990-05-04', sex: 'male' });
    await athleteNow();
    await keepPrevious();
    // What onboarding writes for energy and fitness
    await saveSetup(setupOf({ picks: ['everyday'], science: false }));
    await saveFocus(['readiness', 'line', 'signals', 'week']);
    await saveWeek({ sat: 'training', sun: 'training', mon: 'training' });

    const was = await goBack();
    expect(was?.setup.picks).toEqual(['athlete']);
    expect((await getSetting<Setup | null>('setup', null))?.picks).toEqual(['athlete']);
    expect(await getSetting(FOCUS_KEY, null)).toEqual(['actions', 'plan', 'readiness', 'workout']); // Three for Today kept (alpha.64)
    expect(await getSetting('train.week', null)).toEqual({ sat: 'match', sun: 'match', mon: 'training' });
    expect((await loadPrevious())?.setup.picks).toEqual(['everyday']);

    // A second go back returns to the one just left
    await goBack();
    expect((await getSetting<Setup | null>('setup', null))?.picks).toEqual(['everyday']);
    expect(await getSetting('train.week', null)).toEqual({ sat: 'training', sun: 'training', mon: 'training' });

    // Data and profile facts are never part of it
    expect(await db.markerLogs.count()).toBe(1);
    expect(await getSetting('profile', null)).toEqual({ birthDate: '1990-05-04', sex: 'male' });
  });

  it('a phone that kept its setup from before onboarding goes back to it, default My focus included', async () => {
    await saveSetup(KEPT);
    await keepPrevious();
    expect((await loadPrevious())?.focus).toBeNull();
    await saveSetup(setupOf({ picks: ['longevity'] }));
    await saveFocus(['bioage', 'body']);
    await goBack();
    expect((await getSetting<Setup | null>('setup', null))?.kept).toBe(true);
    expect(await getSetting(FOCUS_KEY, null)).toEqual(FOCUS_DEFAULT);
    expect(await getSetting(PREVIOUS_KEY, null)).not.toBeNull();
  });
});
