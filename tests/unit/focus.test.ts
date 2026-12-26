import { beforeEach, describe, expect, it } from 'vitest';
import { personalDb } from '../../src/data/personal';
import { getSetting, setSetting } from '../../src/data/settings';
import { INSIGHT_IDS } from '../../src/insights/rulepack';
import { andList, CALM_HIDES, calmNote, cardName, topAndRest, visibleCards, withDayCards } from '../../src/today/focus';
import { cleanFocus, FOCUS_DAY_KEY, FOCUS_CARDS, FOCUS_DEFAULT, FOCUS_FEED_KEY, FOCUS_INSIGHTS, FOCUS_KEY, FOCUS_METABOLISM_KEY, FOCUS_CARDIO_KEY, FOCUS_NEXT_KEY, FOCUS_PAIRS_KEY, FOCUS_WORKOUT_KEY, loadFocus, saveFocus } from '../../src/today/focus';

describe('My focus and the insight cards', () => {
  beforeEach(async () => {
    await personalDb().settings.clear();
    // these cover the migrations before 1.10.0-alpha.64; Three for Today and Motion as cards are tested below
    await setSetting(FOCUS_DAY_KEY, true);
  });

  it('lists every insight card of the rule pack as pickable (Biological age is the card My focus already has; vascular age and skin are tiles inside it)', () => {
    expect([...FOCUS_INSIGHTS, 'bioage', 'vascular', 'skin'].sort()).toEqual([...INSIGHT_IDS].sort());
    expect(cleanFocus(['vascular', 'skin', 'bioage'])).toEqual(['actions', 'bioage']);
    expect('bioage' in FOCUS_CARDS).toBe(true);
  });

  it('starts with the feed first; keeps insight ids and drops unknown ones', () => {
    expect(FOCUS_DEFAULT.slice(0, 2)).toEqual(['actions', 'insights']);
    expect(cleanFocus(['bp', 'nope', 'readiness', 'bp', 'insights'])).toEqual(['actions', 'bp', 'readiness', 'insights']);
  });

  it('adds the feed once to a list saved before 1.10, and leaves it out after you remove it', async () => {
    await setSetting(FOCUS_KEY, ['readiness', 'week']);
    expect(await loadFocus()).toEqual(['actions', 'insights', 'pairs', 'next', 'metabolism', 'readiness', 'week', 'workout', 'cardio']);
    expect(await getSetting(FOCUS_KEY, null)).toEqual(['actions', 'insights', 'pairs', 'next', 'metabolism', 'readiness', 'week', 'workout', 'cardio']);
    expect(await getSetting(FOCUS_FEED_KEY, false)).toBe(true);
    await saveFocus(['readiness', 'week', 'bp']);
    expect(await loadFocus()).toEqual(['actions', 'readiness', 'week', 'bp']);
  });

  it('adds Latest workout once, after Night signals, and leaves it out after you remove it', async () => {
    await setSetting(FOCUS_KEY, ['insights', 'readiness', 'signals', 'bioage']);
    expect(await loadFocus()).toEqual(['actions', 'insights', 'pairs', 'next', 'metabolism', 'readiness', 'signals', 'workout', 'cardio', 'bioage']);
    expect(await getSetting(FOCUS_WORKOUT_KEY, false)).toBe(true);
    await saveFocus(['insights', 'readiness', 'signals', 'bioage']);
    expect(await loadFocus()).toEqual(['actions', 'insights', 'readiness', 'signals', 'bioage']);
    expect(FOCUS_DEFAULT).toContain('workout');
  });

  it('adds Metabolism once, first after the feed (board 66), and leaves it out after you remove it', async () => {
    await setSetting(FOCUS_KEY, ['readiness', 'health']);
    await setSetting(FOCUS_FEED_KEY, true);
    await setSetting(FOCUS_WORKOUT_KEY, true);
    await setSetting(FOCUS_CARDIO_KEY, true);
    await setSetting(FOCUS_PAIRS_KEY, true);
    await setSetting(FOCUS_NEXT_KEY, true);
    expect(await loadFocus()).toEqual(['actions', 'metabolism', 'readiness', 'health']);
    expect(await getSetting(FOCUS_METABOLISM_KEY, false)).toBe(true);
    await saveFocus(['readiness', 'health']);
    expect(await loadFocus()).toEqual(['actions', 'readiness', 'health']);
    expect(FOCUS_CARDS.metabolism[0]).toBe('Metabolism');
  });

  it('adds Cardio Load once, after Latest workout (1.10.0-alpha.35), and leaves it out after you remove it', async () => {
    await setSetting(FOCUS_KEY, ['readiness', 'workout', 'week']);
    await setSetting(FOCUS_FEED_KEY, true);
    await setSetting(FOCUS_WORKOUT_KEY, true);
    await setSetting(FOCUS_METABOLISM_KEY, true);
    await setSetting(FOCUS_PAIRS_KEY, true);
    await setSetting(FOCUS_NEXT_KEY, true);
    expect(await loadFocus()).toEqual(['actions', 'readiness', 'workout', 'cardio', 'week']);
    expect(await getSetting(FOCUS_CARDIO_KEY, false)).toBe(true);
    await saveFocus(['readiness', 'workout', 'week']);
    expect(await loadFocus()).toEqual(['actions', 'readiness', 'workout', 'week']);
    expect(FOCUS_CARDS.cardio[0]).toBe('Cardio Load');
    expect(FOCUS_DEFAULT.indexOf('cardio')).toBe(FOCUS_DEFAULT.indexOf('workout') + 1);
  });

  it('adds Yesterday → Today once, first after the feed (1.10.0-alpha.47, board 79), never to a coach-only list', async () => {
    for (const k of [FOCUS_FEED_KEY, FOCUS_WORKOUT_KEY, FOCUS_METABOLISM_KEY, FOCUS_CARDIO_KEY, FOCUS_DAY_KEY]) await setSetting(k, true);
    await setSetting(FOCUS_KEY, ['readiness', 'week']);
    expect(await loadFocus()).toEqual(['actions', 'pairs', 'next', 'readiness', 'week']);
    expect(await getSetting(FOCUS_PAIRS_KEY, false)).toBe(true);
    await saveFocus(['readiness', 'week']);
    expect(await loadFocus()).toEqual(['actions', 'readiness', 'week']);
    await personalDb().settings.clear();
    for (const k of [FOCUS_FEED_KEY, FOCUS_WORKOUT_KEY, FOCUS_METABOLISM_KEY, FOCUS_CARDIO_KEY, FOCUS_DAY_KEY]) await setSetting(k, true);
    await setSetting(FOCUS_KEY, ['insights', 'plan']);
    expect(await loadFocus()).toEqual(['actions', 'insights', 'pairs', 'next', 'plan']);
    await personalDb().settings.clear();
    for (const k of [FOCUS_FEED_KEY, FOCUS_WORKOUT_KEY, FOCUS_METABOLISM_KEY, FOCUS_CARDIO_KEY, FOCUS_DAY_KEY]) await setSetting(k, true);
    await setSetting(FOCUS_KEY, ['explore']);
    expect(await loadFocus()).toEqual(['explore']);
    expect(FOCUS_DEFAULT.indexOf('pairs')).toBe(FOCUS_DEFAULT.indexOf('insights') + 1);
  });

  it('adds Do Next once, after Yesterday → Today (1.10.0-alpha.49, board 93), never to a coach-only list', async () => {
    const known = [FOCUS_FEED_KEY, FOCUS_WORKOUT_KEY, FOCUS_METABOLISM_KEY, FOCUS_CARDIO_KEY, FOCUS_PAIRS_KEY, FOCUS_DAY_KEY];
    for (const k of known) await setSetting(k, true);
    await setSetting(FOCUS_KEY, ['insights', 'pairs', 'plan']);
    expect(await loadFocus()).toEqual(['actions', 'insights', 'pairs', 'next', 'plan']);
    expect(await getSetting(FOCUS_NEXT_KEY, false)).toBe(true);
    // removed, it stays out
    await saveFocus(['insights', 'pairs', 'plan']);
    expect(await loadFocus()).toEqual(['actions', 'insights', 'pairs', 'plan']);
    // a list without Yesterday → Today: after the feed
    await personalDb().settings.clear();
    for (const k of known) await setSetting(k, true);
    await setSetting(FOCUS_KEY, ['insights', 'week']);
    expect(await loadFocus()).toEqual(['actions', 'insights', 'next', 'week']);
    await personalDb().settings.clear();
    for (const k of known) await setSetting(k, true);
    await setSetting(FOCUS_KEY, ['explore']);
    expect(await loadFocus()).toEqual(['explore']);
    expect(FOCUS_DEFAULT.indexOf('next')).toBeGreaterThan(FOCUS_DEFAULT.indexOf('pairs'));
    expect(FOCUS_CARDS.next[0]).toBe('Do Next');
  });

  it('leaves a list chosen after this version alone (onboarding, Edit)', async () => {
    await saveFocus(['readiness', 'health']);
    expect(await getSetting(FOCUS_METABOLISM_KEY, false)).toBe(true);
    expect(await loadFocus()).not.toContain('metabolism');
  });

  it('a first start gets the default, with the feed', async () => {
    expect(await loadFocus()).toEqual(FOCUS_DEFAULT);
  });
});

describe('Calm mode and your cards (1.10.0-alpha.58)', () => {
  it('keeps Your Numbers, Night Signals and Cardio Load off Today; Cardio Load stays on the list (Nova, 22 Dec 2026)', () => {
    expect([...CALM_HIDES]).toEqual(['readiness', 'signals', 'cardio', 'priorities']); // and Today’s Priorities (decision 6, alpha.61)
    expect(CALM_HIDES.map(cardName)).toEqual(['Your Numbers', 'Night Signals', 'Cardio Load', 'Today’s Priorities']);
  });

  it('splits your cards into shown and hidden, both in your order; with Calm mode off nothing is hidden', () => {
    const mine = ['cardio', 'insights', 'pairs', 'signals', 'bioage', 'readiness'] as const;
    expect(visibleCards(mine, true)).toEqual({ shown: ['insights', 'pairs', 'bioage'], hidden: ['cardio', 'signals', 'readiness'] });
    expect(visibleCards(mine, false)).toEqual({ shown: [...mine], hidden: [] });
    expect(visibleCards(['bioage'], true)).toEqual({ shown: ['bioage'], hidden: [] });
  });

  it('names the hidden cards in Today’s note, or only says Calm mode is on', () => {
    expect(calmNote(['cardio', 'signals', 'readiness'])).toBe('Calm mode is on: Cardio Load, Night Signals and Your Numbers are hidden.');
    expect(calmNote(['cardio'])).toBe('Calm mode is on: Cardio Load is hidden.');
    expect(calmNote([])).toBe('Calm mode is on.');
    expect(andList(['A', 'B'])).toBe('A and B');
    expect(andList([])).toBe('');
  });
});

describe('Opening Today, Option A (1.10.0-alpha.64, boards 157–159)', () => {
  beforeEach(async () => {
    await personalDb().settings.clear();
  });
  it('a list saved before it gets Three for Today first and Today in Motion after the top three, once', async () => {
    for (const k of [FOCUS_FEED_KEY, FOCUS_WORKOUT_KEY, FOCUS_METABOLISM_KEY, FOCUS_CARDIO_KEY, FOCUS_PAIRS_KEY, FOCUS_NEXT_KEY]) await setSetting(k, true);
    await setSetting(FOCUS_KEY, ['insights', 'pairs', 'next', 'readiness', 'bioage']);
    expect(await loadFocus()).toEqual(['actions', 'insights', 'pairs', 'motion', 'next', 'readiness', 'bioage']);
    expect(await getSetting(FOCUS_DAY_KEY, false)).toBe(true);
    // Motion taken out stays out; Three for Today cannot be: it holds the morning's guardrail
    await saveFocus(['bioage', 'actions', 'readiness']);
    expect(await loadFocus()).toEqual(['bioage', 'actions', 'readiness']);
    await saveFocus(['bioage', 'readiness']);
    expect(await loadFocus()).toEqual(['actions', 'bioage', 'readiness']);
    // a coach's list of the framework alone has none
    await saveFocus(['explore']);
    expect(await loadFocus()).toEqual(['explore']);
    expect(withDayCards(['explore'])).toEqual(['explore']);
  });
  it('Your Top Three are the first three shown; on a guardrail day Three for Today leads them', () => {
    expect(topAndRest(['bioage', 'cardio', 'actions', 'week'], false)).toEqual({ top: ['bioage', 'cardio', 'actions'], rest: ['week'] });
    expect(topAndRest(['bioage', 'cardio', 'week', 'actions'], true)).toEqual({ top: ['actions', 'bioage', 'cardio'], rest: ['week'] });
    expect(topAndRest(['bioage'], true)).toEqual({ top: ['bioage'], rest: [] });
  });
});
