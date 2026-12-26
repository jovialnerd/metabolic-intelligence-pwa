import { describe, expect, it } from 'vitest';
import type { Setup } from '../../src/setup/rules';
import type { FocusCard } from '../../src/today/focus';
import { layoutCards, layoutFor, layoutTop, LAYOUTS, mergeRest } from '../../src/today/layouts';

/** Opening Today, Option B (board 160; 1.10.0-alpha.65): layouts by profile. */
const st = (picks: Setup['picks']) => ({ picks }) as Setup;
const LIST: FocusCard[] = ['actions', 'insights', 'pairs', 'motion', 'next', 'readiness', 'plan', 'signals', 'workout', 'cardio', 'feel', 'bioage', 'week'];

describe('layouts by profile', () => {
  it('are picked from the main goal at the start; a setup kept simple, or none, gets Busy mornings', () => {
    expect(layoutFor(st(['athlete', 'longevity']))).toBe('athlete');
    expect(layoutFor(st(['longevity']))).toBe('longevity');
    expect(layoutFor(st(['coach']))).toBe('coach');
    expect(layoutFor(st(['everyday']))).toBe('busy');
    expect(layoutFor(st([]))).toBe('busy');
    expect(layoutFor(null)).toBe('busy');
  });

  it('put their top first, then your other cards in your order', () => {
    expect(layoutCards('athlete', LIST, { guardToday: false, lifestyle: true })).toEqual({
      top: ['actions', 'cardio', 'signals'],
      rest: ['insights', 'pairs', 'motion', 'next', 'readiness', 'plan', 'workout', 'feel', 'bioage', 'week']
    });
    expect(layoutCards('busy', LIST, { guardToday: false, lifestyle: true })).toEqual({ top: ['actions'], rest: LIST.slice(1) });
    // the coach layout: the framework, no personal scores
    expect(layoutCards('coach', LIST, { guardToday: false, lifestyle: true })).toEqual({ top: ['explore'], rest: [] });
  });

  it('keep the top even when you left one of its cards out of your list', () => {
    const mine = LIST.filter((c) => c !== 'signals');
    expect(layoutCards('athlete', mine, { guardToday: false, lifestyle: true }).top).toEqual(['actions', 'cardio', 'signals']);
  });

  it('let this morning’s guardrail come first, above the top (safety first)', () => {
    const l = layoutCards('longevity', LIST, { guardToday: true, lifestyle: true });
    expect(l.top).toEqual(['actions', 'priorities', 'next', 'signals']);
    expect(l.rest).not.toContain('actions');
    expect(layoutCards('athlete', LIST, { guardToday: true, lifestyle: true }).top).toEqual(['actions', 'cardio', 'signals']);
    // the coach layout has no Three for Today to lift
    expect(layoutCards('coach', ['explore'], { guardToday: true, lifestyle: true }).top).toEqual(['explore']);
  });

  it('leave Today’s Priorities out of the top in builds without the Playbook, and Calm mode’s cards too', () => {
    // Biological Age left the longevity top in 1.10.0-alpha.70 (labs and scans live in Home › Health)
    expect(layoutTop('longevity', false)).toEqual(['next', 'signals']);
    expect(layoutCards('athlete', LIST, { guardToday: false, lifestyle: true, calmHidden: ['readiness', 'signals', 'cardio', 'priorities'] }).top).toEqual(['actions']);
  });

  it('keep the top’s cards in their places in your list when the cards under it move', () => {
    const top = LAYOUTS.athlete.top;
    const list: FocusCard[] = ['actions', 'insights', 'cardio', 'pairs', 'signals', 'week'];
    // move week first under the top, hide pairs, add feel
    expect(mergeRest(list, top, ['week', 'insights', 'feel'])).toEqual(['actions', 'week', 'cardio', 'insights', 'signals', 'feel']);
    expect(mergeRest(list, top, ['insights', 'pairs', 'week'])).toEqual(list);
  });
});
