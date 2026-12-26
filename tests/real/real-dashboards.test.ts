/**
 * Reads the two old dashboards on this machine (counts only are printed). Skipped unless given:
 *   MI_REAL_BIOAGE=/path/Personalized_BioAge_CellHomeostasis.html MI_REAL_METABOLIC=/path/MetabolicIntelligence_Dashboard.html npx vitest run tests/real
 * MI_REAL_OTHER_HTML=/path/any-other-page.html checks that an unrelated page gets the plain message.
 */
import { readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { describe, expect, it } from 'vitest';
import { recogniseFile } from '../../src/import/run';
import { openSource } from '../../src/import/source';
import { recognise } from '../../src/import/sources';
import { LEGACY_TO_V08 } from '../../src/legacy/map';
import { snapshotObservations } from '../../src/legacy/values';
import { kdmStatus, phenoAgeStatus } from '../../src/markers/bioage';
import type { MarkerLog } from '../../src/data/db';
import { dashPlans } from '../../src/legacy/dayplan';
import { activeStack } from '../../src/stack/active';
import { buildDayPlan, DEFAULT_ANCHORS } from '../../src/today/dayplan';
import { pack } from '../unit/pack';

const B = process.env.MI_REAL_BIOAGE;
const M = process.env.MI_REAL_METABOLIC;
const O = process.env.MI_REAL_OTHER_HTML;

/** As the Choose step does: a File, as the phone hands it over. */
const pick = (path: string) => recogniseFile(new File([readFileSync(path)], basename(path), { type: 'text/html' }));

async function parse(path: string) {
  const src = await openSource(new Blob([readFileSync(path)]), basename(path));
  const hit = recognise(src);
  expect(hit?.adapter.id).toBe('dashboard');
  return hit!.adapter.parse(src);
}

describe.skipIf(!B)('real BioAge dashboard', () => {
  it('reads inputs, the 63-item protocol and the reference data', async () => {
    const p = await parse(B!);
    const s = p.snapshots![0]!;
    console.log(`bioage: ${Object.keys(s.inputs).length} inputs, ${s.protocol.length} protocol items, consts ${Object.keys(s.consts).join(', ')}; warnings: ${p.warnings.join(' ') || 'none'}`);
    expect(s.kind).toBe('bioage');
    expect(s.protocol).toHaveLength(63);
    expect(s.protocol.every((x) => LEGACY_TO_V08[x.inputId])).toBe(true);
    expect(p.warnings).toEqual([]);
  });
  it('is recognised from a File, as the Choose step does', async () => {
    const r = await pick(B!);
    expect('summary' in r && r.summary.title).toBe('BioAge dashboard');
  });
  it('its values: 23 real labs, 5 PhenoAge defaults, DEXA estimates; PhenoAge 4 of 9, KDM 6 of 10', async () => {
    const s = (await parse(B!)).snapshots![0]!;
    const obs = snapshotObservations(s);
    const labs = obs.filter((o) => o.tier === 'R');
    console.log(`bioage values: ${obs.length}, labs ${labs.length} (${labs.filter((o) => o.estimate).map((o) => o.metric).join(', ')} are defaults)`);
    expect(labs.filter((o) => !o.estimate)).toHaveLength(23);
    expect(labs.filter((o) => o.estimate).map((o) => o.metric).sort()).toEqual(['albumin', 'alp', 'crp', 'mcv', 'rdw']);
    expect(obs.filter((o) => o.metric.startsWith('dexa_')).every((o) => o.estimate)).toBe(true);
    const rows = obs.map((o) => ({ ...o }) as MarkerLog);
    const profile = { sex: 'male' as const, ageAt: { age: 65, on: '2026-12-09' } };
    const pheno = phenoAgeStatus(rows, profile, '2026-12-09');
    const kdm = kdmStatus(rows, profile, '2026-12-09');
    console.log(`PhenoAge ${pheno.status} ${'have' in pheno ? pheno.have : ''}; KDM ${kdm.status} ${'have' in kdm ? kdm.have : ''}, missing ${'missing' in kdm ? kdm.missing.join(', ') : ''}`);
    expect(pheno).toMatchObject({ status: 'incomplete', have: 4, need: 9 });
    expect(kdm).toMatchObject({ status: 'incomplete', have: 6, need: 10 });
  });
});

describe.skipIf(!M)('real Metabolic Intelligence dashboard', () => {
  it('reads the day plans and protocols', async () => {
    const p = await parse(M!);
    const s = p.snapshots![0]!;
    console.log(`metabolic: consts ${Object.entries(s.consts).map(([k, v]) => `${k}=${Array.isArray(v) ? v.length : typeof v}`).join(', ')}; warnings: ${p.warnings.join(' ') || 'none'}`);
    expect(s.kind).toBe('metabolic');
    expect(p.warnings).toEqual([]);
  });
  it('its three day plans: slots, items and what the default stack already covers (counts only)', async () => {
    const s = (await parse(M!)).snapshots![0]!;
    const plans = dashPlans(s, pack);
    const active = activeStack(pack, { mode: 'full', gate: true }, [], '2026-12-10');
    for (const day of ['training', 'match', 'rest'] as const) {
      const slots = plans[day] ?? [];
      const items = slots.flatMap((x) => x.items);
      const plan = buildDayPlan({ type: day, anchors: DEFAULT_ANCHORS, firstServe: '12:00', active, pack, weightKg: 80, dash: slots });
      const extras = plan.windows.flatMap((w) => w.entries).filter((e) => e.kind === 'dash');
      console.log(`${day}: ${slots.length} slots, ${items.length} items (${items.filter((i) => !i.ingredientId).length} not in v08); plan ${plan.windows.length} windows, ${extras.length} dashboard extras, ${plan.covered} covered`);
      expect(slots.length).toBeGreaterThanOrEqual(5);
      expect(items.every((i) => i.name.length <= 40)).toBe(true);
    }
  });
});

describe.skipIf(!M)('real Metabolic Intelligence dashboard, picked', () => {
  it('is recognised from a File, as the Choose step does', async () => {
    const r = await pick(M!);
    expect('summary' in r && r.summary.title).toBe('Metabolic Intelligence dashboard');
  });
});

describe.skipIf(!O)('an unrelated web page', () => {
  it('gets the plain message, naming dashboard pages', async () => {
    const r = await pick(O!);
    expect('error' in r && r.error).toMatch(/^Not a file this app reads.*old dashboard pages/);
  });
});
