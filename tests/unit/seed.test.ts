import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { personalDb } from '../../src/data/personal';
import { liveRows } from '../../src/import/pipeline';
import { parseFile, recogniseFile } from '../../src/import/run';
import { latestSnapshot } from '../../src/legacy/snapshot';
import { applySeed, isSeed, SEED_KIND, seedApplied, type StagingSeed } from '../../src/setup/seed';
import { HEALTH_HTML, METABOLIC_HTML } from './import-fixtures';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/** A seed made the way scripts/staging-seed.ts makes it, from the synthetic dashboard pages. */
async function makeSeed(): Promise<StagingSeed> {
  const imports = [];
  for (const [name, html] of [
    ['Personalized_BioAge_CellHomeostasis.html', HEALTH_HTML],
    ['MetabolicIntelligence_Dashboard.html', METABOLIC_HTML]
  ] as const) {
    const r = await recogniseFile(new File([html], name, { type: 'text/html' }));
    if ('error' in r) throw new Error(r.error);
    imports.push(await parseFile(r, {}, () => undefined));
  }
  // The seed travels as JSON: what the app reads must survive the trip unchanged.
  return JSON.parse(JSON.stringify({ kind: SEED_KIND, version: 1, created: '2026-12-15T21:00:00.000Z', imports }));
}

let seed: StagingSeed;
beforeAll(async () => {
  seed = await makeSeed();
});

const serve = (body: unknown, init: ResponseInit = { status: 200 }) => (async () => new Response(typeof body === 'string' ? body : JSON.stringify(body), init)) as typeof fetch;

afterEach(async () => {
  const db = personalDb();
  await Promise.all(db.tables.map((t) => t.clear()));
});

describe('staging seed', () => {
  it('brings both pages in as two import batches, with their snapshots and values, once', async () => {
    const applied = await applySeed('/staging/seed/staging-baseline.json', serve(seed));
    expect(applied?.batches).toHaveLength(2);
    expect(applied?.created).toBe('2026-12-15T21:00:00.000Z');
    const db = personalDb();
    const batches = await db.imports.toArray();
    expect(batches.map((b) => b.fileName)).toEqual(['Personalized_BioAge_CellHomeostasis.html', 'MetabolicIntelligence_Dashboard.html']);
    expect(liveRows(await db.markerLogs.toArray())).toHaveLength(18);
    expect((await latestSnapshot(db, 'bioage'))?.protocol).toHaveLength(3);
    expect(await latestSnapshot(db, 'metabolic')).not.toBeNull();
    expect(await seedApplied()).toEqual(applied);
    // A second start adds nothing, even when the batches were undone and the install is empty again.
    expect(await applySeed('/x', serve(seed))).toBeNull();
    await Promise.all([db.markerLogs.clear(), db.imports.clear(), db.settings.where('key').startsWith('legacy.').delete()]);
    expect(await applySeed('/x', serve(seed))).toBeNull();
    expect(await db.imports.count()).toBe(0);
  });

  it('does nothing when the server has no seed, serves a page in its place, or a file of another shape', async () => {
    expect(await applySeed('/x', serve('Not found', { status: 404 }))).toBeNull();
    expect(await applySeed('/x', serve('<!doctype html><html><body>app</body></html>'))).toBeNull();
    expect(await applySeed('/x', serve({ ...seed, kind: 'something-else' }))).toBeNull();
    expect(await applySeed('/x', serve({ ...seed, imports: [] }))).toBeNull();
    expect(await applySeed('/x', (async () => { throw new TypeError('offline'); }) as typeof fetch)).toBeNull();
    expect(await personalDb().imports.count()).toBe(0);
    expect(await seedApplied()).toBeNull();
  });

  it('the synthetic seed the staging browser test serves is what the importer makes today', () => {
    const fixture = JSON.parse(readFileSync(join(process.cwd(), 'tests/fixtures/staging-seed-synthetic.json'), 'utf8')) as StagingSeed;
    const fresh = structuredClone(seed);
    for (const p of fresh.imports) for (const s of p.snapshots ?? []) s.importedAt = fresh.created;
    // If this fails after a change to the dashboard adapter, regenerate the fixture from tests/unit/import-fixtures.ts.
    expect(fixture).toEqual(fresh);
  });

  it('checks the file’s shape', () => {
    expect(isSeed(seed)).toBe(true);
    expect(isSeed(null)).toBe(false);
    expect(isSeed({ ...seed, version: 2 })).toBe(false);
    expect(isSeed({ ...seed, imports: [{ ...seed.imports[0], observations: 'x' }] })).toBe(false);
  });
});
