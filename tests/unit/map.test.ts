import { describe, expect, it } from 'vitest';
import type { MarkerLog } from '../../src/data/db';
import { CAPACITIES } from '../../src/health/capacities';
import { alsoFeeds, capacitiesOf, capacityByKey, capacityLinks } from '../../src/health/capacity-links';
import { easiestTier, FAMILIES, familyOf } from '../../src/markers/families';
import { freshness, provenance, provenanceText, sourceWords, whenText } from '../../src/markers/provenance';
import { pack } from './pack';

// Map (navigation build 3, 1.10.0-alpha.43): families, the capacity ↔ category links, and provenance and freshness.

const row = (o: Partial<MarkerLog>): MarkerLog => ({ metric: 'albumin', date: '2026-12-01', value: 45, unit: 'g/L', source: 'lab', tier: 'R', ...o });

describe('families of the 32 categories (boards 88 and 96)', () => {
  it('put every category of the data pack in exactly one family', () => {
    const ids = FAMILIES.flatMap((f) => f.ids);
    expect(FAMILIES).toHaveLength(7);
    expect(new Set(ids).size).toBe(ids.length);
    expect([...ids].sort((a, b) => a - b)).toEqual(pack.categories.map((c) => c.id).sort((a, b) => a - b));
    expect(familyOf(23)).toBe('Fuel & Metabolism');
    expect(familyOf(25)).toBe('Hormones & Recovery');
    expect(familyOf(99)).toBeNull();
  });

  it('name the easiest way to measure a category: home, then lab, specialty, research', () => {
    expect(easiestTier([{ tier: 'R' }, { tier: 'F' }])).toBe('F');
    expect(easiestTier([{ tier: 'S', altTiers: ['R'] }])).toBe('R');
    expect(easiestTier([{ tier: null }])).toBe('X');
    for (const c of pack.categories) expect(['F', 'R', 'S', 'X']).toContain(easiestTier(c.markers));
  });
});

describe('capacities and the categories behind them (board 95)', () => {
  it('link both ways: a category feeds every capacity that lists it', () => {
    for (const c of CAPACITIES)
      for (const l of capacityLinks(c)) expect(capacitiesOf(l.id).map((x) => x.id), `${c.id} ${l.id}`).toContain(c.id);
    const fed = new Set(CAPACITIES.flatMap((c) => capacityLinks(c).map((l) => l.id)));
    for (const id of pack.categories.map((c) => c.id)) if (!fed.has(id)) expect(capacitiesOf(id)).toEqual([]);
  });

  it('find a capacity by its id, or by its place for the old Health Score addresses', () => {
    expect(capacityByKey('power')?.id).toBe('power');
    expect(capacityByKey('2')?.id).toBe(CAPACITIES[2]!.id);
    expect(capacityByKey('nope')).toBeUndefined();
  });

  it('say which other capacities a category feeds', () => {
    const multi = pack.categories.map((c) => c.id).find((id) => capacitiesOf(id).length >= 4)!;
    const caps = capacitiesOf(multi);
    const line = alsoFeeds(multi, caps[0]!.id);
    expect(line.startsWith('Also feeds ')).toBe(true);
    expect(line).toMatch(new RegExp(`\\+${caps.length - 3}$`));
    expect(alsoFeeds(multi, null).startsWith('Feeds ')).toBe(true);
    const single = pack.categories.map((c) => c.id).find((id) => capacitiesOf(id).length === 1);
    if (single) expect(alsoFeeds(single, capacitiesOf(single)[0]!.id)).toBe('');
  });
});

describe('provenance and freshness on every value', () => {
  it('words each source', () => {
    expect(sourceWords(row({ lab: 'LifeLabs' }))).toBe('Lab results, LifeLabs');
    expect(sourceWords(row({ source: 'polar', externalId: 'hc:1' }))).toBe('Polar watch via Health Connect');
    expect(sourceWords(row({ source: 'polar' }))).toBe('Polar watch');
    expect(sourceWords(row({ source: 'withings' }))).toBe('Withings scale');
    expect(sourceWords(row({ source: 'dashboard' }))).toBe('Your BioAge dashboard');
    expect(sourceWords(row({ source: 'self' }))).toBe('Typed by you');
    expect(sourceWords(row({ source: 'com.fitbit.FitbitMobile', externalId: 'hc:2' }))).toBe('Fitbit via Health Connect');
    expect(sourceWords(row({ source: 'com.example.app', externalId: 'hc:3' }))).toBe('Another app via Health Connect');
  });

  it('says when, in days for the last week', () => {
    expect(whenText('2026-12-20', '2026-12-20')).toBe('today');
    expect(whenText('2026-12-19T22:10:00', '2026-12-20')).toBe('yesterday');
    expect(whenText('2026-12-15', '2026-12-20')).toBe('5 days ago');
    expect(whenText('2026-12-01', '2026-12-20')).not.toMatch(/ago/);
    expect(whenText('0000-01-01', '2026-12-20')).toBe('undated');
  });

  it('is due by the source’s “due after” days: labs 122, the scale 10, the watch 2', () => {
    expect(freshness(row({ date: '2026-12-10' }), '2026-12-20')).toEqual({ status: 'fresh', text: 'due again in 112 days' });
    expect(freshness(row({ date: '2026-08-01' }), '2026-12-20').status).toBe('due');
    expect(freshness(row({ date: '2026-01-01' }), '2026-12-20').status).toBe('overdue');
    expect(freshness(row({ source: 'withings', metric: 'weight', tier: 'F', date: '2026-12-08' }), '2026-12-20').status).toBe('due');
    expect(freshness(row({ source: 'polar', metric: 'hr_night', tier: 'F', date: '2026-12-19' }), '2026-12-20')).toEqual({ status: 'fresh', text: 'due again in 1 day' });
    expect(freshness(row({ estimate: true }), '2026-12-20').status).toBe('estimate');
    expect(freshness(row({ date: '0000-01-01', source: 'dashboard' }), '2026-12-20').status).toBe('undated');
    // a field test has no due date: only its age is shown
    expect(freshness(row({ source: 'self', metric: 'grip_strength', tier: 'F' }), '2026-12-20')).toEqual({ status: 'any', text: '' });
  });

  it('counts the live readings and names the latest one', () => {
    const rows = [
      row({ id: 1, date: '2026-06-01', lab: 'LifeLabs' }),
      row({ id: 2, date: '2026-12-01', lab: 'Dynacare' }),
      row({ id: 3, date: '2026-12-01', lab: 'Dynacare', value: 44, supersedes: 2 }),
      row({ id: 4, metric: 'crp', date: '2026-12-05' })
    ];
    const pv = provenance(rows, 'albumin', '2026-12-20')!;
    expect(pv).toMatchObject({ count: 2, last: '2026-12-01', source: 'Lab results, Dynacare' });
    // the source stays in the data, not in the words on screen (1.10.0-alpha.67)
    expect(provenanceText(pv)).toBe('2 readings · last 1 Dec 2026 · due again in 103 days');
    expect(provenance(rows, 'ferritin', '2026-12-20')).toBeNull();
  });
});
