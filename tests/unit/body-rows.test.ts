import { describe, expect, it } from 'vitest';
import type { MarkerLog } from '../../src/data/db';
import { fatFreePoints, metricPoints, HIST_N } from '../../src/insights/history';
import { GROUPS, groupsFor, groupById } from '../../src/today/groups';
import { FOCUS_CARDS, FOCUS_DEFAULT, FOCUS_INSIGHTS } from '../../src/today/focus';

/** Body Composition's rows and the groups (Phase 13; 1.10.0-alpha.70 and 71). */
const row = (metric: string, date: string, value: number): MarkerLog => ({ metric, date, value, unit: '', source: 'withings', tier: 'F' }) as MarkerLog;

describe('Body Composition rows (1.10.0-alpha.71)', () => {
  it('one value a day, the last 8, oldest first', () => {
    const rows = Array.from({ length: 12 }, (_, i) => row('fat_pct', `2026-11-${String(i + 1).padStart(2, '0')}`, 18 + i / 10));
    const pts = metricPoints(rows, 'fat_pct');
    expect(pts).toHaveLength(HIST_N);
    expect(pts[0]!.date).toBe('2026-11-05');
    expect(pts[HIST_N - 1]!.v).toBeCloseTo(19.1);
    expect(metricPoints(rows, 'bone_mass')).toEqual([]);
  });

  it('fat-free mass: the scale’s own where it sends it, else weight minus fat mass on the days with both', () => {
    const own = [row('fat_free_mass', '2026-12-01', 64.2), row('weight', '2026-12-01', 78), row('fat_mass', '2026-12-01', 14)];
    expect(fatFreePoints(own)).toEqual({ pts: [{ date: '2026-12-01', v: 64.2 }], derived: false });
    const rows = [row('weight', '2026-12-14', 78.23), row('fat_mass', '2026-12-14', 14.25), row('weight', '2026-12-21', 77.8), row('fat_mass', '2026-12-21', 13.87), row('weight', '2026-12-22', 77.9)];
    const f = fatFreePoints(rows);
    expect(f.derived).toBe(true);
    // a day with weight alone has none
    expect(f.pts.map((p) => p.date)).toEqual(['2026-12-14', '2026-12-21']);
    expect(f.pts[1]!.v).toBeCloseTo(63.93, 6);
    expect(fatFreePoints([row('weight', '2026-12-21', 77.8)])).toEqual({ pts: [], derived: false });
  });
});

describe('Home’s groups (1.10.0-alpha.70)', () => {
  it('six groups, the Playbook only with the lifestyle layer', () => {
    expect(GROUPS.map((g) => g.name)).toEqual(['Readiness', 'Health', 'Body', 'Nutrition', 'Capabilities', 'Playbook']);
    expect(groupsFor(false).map((g) => g.id)).not.toContain('playbook');
    expect(groupById('playbook', false)).toBeNull();
    expect(groupById('playbook', true)?.links?.[0]?.href).toBe('#/plan/playbook');
  });

  it('every card in a group is a card the app can draw, and no card sits in two groups', () => {
    const known = new Set<string>([...Object.keys(FOCUS_CARDS), ...FOCUS_INSIGHTS, 'skin']);
    const seen = new Set<string>();
    for (const g of GROUPS) for (const c of g.cards) {
      expect(known.has(c), `${g.id}: ${c}`).toBe(true);
      expect(seen.has(c), `${c} twice`).toBe(false);
      seen.add(c);
    }
    // Biological Age and the Health card in Health; Capabilities is the old Health Score
    // and the Glycation Map's card between them (1.10.0-alpha.73), which draws only with the lifestyle layer
    expect(groupById('health', false)?.cards.slice(0, 3)).toEqual(['healthsum', 'glycation', 'bioage']);
    expect(FOCUS_CARDS.health[0]).toBe('Capabilities');
    expect(FOCUS_CARDS.healthsum[0]).toBe('Health');
  });

  it('a new list leaves the labs and scans to their groups', () => {
    for (const c of ['bioage', 'healthsum', 'glucose', 'lipids', 'crp']) expect(FOCUS_DEFAULT).not.toContain(c);
  });
});
