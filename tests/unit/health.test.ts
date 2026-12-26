import { describe, expect, it } from 'vitest';
import { capacityEstimate, formValue, systemId, systemScores, type DashSupp, type DashSystem } from '../../src/engine/capacity';
import { healthModel, sentenceCase } from '../../src/health/model';
import type { LegacySnapshot } from '../../src/legacy/snapshot';

/**
 * Made-up inputs and a reduced system and supplement list. The expected scores were produced by the BioAge
 * dashboard's own calculateScores on exactly these inputs (tests/real/real-health.test.ts checks the full port
 * against the real page).
 */
const SYSTEMS: DashSystem[] = [
  { id: 'nad', name: 'NAD⁺ Metabolism', baseline33: 92, avg65: 40 },
  { id: 'mtor', name: 'mTOR Regulation', baseline33: 88, avg65: 48 },
  { id: 'hormones', name: 'Hormonal Balance', baseline33: 90, avg65: 48 },
  { id: 'calcium', name: 'Calcium Signaling', baseline33: 90, avg65: 65 },
  { id: 'mito', name: 'Mitochondrial QC', baseline33: 90, avg65: 52 }
];
const SUPPS: DashSupp[] = [
  { name: 'Alpha', input: 'in_alpha', threshold: 250, targets: [{ sys: 'nad', boost: 12 }, { sys: 'mito', boost: 6 }] },
  { name: 'Omega', input: 'in_omega3', threshold: 2, targets: [{ sys: 'mtor', boost: 3 }] },
  { name: 'Beta', input: 'in_beta', threshold: 100, targets: [{ sys: 'calcium', boost: 30 }] }
];
const FIT: Record<string, string> = { in_age: '58', in_bf: '14', in_visceral: '4', in_weight: '80', in_protein: '150', in_train_hrs: '9', in_rest: '1', in_vo2: '46', in_sleep: '82', in_egfr: '95', in_hba1c: '5.1', in_glucose: '4.9', in_hdl: '1.8', in_trig: '0.9', in_testo: '18', in_free_t: '260', in_tsh: '1.4', in_vitd_lab: '110', in_sbp: '118', in_dbp: '72', in_pwv: '7.5', in_rhr: '52', in_rpe: '8', in_omega3: '3', in_alpha: '300', in_beta: '150' };
const LOW: Record<string, string> = { in_age: '70', in_bf: '31', in_visceral: '13', in_weight: '95', in_protein: '70', in_train_hrs: '1', in_vo2: '28', in_sleep: '60', in_egfr: '70', in_hba1c: '6.1', in_glucose: '6.4', in_hdl: '0.9', in_trig: '2.6', in_testo: '11', in_free_t: '180', in_tsh: '4.6', in_vitd_lab: '40', in_sbp: '146', in_dbp: '90', in_pwv: '11', in_rhr: '82' };
const reader = (v: Record<string, string>) => (id: string) => formValue(v[id]);

describe('dashboard system scores (port)', () => {
  it('reads form values the way the dashboard did', () => {
    expect([formValue('4.5'), formValue(''), formValue(undefined), formValue('abc'), formValue('12 mg')]).toEqual([4.5, 0, 0, 0, 12]);
  });
  it('matches the dashboard on made-up inputs, with and without supplements', () => {
    expect(systemScores(reader(FIT), SYSTEMS, SUPPS)).toEqual({ nad: 97, mtor: 91, hormones: 99, calcium: 100, mito: 100 });
    expect(systemScores(reader(FIT), SYSTEMS, SUPPS, false)).toEqual({ nad: 85, mtor: 88, hormones: 99, calcium: 98, mito: 97 });
    expect(systemScores(reader(LOW), SYSTEMS, SUPPS)).toEqual({ nad: 22, mtor: 21, hormones: 25, calcium: 48, mito: 38 });
    expect(systemScores(reader({}), SYSTEMS, SUPPS)).toEqual({ nad: 93, mtor: 96, hormones: 84, calcium: 100, mito: 89 });
  });
  it('with supplements off, only the dose inputs read 0 (a dose that is also a diet input drops out of both)', () => {
    const off = systemScores(reader(FIT), SYSTEMS, SUPPS, false);
    const cleared = systemScores(reader({ ...FIT, in_alpha: '0', in_omega3: '0', in_beta: '0' }), SYSTEMS, SUPPS, true);
    expect(off).toEqual(cleared);
  });
  it('caps at 100 and floors at 10', () => {
    const s = systemScores(reader({ ...FIT, in_beta: '500' }), [{ id: 'calcium', name: 'C', baseline33: 90, avg65: 65 }], SUPPS);
    expect(s.calcium).toBe(100);
    const low = systemScores(reader({ in_age: '95', in_bf: '45', in_visceral: '25' }), [{ id: 'nad', name: 'N', baseline33: 92, avg65: 40 }], []);
    expect(low.nad).toBe(10);
  });
});

describe('capacity estimate (renderAgingPerformance)', () => {
  const p = { young: 95, old: 62, systems: ['mito_dynamics', 'nad', 'pi3k_akt'] };
  it('maps the comparison ids to the dashboard’s and places the mean between 65 and 33', () => {
    expect(systemId('mito_dynamics')).toBe('mito');
    expect(systemId('pi3k_akt')).toBe('pi3k');
    expect(capacityEstimate(p, { mito: 100, nad: 87, pi3k: 100 })).toEqual({ avg: 96, you: 94 });
    expect(capacityEstimate(p, { mito: 81, nad: 57 })).toEqual({ avg: 69, you: 84 });
  });
  it('uses 50 when no system has a score, and stays between typical at 65 and peak at 33', () => {
    expect(capacityEstimate(p, {})).toEqual({ avg: 50, you: 77 });
    expect(capacityEstimate(p, { mito: 10, nad: 10, pi3k: 10 }).you).toBe(62);
    expect(capacityEstimate({ young: 90, old: 45, systems: ['x'] }, { x: 100 }).you).toBe(90);
  });
});

function snap(over: Partial<LegacySnapshot['consts']> = {}, inputs: Record<string, string> = FIT): LegacySnapshot {
  return {
    kind: 'bioage',
    title: 'Personalized Cellular Homeostasis Dashboard',
    fileName: 'b.html',
    importedAt: '2026-12-08T10:00:00.000Z',
    inputs: Object.fromEntries(Object.entries(inputs).map(([k, v]) => [k, { value: v }])),
    protocol: [],
    consts: {
      SYSTEMS: SYSTEMS as never,
      SUPP_MAP: SUPPS as never,
      PERFORMANCE_DATA: [
        { title: 'Aerobic Capacity (VO₂max)', young: 95, old: 62, unit: '% of maximum', youngLabel: '~45-50 mL/kg/min', oldLabel: '~30-35 mL/kg/min', systems: ['mito_dynamics', 'nad'], explanation: 'Made-up text.' },
        { title: 'Maximal Strength (1RM)', young: 92, old: 68, unit: '% of peak', youngLabel: 'Peak', oldLabel: 'Lower', systems: ['hormones', 'mtor', 'calcium'], explanation: 'More text.' },
        { title: 'Broken', young: 'x' }
      ] as never,
      ...over
    }
  };
}

describe('Health Score model from a dashboard snapshot', () => {
  it('builds each capacity both ways, with averages and sentence-case titles', () => {
    const m = healthModel(snap())!;
    expect(m.capacities.map((c) => c.title)).toEqual(['Aerobic capacity (VO₂max)', 'Maximal strength (1RM)']);
    expect(m.capacities[0]!.entered).toEqual({ avg: 99, you: 95 });
    expect(m.capacities[0]!.none).toEqual({ avg: 91, you: 92 });
    expect(m.capacities[1]!.systems.map((s) => [s.id, s.entered, s.none])).toEqual([['hormones', 99, 99], ['mtor', 91, 88], ['calcium', 100, 98]]);
    expect(m.avg).toEqual({ entered: Math.round((95 + m.capacities[1]!.entered.you) / 2), none: Math.round((92 + m.capacities[1]!.none.you) / 2), young: 94, old: 65 });
    expect(m.importedAt).toBe('2026-12-08T10:00:00.000Z');
  });
  it('is null without a BioAge snapshot or its reference data', () => {
    expect(healthModel(null)).toBeNull();
    expect(healthModel({ ...snap(), kind: 'metabolic' })).toBeNull();
    expect(healthModel(snap({ PERFORMANCE_DATA: [] as never }))).toBeNull();
    expect(healthModel(snap({ SYSTEMS: undefined as never }))).toBeNull();
  });
  it('keeps words that are not plain capitalised (acronyms, units) in sentence case', () => {
    expect(sentenceCase('Power Output (Force × Velocity)')).toBe('Power output (force × velocity)');
    expect(sentenceCase('Injury Resistance & Tissue Integrity')).toBe('Injury resistance & tissue integrity');
    expect(sentenceCase('NAD⁺ Metabolism')).toBe('NAD⁺ metabolism');
  });
});

describe('the made-up dashboard page used by the end-to-end tests', () => {
  it('imports to the numbers e2e/focus.spec.ts expects', async () => {
    const { HEALTH_HTML } = await import('./import-fixtures');
    const { dashboard } = await import('../../src/import/sources/dashboard');
    const { openSource } = await import('../../src/import/source');
    const p = await dashboard.parse(await openSource(new Blob([HEALTH_HTML]), 'Personalized_BioAge_CellHomeostasis.html'));
    expect(p.warnings).toEqual([]);
    const m = healthModel(p.snapshots![0]!)!;
    expect(m.avg).toEqual({ entered: 93, none: 92, young: 94, old: 65 });
    expect(m.capacities.map((c) => [c.entered.you, c.none.you])).toEqual([[95, 92], [91, 91]]);
  });
});
