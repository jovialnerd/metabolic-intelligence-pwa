import { afterEach, describe, expect, it, vi } from 'vitest';
import { Dexie } from 'dexie';
import { openPersonalDb, packDbName, type MarkerLog } from '../../src/data/db';
import { ensurePack, sha256Hex } from '../../src/data/pack-loader';
import type { DataPack } from '../../src/data/pack-types';
import { coverage } from '../../src/markers/coverage';
import { cascadeLinks, NODES } from '../../src/markers/network';
import { missingFromPack } from '../../src/stack/active';
import { pack, packText } from './pack';

const row = (metric: string, value: number, extra: Partial<MarkerLog> = {}): MarkerLog => ({ metric, date: '2026-12-08', value, unit: '', source: 'lab', tier: 'R', ...extra });

describe('marker coverage', () => {
  it('lists categories with graded rows, your real values, and what is still missing', () => {
    const latest = new Map([['hba1c', row('hba1c', 5.2)], ['crp', row('crp', 0.8, { estimate: true })]]);
    const cov = coverage(pack, latest);
    const glyc = cov.find((c) => c.id === 28)!;
    expect(glyc.measured).toEqual([{ label: 'HbA1c', value: '5.2 %' }]);
    expect(glyc.missing.some((m) => /HbA1c/.test(m.name))).toBe(false);
    expect(glyc.next).toMatch(/^Add fasting insulin/i);
    const infl = cov.find((c) => c.id === 3)!;
    expect(infl.measured).toEqual([]); // an estimate or default is not a measurement
    expect(cov.every((c) => pack.rows.some((r) => r.categoryId === c.id))).toBe(true);
  });
});

describe('cascade network', () => {
  it('counts links between the 20 systems and names the ones outside them', () => {
    const l = cascadeLinks([{ id: 'nad', cascadeTo: ['sirtuins', 'mito_dynamics', 'ddr', 'nfkb', 'elsewhere'] }, { id: 'mito_dynamics', cascadeTo: ['nfkb'] }]);
    expect(l.edges).toEqual([['nad', 'sirtuins'], ['nad', 'mito'], ['nad', 'p53'], ['nad', 'nfkb'], ['mito', 'nfkb']]);
    expect(l.inbound.get('nfkb')).toBe(2);
    expect(l.outbound.get('nad')).toBe(4);
    expect(l.unmapped).toBe(1);
    expect(NODES).toHaveLength(20);
    expect(cascadeLinks(undefined).edges).toEqual([]);
  });
});

describe('data pack swap', () => {
  const opened: Dexie[] = [];
  afterEach(async () => {
    vi.unstubAllGlobals();
    for (const d of opened.splice(0)) { d.close(); await Dexie.delete(d.name); }
  });
  it('a new pack keeps every personal row; dated changes to an ingredient it dropped are flagged, not lost', async () => {
    const personal = openPersonalDb('swap');
    opened.push(personal);
    await personal.markerLogs.add(row('hba1c', 5.2));
    await personal.stackConfig.add({ ingredientId: 'I12', effectiveDate: '2026-12-01', doseG: 0.015, createdAt: '2026-12-01T10:00:00Z' } as never);
    const before = { markers: await personal.markerLogs.count(), stack: await personal.stackConfig.count() };

    const v09: DataPack = { ...JSON.parse(packText), pack: 'v09' };
    v09.ingredients = v09.ingredients.filter((i) => i.id !== 'I12');
    const text = JSON.stringify(v09);
    const pointer = { pack: 'v09', file: 'datapack-v09.json', sha256: await sha256Hex(text), schema: 1 };
    vi.stubGlobal('fetch', vi.fn(async () => new Response(text, { status: 200 })));
    const state = await ensurePack('swap', pointer, '/');
    expect(state.status === 'ready' && state.pack).toBe('v09');
    if (state.status === 'ready') state.db.close();
    await Dexie.delete(packDbName('swap', 'v09'));

    expect({ markers: await personal.markerLogs.count(), stack: await personal.stackConfig.count() }).toEqual(before);
    expect(missingFromPack(v09, await personal.stackConfig.toArray()).map((r) => r.ingredientId)).toEqual(['I12']);
    expect(missingFromPack(pack, await personal.stackConfig.toArray())).toEqual([]);
  });
});
