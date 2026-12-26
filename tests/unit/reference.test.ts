import { describe, expect, it } from 'vitest';
import reference from '../../src/content/reference-v1.json';
import { loadReference, REFERENCE_KEYS, referenceTables } from '../../src/content/reference';
import { cascadeLinks } from '../../src/markers/network';
import type { LegacySnapshot } from '../../src/legacy/snapshot';

// The built-in reference ships in the public app: only these four reference tables, nothing personal.
describe('built-in reference content (1.10.0-alpha.18)', () => {
  it('holds exactly the four reference tables, versioned', () => {
    expect(reference.version).toBe(1);
    expect(Object.keys(reference).sort()).toEqual(['bioage', 'date', 'metabolic', 'version']);
    expect(Object.keys(reference.bioage).sort()).toEqual([...REFERENCE_KEYS.bioage].sort());
    expect(Object.keys(reference.metabolic)).toEqual([...REFERENCE_KEYS.metabolic]);
    expect(reference.bioage.AGING_DATA).toHaveLength(20);
    expect(reference.bioage.TIMELINE_DATA).toHaveLength(7);
    expect(reference.bioage.VICIOUS_CYCLES).toHaveLength(6);
    expect(reference.metabolic.RFD_PROTOCOLS).toHaveLength(5);
  });

  it('carries nothing personal: no form inputs, protocol, day plans, meals, doses tables or change log', () => {
    const text = JSON.stringify(reference);
    for (const banned of ['"inputs"', '"protocol"', 'MATCH_DAY', 'TRAINING_DAY', 'REST_DAY', 'CHANGES', 'SUPERFOODS', 'SUPP_MAP', 'QUICK_REF', 'in_age', 'in_weight', '"s":', '"n":']) {
      expect(text, banned).not.toContain(banned);
    }
    expect(text).not.toMatch(/\b(my|mine|Nova)\b/i);
  });

  it('draws the cascade network from the built-in tables', () => {
    expect(cascadeLinks(reference.bioage.AGING_DATA as never).edges.length).toBeGreaterThan(10);
  });

  it('an imported dashboard wins; without one, the built-in reference fills in', async () => {
    const snap = { kind: 'bioage', title: 'x', fileName: 'Personalized_BioAge_CellHomeostasis.html', importedAt: '2026-12-10T00:00:00Z', inputs: {}, protocol: [], consts: { AGING_DATA: [] } } as LegacySnapshot;
    expect(await referenceTables(snap, 'bioage')).toEqual({ consts: snap.consts, from: 'import', fileName: snap.fileName });
    const built = await referenceTables(null, 'metabolic');
    expect(built.from).toBe('built-in');
    expect(built.consts).toEqual((await loadReference()).metabolic);
    expect(Object.keys(built.consts)).toEqual(['RFD_PROTOCOLS']);
  });
});
