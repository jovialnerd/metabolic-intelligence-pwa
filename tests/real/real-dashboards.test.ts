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
});

describe.skipIf(!M)('real Metabolic Intelligence dashboard', () => {
  it('reads the day plans and protocols', async () => {
    const p = await parse(M!);
    const s = p.snapshots![0]!;
    console.log(`metabolic: consts ${Object.entries(s.consts).map(([k, v]) => `${k}=${Array.isArray(v) ? v.length : typeof v}`).join(', ')}; warnings: ${p.warnings.join(' ') || 'none'}`);
    expect(s.kind).toBe('metabolic');
    expect(p.warnings).toEqual([]);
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
