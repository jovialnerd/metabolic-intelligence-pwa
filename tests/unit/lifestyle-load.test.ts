import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BUNDLED_LIFESTYLE, checkLifestyle, loadLifestyle } from '../../src/lifestyle/load';

/** The lifestyle pack loader (phase 1): checksum, pack name and the ported formulas' fingerprint. */
const text = readFileSync('staging-data/lifestyle-v05.json', 'utf8');
const pointer = JSON.parse(readFileSync('staging-data/lifestyle.json', 'utf8')) as { pack: string; file: string; sha256: string; schema: number };

describe('lifestyle pack loader', () => {
  it('has no pack outside staging builds', async () => {
    expect(BUNDLED_LIFESTYLE).toBeNull();
    expect(await loadLifestyle()).toEqual({ status: 'none' });
  });

  it('loads the pack when its checksum matches', async () => {
    const s = await checkLifestyle(text, pointer);
    expect(s.status).toBe('ready');
    if (s.status === 'ready') expect(s.pack.counts).toMatchObject({ actions: 53 });
  });

  it('refuses a damaged file', async () => {
    const s = await checkLifestyle(text.replace('"v05"', '"v04"'), pointer);
    expect(s).toMatchObject({ status: 'error', message: expect.stringMatching(/damaged/) });
  });

  it('refuses a pack whose formulas changed since the port', async () => {
    const pack = JSON.parse(text);
    pack.fingerprint.engine = '0000000000000000';
    const altered = JSON.stringify(pack);
    const { sha256Hex } = await import('../../src/data/pack-loader');
    const s = await checkLifestyle(altered, { ...pointer, sha256: await sha256Hex(altered) });
    expect(s).toMatchObject({ status: 'error', message: expect.stringMatching(/engine/) });
  });

  it('fetches from the build base and caches a good load', async () => {
    const calls: string[] = [];
    const orig = globalThis.fetch;
    globalThis.fetch = (async (url: string) => {
      calls.push(url);
      return new Response(text, { status: 200 });
    }) as typeof fetch;
    try {
      const a = await loadLifestyle(pointer, '/staging/');
      const b = await loadLifestyle(pointer, '/staging/');
      expect(a.status).toBe('ready');
      expect(b).toBe(a);
      expect(calls).toEqual(['/staging/data/lifestyle-v05.json']);
    } finally {
      globalThis.fetch = orig;
    }
  });
});
