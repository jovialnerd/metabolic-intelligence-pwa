import { describe, expect, it } from 'vitest';
import { BAR, barItemFor, movedTo, ROUTES } from '../../src/app/nav';

describe('navigation build 1 (1.10.0-alpha.30)', () => {
  it('has four places in the bar, in a fixed order, the same for everyone', () => {
    // Home since 1.10.0-alpha.70 (Phase 13); the place keeps its id and its address, #/today
    expect(BAR.map((b) => b.label)).toEqual(['Home', 'Plan', 'Map', 'Library']);
  });

  it('every screen belongs to exactly one place in the bar', () => {
    for (const r of ROUTES) {
      const owners = BAR.filter((b) => (b.covers as readonly string[]).includes(r));
      expect(owners, r).toHaveLength(1);
    }
    expect(barItemFor('train')).toBe('plan');
    // Home › Nutrition › Your Stack and Home › Playbook since 1.10.0-alpha.70
    expect(barItemFor('stack')).toBe('today');
    expect(barItemFor('plan', 'playbook')).toBe('today');
    expect(barItemFor('plan', 'action')).toBe('today');
    expect(barItemFor('plan')).toBe('plan');
    expect(barItemFor('markers')).toBe('map');
    expect(barItemFor('you')).toBe('today');
    expect(barItemFor('inbox')).toBe('today');
    expect(barItemFor('insights')).toBe('today');
  });

  it('sends the moved addresses to their new places, and leaves every other address alone', () => {
    expect(movedTo('#/today/settings')).toBe('#/you');
    expect(movedTo('#/today/plan')).toBe('#/plan');
    expect(movedTo('#today/settings')).toBe('#/you');
    for (const h of ['#/today', '#/today/readiness', '#/today/checkin', '#/markers', '#/markers/cap/power', '#/markers/cats', '#/markers/bioage/vascular', '#/train', '#/stack/timing', '#/markers/import', '#/library', '#/insights', '#/you', '#/plan', '']) {
      expect(movedTo(h), h).toBeNull();
    }
  });

  it('navigation build 3 (1.10.0-alpha.43): Health Score, Body, Bio-age and Metabolism lead into Map', () => {
    expect(movedTo('#/today/health')).toBe('#/markers/caps');
    expect(movedTo('#/today/health/2')).toBe('#/markers/cap/2');
    expect(movedTo('#/today/body')).toBe('#/markers/body');
    expect(movedTo('#/today/bioage')).toBe('#/markers/bioage');
    expect(movedTo('#/markers/metabolism')).toBe('#/markers/cats/all');
    expect(movedTo('#/markers/metabolism/23')).toBe('#/markers/cat/23');
  });
});
