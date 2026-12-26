import { describe, expect, it } from 'vitest';
import sciencePack from '../../src/content/science-v1.json';
import type { Science, ScienceRef } from '../../src/content/science';
import type { MarkerLog } from '../../src/data/db';
import {
  capacityCategories, categoryLimits, delivered, EXTRA_METRICS, GOAL_FIRST, headline, HIDDEN, listOrder, MARKER_METRICS, MARKER_METRICS_BY_NAME, markerViews, readsLike, slots, statusOf, supplements, verdict, watchlist
} from '../../src/markers/categories';
import { coverage } from '../../src/markers/coverage';
import { METRICS } from '../../src/metrics/registry';
import { activeStack, DEFAULT_CHOICE, limitFlags } from '../../src/stack/active';
import { pack, packV09 } from './pack';

const s = sciencePack as unknown as Science;
const ref = (id: string) => s.references.find((r) => r.id === id) as ScienceRef;
const row = (metric: string, value: number, extra: Partial<MarkerLog> = {}): MarkerLog => ({ metric, date: '2026-11-28', value, unit: '', source: 'manual', tier: 'F', ...extra });
const info = (m: string) => ({ estimate: METRICS[m]?.estimate });
const cat = (id: number) => pack.categories.find((c) => c.id === id)!;
const views = (id: number, latest: Map<string, MarkerLog>, age: number | null = 56) => markerViews(cat(id), latest, s, age, (_r, x) => x.value, info);
const lat = (...rows: MarkerLog[]) => new Map(rows.map((r) => [r.metric, r]));

describe('Metabolism categories: the explicit marker map', () => {
  it('names the app’s metrics for every v08 marker of all 32 categories, in pack order (schema-1 pack v09)', () => {
    expect(packV09.categories).toHaveLength(32);
    for (const c of packV09.categories) {
      expect(MARKER_METRICS[c.id], `category ${c.id}`).toBeDefined();
      expect(MARKER_METRICS[c.id], `category ${c.id} markers`).toHaveLength(c.markers.length);
    }
    const ids = [...Object.values(MARKER_METRICS).flat(2), ...Object.values(EXTRA_METRICS).flat().flatMap((x) => x.metrics)];
    for (const id of ids) expect(METRICS[id], id).toBeDefined();
  });

  it('schema 2 maps by marker name: every name is a marker of its category in the pack, every metric is registered', () => {
    expect(pack.categories).toHaveLength(32);
    for (const [id, names] of Object.entries(MARKER_METRICS_BY_NAME)) {
      const c = cat(Number(id));
      for (const [name, metrics] of Object.entries(names)) {
        expect(c.markers.map((m) => m.name), `category ${id}`).toContain(name);
        for (const m of metrics) expect(METRICS[m], m).toBeDefined();
      }
    }
    // each metric v09 mapped still has a marker, except whole-blood NAD+, which the workbook removed
    const before = new Set(Object.values(MARKER_METRICS).flat(2));
    const now = new Set(Object.values(MARKER_METRICS_BY_NAME).flatMap((x) => Object.values(x).flat()));
    expect([...before].filter((m) => !now.has(m))).toEqual(['nad_blood']);
    expect(pack.removedMarkers!.some((r: { name: string }) => r.name === 'Whole-blood NAD+')).toBe(true);
  });

  it('puts 10 categories in scored, 8 in range, 3 waiting for data and 11 in learn', () => {
    // 1.10.0-alpha.29: TSH by age (Surks 2007), the hs-CRP groups (CDC/AHA 2003), electrolytes and PT/INR against the
    // lab's range move 2, 3, 16 and 18 to range
    const n = (k: string) => pack.categories.filter((c) => statusOf(c.id) === k).length;
    expect([n('scored'), n('range'), n('needs'), n('learn')]).toEqual([10, 8, 3, 11]);
  });

  it('adds the field tests the capacities use to 22 and 24 (v10 lists sit-to-stand power itself)', () => {
    expect(slots(cat(22)).filter((x) => x.extra).map((x) => x.metrics[0])).toEqual(['gait_speed_max']);
    expect(slots(cat(22)).find((x) => x.name.startsWith('Sit-to-stand power'))?.metrics).toEqual(['sts_30s', 'sts_power_rel']);
    expect(slots(cat(24)).find((x) => x.extra)?.metrics).toEqual(['single_leg_stance_ec']);
  });
});

describe('reads like: the doc’s rules', () => {
  it('interpolates between band midpoints: VO₂max 34.0 reads like about 40 (the worked example)', () => {
    expect(readsLike(ref('vo2max'), 34)).toEqual({ kind: 'age', age: 40 });
    expect(readsLike(ref('gaitmax'), 2.62)).toEqual({ kind: 'age', age: 47 });
  });

  it('says "25 or younger" beyond the youngest band and names the oldest band beyond it', () => {
    expect(readsLike(ref('vo2max'), 50)).toEqual({ kind: 'younger', age: 25 });
    expect(readsLike(ref('pwv'), 5.5)).toEqual({ kind: 'younger', age: 25 });
    expect(readsLike(ref('vo2max'), 15)).toMatchObject({ kind: 'older', label: '70–79' });
  });

  it('gives no age where the values peak after 25: grip and chair stands', () => {
    expect(readsLike(ref('grip'), 40)).toEqual({ kind: 'peak', label: '30–35' });
    expect(readsLike(ref('sts30'), 25)).toEqual({ kind: 'peak', label: '30–39' });
  });

  it('gives no age and no verdict without a better direction', () => {
    expect(ref('vitd').better).toBeUndefined();
    expect(readsLike(ref('vitd'), 78)).toBeNull();
    expect(verdict(ref('vitd'), 78, 62.1)).toBeNull();
    expect(verdict(ref('pwv'), 7.6, 8.1)).toBe('better');
    expect(verdict(ref('grip'), 36, 37.5)).toBe('worse');
  });
});

describe('headlines: a count, never a score', () => {
  it('counts the measured markers that beat your age’s value (22, three field tests at 56)', () => {
    const latest = lat(row('grip_strength', 40), row('sts_30s', 25), row('gait_speed_max', 2.62));
    const v = views(22, latest);
    expect(v.map((x) => x.metric)).toEqual(['sts_30s', 'grip_strength', 'gait_speed_max']); // v10's marker order
    expect(v.find((x) => x.metric === 'gait_speed_max')!.readsLike).toEqual({ kind: 'age', age: 47 });
    expect(headline(cat(22), v, latest, 56)).toMatchObject({ count: '3 of 3', text: 'measured read younger than your age' });
  });

  it('does not count estimates or undated readings', () => {
    const est = lat(row('vo2max_fitness_test', 41));
    expect(headline(cat(23), views(23, est), est, 56).line).toBe('Estimates only: bars, no age reading');
    const undated = lat(row('gait_speed_max', 2.62, { date: '0000-01-01' }));
    const v = views(22, undated);
    expect(v[0]!.real).toBe(false);
    expect(v[0]!.readsLike).toBeNull();
  });

  it('asks for a birth date before comparing, and names the next step when nothing is measured', () => {
    const latest = lat(row('grip_strength', 40));
    expect(headline(cat(22), views(22, latest, null), latest, null).line).toMatch(/birth date/);
    // v10 lists strength first (Established), lean mass by DXA after it
    expect(headline(cat(27), [], new Map(), 56).line).toBe('Not measured yet; log strength');
    expect(headline(cat(13), [], new Map(), 56).line).toBe('Not measured yet; add apolipoprotein B at the next draw');
  });

  it('counts markers for ranges, explains what a waiting category needs, and what learn ones are', () => {
    const latest = lat(row('vitamin_d_25oh', 78, { tier: 'R' }), row('b12', 420, { tier: 'R' }), row('ferritin', 96, { tier: 'R' }));
    expect(headline(cat(12), views(12, latest), latest, 56).line).toBe('3 of 16 markers measured');
    expect(headline(cat(8), [], new Map(), 56).line).toBe('Waits for a sleep reference by age');
    expect(headline(cat(2), [], new Map(), 56).line).toBe('0 of 16 markers measured');
    expect(headline(cat(9), [], new Map(), 56).line).toBe('Specialty and research tests only');
    // v10 adds two specialty tests to 35 (nailfold capillaroscopy, retinal capillary density)
    expect(headline(cat(35), [], new Map(), 56).line).toBe('Specialty and research tests only');
    expect(headline(cat(18), [], new Map(), 56).line).toBe('0 of 11 markers measured');
    expect(headline(cat(17), [], new Map(), 56).line).toBe('Not measured yet');
  });
});

describe('the list', () => {
  it('opens with the goal’s categories, then the rest by panel, with 20 hidden', () => {
    const o = listOrder(pack.categories, 'athlete');
    expect(o.first.map((c) => c.id)).toEqual(GOAL_FIRST.athlete);
    expect(o.hidden.map((c) => c.id)).toEqual([...HIDDEN]);
    const rest = o.panels.flatMap((p) => p.cats.map((c) => c.id));
    expect(rest).toHaveLength(32 - 6 - 1);
    expect(rest.some((id) => GOAL_FIRST.athlete.includes(id))).toBe(false);
    expect(o.panels[0]!.panel).toBe('Fuel & Glucose');
    expect(listOrder(pack.categories, null).first).toEqual([]);
  });
});

describe('what moves it: v08 supplements, nutrients and limits', () => {
  const items = activeStack(pack, DEFAULT_CHOICE, [], '2026-12-16');
  const stack = new Map(items.map((i) => [i.ingredient.id, i.doseG]));

  it('lists the graded supplements best first, marks your stack and the approximate compositions', () => {
    const sp = supplements(pack, 12, stack);
    // v10 (workbook v03): vitamin D3 + K2 is B here, vitamin C and zinc rose to B, spirulina replaced chlorella
    expect(sp.map((x) => `${x.ingredient.id} ${x.grade}`)).toEqual(['I07 B', 'I11 B', 'I08 B', 'I12 B', 'I24 C']);
    expect(sp.every((x) => x.inStack)).toBe(true);
    expect(sp.find((x) => x.ingredient.id === 'I24')!.approximate).toBe(true);
    expect(sp.find((x) => x.ingredient.id === 'I11')!.approximate).toBe(false);
    // v09 lowered the glycinate to 0.5 g: 70.5 mg elemental magnesium, 17% of the Daily Value (v08: 1.5 g, 211.5 mg)
    const mg = sp.find((x) => x.ingredient.id === 'I07')!.delivers.find((d) => d.nutrientId === 'magnesium')!;
    expect(mg.amount).toBeCloseTo(70.5, 1);
    expect(Math.round(mg.dv! * 100)).toBe(17);
  });

  it('delivers fish oil’s EPA and DHA at its dose, and nothing for pure creatine', () => {
    const fish = delivered(pack, 'I06', 1.8);
    expect(fish.map((d) => d.nutrientId).slice(0, 2).sort()).toEqual(['dha_22_6_n_3', 'epa_20_5_n_3']);
    expect(fish.find((d) => d.nutrientId === 'epa_20_5_n_3')!.amount).toBeCloseTo(0.594, 2);
    expect(delivered(pack, 'I01', 5)).toEqual([]);
  });

  it('shows the same upper-limit rows the Stack check computes, with the workbook’s status', () => {
    const lim = categoryLimits(supplements(pack, 12, stack), limitFlags(pack, items));
    const mg = lim.find((f) => f.limit.nutrientId === 'magnesium')!;
    expect(mg.total).toBeCloseTo(pack.checks.stackTotals['magnesium']!.fullGated, 1);
    expect(mg.status).toBe(pack.checks.stackStatus['magnesium']!.fullGated);
    // The limit covers supplemental forms only: the food powders (NSF "Exempt (food)") are left out of the comparison
    expect(mg.supplementOnly).toBe(true);
    const supplemental = items.filter((i) => i.ingredient.nsf !== 'Exempt (food)').reduce((t, i) => t + (pack.composition[i.ingredient.id]?.['magnesium'] ?? 0) * i.doseG, 0);
    expect(mg.compared).toBeCloseTo(supplemental, 6);
    expect(mg.compared).toBeLessThan(mg.total);
    expect(lim.map((f) => f.limit.nutrientId)).toContain('vitamin_d');
    const fishCat = categoryLimits(supplements(pack, 22, stack), limitFlags(pack, items));
    expect(fishCat.map((f) => f.limit.nutrientId)).toEqual(['magnesium', 'epa_dha_combined', 'copper', 'manganese', 'calcium']);
  });

  it('keeps the watch-list apart: 12 rows for 23, 12 for 9 and none graded in 9', () => {
    expect(watchlist(pack, 23)).toHaveLength(12);
    expect(watchlist(pack, 9)).toHaveLength(12);
    expect(supplements(pack, 9, stack)).toEqual([]);
  });
});

describe('weekly review coverage, on the same map', () => {
  it('counts a category measured from its mapped metrics and names the next draw', () => {
    const latest = lat(row('vitamin_d_25oh', 78, { tier: 'R' }));
    const c12 = coverage(pack, latest).find((c) => c.id === 12)!;
    expect(c12.measured).toEqual([{ label: '25(OH)D', value: '78 nmol/L' }]);
    expect(c12.missing.map((m) => m.name)).not.toContain('25(OH)D');
    // v10 lists ferritin and transferrin saturation as two markers
    expect(c12.next).toBe('Add ferritin at the next draw');
  });
});

describe('Health Score › Categories Behind It (board 67)', () => {
  it('lists the category that measures a capacity first, then those its cell systems map to, once each, 20 left out', async () => {
    const { CAPACITIES } = await import('../../src/health/capacities');
    const power = CAPACITIES.find((c) => c.id === 'power')!;
    const links = capacityCategories(power.metrics, power.systems, (m) => METRICS[m]?.category);
    expect(links[0]).toEqual({ id: 22, via: null });
    expect(links.map((l) => l.id)).toEqual([22, 2, 23, 10, 27]);
    expect(links.find((l) => l.id === 27)?.via).toBe('mtor');
    const injury = CAPACITIES.find((c) => c.id === 'injury')!;
    expect(capacityCategories(injury.metrics, injury.systems, (m) => METRICS[m]?.category).map((l) => l.id)).not.toContain(20);
  });
});
