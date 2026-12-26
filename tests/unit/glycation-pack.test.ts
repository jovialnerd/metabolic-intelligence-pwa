import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BUNDLED_GLYCATION, checkGlycation, loadGlycation } from '../../src/glycation/load';
import type { GlycationPack } from '../../src/glycation/types';
import type { DataPack } from '../../src/data/pack-types';

/**
 * The glycation pack (1.10.0-alpha.72, workbook v05's AGE layer): data only, staging only, no screen yet.
 * Nova, 24 December: drugs stay out of the app entirely.
 */
const text = readFileSync('staging-data/glycation-v05.json', 'utf8');
const pointer = JSON.parse(readFileSync('staging-data/glycation.json', 'utf8')) as { pack: string; file: string; sha256: string; schema: number };
const pack = JSON.parse(text) as GlycationPack;
const dp = JSON.parse(readFileSync('public/data/datapack-v11.json', 'utf8')) as DataPack;
const ids = new Set(dp.ingredients.map((i) => i.id));

describe('glycation pack', () => {
  it('comes from workbook v05, the same file as data pack v11', () => {
    expect(pack.pack).toBe('v05');
    expect(pack.source.workbook).toBe('MetabolicMarkers_Nutrients_SuperFoods_Supplements_v05.xlsx');
    expect(pack.source.sha256).toBe((dp as unknown as { source: { sha256: string } }).source.sha256);
  });

  it('holds the counts read from the workbook', () => {
    expect(pack.counts).toEqual({ stages: 6, proved: 5, mixed: 11, methods: 170, drugsLeftOut: 20, tests: 19, foodPrep: 183, sourcing: 175, organic: 36, early: 18, skinBands: 10 });
    expect(pack.methods).toHaveLength(170);
    expect(pack.foodPrep).toHaveLength(183);
  });

  it('carries no drug: no drug domain, no drug verdict, no drugs section', () => {
    expect(pack.methods.some((m) => /drug/i.test(m.domain) || m.verdict === 'Background only')).toBe(false);
    expect(new Set(pack.methods.map((m) => m.domain))).toEqual(new Set(['Lifestyle', 'Exposure', 'Food nature', 'Food preparation', 'Food and superfood', 'Supplement']));
    expect(JSON.stringify(pack.pathway)).not.toMatch(/Drugs that tried/);
    expect(pack.tests.map((t) => t.no)).toEqual([1, 2, 3, 4, 5]);
  });

  it('every step of the map points at a method that is carried', () => {
    const am = new Set(pack.methods.map((m) => m.id));
    for (const s of [...pack.pathway.proved, ...pack.pathway.mixed]) expect(am.has(s.method!)).toBe(true);
    for (const id of JSON.stringify(pack.pathway).match(/AM\d{3}/g) ?? []) expect(am.has(id)).toBe(true);
  });

  it('every food, source and early signal resolves to a data pack item', () => {
    for (const r of [...pack.foodPrep, ...pack.sourcing, ...pack.early]) expect(ids.has(r.id!)).toBe(true);
  });

  it("leaves out the map's example person", () => {
    for (const s of pack.pathway.stages) expect(Object.keys(s)).not.toContain('yours');
    expect(text).not.toMatch(/Your numbers now/);
  });

  it('the skin reading table: an average line and age rows from 18 to 70 or wider', () => {
    const { slope, start, bands } = pack.pathway.skin;
    expect(slope).toBeCloseTo(0.01895, 6);
    expect(start).toBeCloseTo(1.016, 6);
    expect(bands.length).toBe(10);
    for (const b of bands) expect(b.to).toBeGreaterThanOrEqual(b.from);
    expect(Math.min(...bands.map((b) => b.from))).toBeLessThanOrEqual(18);
    expect(Math.max(...bands.map((b) => b.to))).toBeGreaterThanOrEqual(70);
  });

  it('the ingredient columns of v05 come through in data pack v11', () => {
    const withLinks = dp.ingredients.filter((i) => i.ageLinks);
    expect(withLinks.length).toBeGreaterThan(0);
    // The Early Signals sheet and each item's row in Ingredient Master say the same.
    for (const e of pack.early) expect(dp.ingredients.find((i) => i.id === e.id)?.earlySignal).toBe(e.signal);
    expect(pack.early.filter((e) => e.signal.startsWith('Early signal')).length).toBe(7);
  });
});

describe('glycation pack loader', () => {
  it('has no pack outside staging builds', async () => {
    expect(BUNDLED_GLYCATION).toBeNull();
    expect(await loadGlycation()).toEqual({ status: 'none' });
  });

  it('loads a good file and refuses a damaged one', async () => {
    expect((await checkGlycation(text, pointer)).status).toBe('ready');
    expect(await checkGlycation(text.replace('"v05"', '"v04"'), pointer)).toMatchObject({ status: 'error', message: expect.stringMatching(/damaged/) });
  });

  it('fetches from the build base', async () => {
    const calls: string[] = [];
    const orig = globalThis.fetch;
    globalThis.fetch = (async (url: string) => {
      calls.push(url);
      return new Response(text, { status: 200 });
    }) as typeof fetch;
    try {
      expect((await loadGlycation(pointer, '/staging/')).status).toBe('ready');
      expect(calls).toEqual(['/staging/data/glycation-v05.json']);
    } finally {
      globalThis.fetch = orig;
    }
  });
});
