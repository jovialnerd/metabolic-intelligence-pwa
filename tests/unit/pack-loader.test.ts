import { afterEach, describe, expect, it, vi } from 'vitest';
import { Dexie } from 'dexie';
import { readFileSync } from 'node:fs';
import { ensurePack, sha256Hex } from '../../src/data/pack-loader';
import type { DataPack } from '../../src/data/pack-types';
import { packDbName } from '../../src/data/db';
import { pack, packText, pointer } from './pack';

afterEach(async () => {
  vi.unstubAllGlobals();
  await Dexie.delete(packDbName('test', pointer.pack!));
});

const serve = (body: string) => vi.fn(async () => new Response(body, { status: 200 }));

describe('loading the data pack', () => {
  it('fills the pack database once from the bundled file', async () => {
    const fetchMock = serve(packText);
    vi.stubGlobal('fetch', fetchMock);
    const first = await ensurePack('test', pointer, '/');
    expect(first.status).toBe('ready');
    if (first.status !== 'ready') return;
    expect(await first.db.ingredients.count()).toBe(pack.ingredients.length);
    expect(await first.db.ledger.count()).toBe(pack.ledger.length);
    expect(await first.db.limits.count()).toBe(pack.limits.length);
    first.db.close();
    const second = await ensurePack('test', pointer, '/');
    expect(second.status).toBe('ready');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    if (second.status === 'ready') second.db.close();
  });

  it('refuses a file that does not match its checksum', async () => {
    vi.stubGlobal('fetch', serve(packText.replace('"Keep"', '"Drop"')));
    const r = await ensurePack('test', pointer, '/');
    expect(r.status).toBe('error');
  });

  it('names the older packs a new one replaces (the Stack flags what changed, 1.10.0-alpha.61)', async () => {
    const old = JSON.parse(readFileSync('public/data/datapack-v09.json', 'utf8')) as DataPack;
    const oldText = JSON.stringify(old);
    const oldPointer = { pack: 'v09', file: 'datapack-v09.json', sha256: await sha256Hex(oldText), schema: 1 };
    vi.stubGlobal('fetch', vi.fn(async () => new Response(oldText, { status: 200 })));
    const a = await ensurePack('swaptest', oldPointer, '/');
    expect(a.status === 'ready' && a.replaced).toBeUndefined(); // a fresh phone replaces nothing
    if (a.status === 'ready') a.db.close();
    vi.stubGlobal('fetch', serve(packText));
    const b = await ensurePack('swaptest', pointer, '/');
    expect(b.status === 'ready' && b.replaced).toEqual(['v09']);
    if (b.status === 'ready') b.db.close();
    await Dexie.delete(packDbName('swaptest', pointer.pack!));
  });

  it('reports no pack when the build has none', async () => {
    expect((await ensurePack('test', { pack: null }, '/')).status).toBe('none');
  });
});
