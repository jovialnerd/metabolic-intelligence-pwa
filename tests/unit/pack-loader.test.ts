import { afterEach, describe, expect, it, vi } from 'vitest';
import { Dexie } from 'dexie';
import { ensurePack } from '../../src/data/pack-loader';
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

  it('reports no pack when the build has none', async () => {
    expect((await ensurePack('test', { pack: null }, '/')).status).toBe('none');
  });
});
