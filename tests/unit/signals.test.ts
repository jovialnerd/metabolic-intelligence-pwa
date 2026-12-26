import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { DataPack } from '../../src/data/pack-types';
import type { GlycationPack } from '../../src/glycation/types';
import { STAGES, stageWord } from '../../src/glycation/view';
import { metric } from '../../src/metrics/registry';
import { INPUT_SOURCES, inputSourceOf } from '../../src/markers/inputs';
import { BUNDLED_SIGNALS, checkSignals } from '../../src/signals/load';
import type { SignalsPack } from '../../src/signals/types';
import { averageOf, buildUpWord, changeLine, earlyOf, isLabelled, skinMeaning, skinWord, usualText } from '../../src/signals/view';

/**
 * The skin AGE reading and early signals (Phase 16, boards 177–178; Nova, 25 December; 1.10.0-alpha.75). The signals
 * pack from workbook v05, and the reading's rating against the workbook's own (tests/fixtures/signals/skin-golden.json,
 * scripts/skin-golden.py: LibreOffice's recalculation of a copy with made-up ages and readings).
 */
const text = readFileSync('public/data/signals-v05.json', 'utf8');
const pointer = JSON.parse(readFileSync('public/data/signals.json', 'utf8')) as { pack: string; file: string; sha256: string; schema: number };
const s = JSON.parse(text) as SignalsPack;
const p = JSON.parse(readFileSync('public/data/datapack-v11.json', 'utf8')) as DataPack;
const g = JSON.parse(readFileSync('staging-data/glycation-v05.json', 'utf8')) as GlycationPack;
const golden = JSON.parse(readFileSync('tests/fixtures/signals/skin-golden.json', 'utf8')) as { workbook: string; cases: Array<{ age: number; value: number; word: string; usual: string; stage4: string }> };

describe('signals pack', () => {
  it('comes from workbook v05, the same file as data pack v11; the build carries its pointer', () => {
    expect(s.source.sha256).toBe((p as unknown as { source: { sha256: string } }).source.sha256);
    expect(BUNDLED_SIGNALS).toEqual(pointer);
    expect(golden.workbook).toBe(s.source.workbook);
    expect(s.counts).toEqual({ bands: 10, rated: 5, guide: 7, early: 18, labelled: 7 });
  });

  it('the age table is the glycation pack’s; the guide leaves out what it predicts (Nova, 25 December)', () => {
    expect(s.skin.slope).toBe(g.pathway.skin.slope);
    expect(s.skin.start).toBe(g.pathway.skin.start);
    expect(s.skin.bands).toEqual(g.pathway.skin.bands);
    expect(s.skin.guide).toEqual(g.pathway.skin.guide.filter((x) => x.label !== 'What it predicts'));
    expect(text).not.toMatch(/What it predicts|1\.5 times the risk of death/);
  });

  it('early signals agree with the data pack and the glycation pack', () => {
    for (const e of s.early) {
      expect(p.ingredients.find((i) => i.id === e.id)?.earlySignal).toBe(e.signal);
      const ge = g.early.find((x) => x.id === e.id)!;
      expect([e.total, e.recent, e.trials, e.reviews, e.show]).toEqual([ge.total, ge.recent, ge.trials, ge.reviews, ge.show]);
    }
    expect(s.early.filter(isLabelled).map((e) => e.id).sort()).toEqual(['I34', 'I42', 'I50', 'I56', 'I57', 'I68', 'I70']);
    expect(earlyOf(s, 'I70')?.studies).toEqual(['32066221', '30880409', '41078451', '40421856', '41126340']);
  });

  it('loads a good file and refuses a damaged one', async () => {
    expect((await checkSignals(text, pointer)).status).toBe('ready');
    expect((await checkSignals(text.replace('"v05"', '"v04"'), pointer)).status).toBe('error');
  });
});

describe('the skin AGE reading', () => {
  it('rates each made-up reading as the workbook does (13 cases, 13 to 85 years)', () => {
    expect(golden.cases.length).toBe(13);
    for (const c of golden.cases) {
      expect(skinWord(s, c.value, c.age), `${c.age} ${c.value}`).toBe(c.word);
      expect(usualText(s, c.age), `${c.age}`).toBe(c.usual);
      expect(buildUpWord(s, c.value, c.age), `${c.age} ${c.value}`).toBe(c.stage4);
    }
  });

  it('stage 4 of the map reads it; no reading, no data', () => {
    expect(buildUpWord(s, null, 52)).toBe('No data');
    expect(stageWord(STAGES[4], {}, buildUpWord(s, 2.4, 52))).toBe('Watch');
    expect(stageWord(STAGES[4], {}, buildUpWord(s, 2.0, 52))).toBe('Good');
  });

  it('what it means, the change, and the average of three', () => {
    expect(skinMeaning('Above usual')).toMatch(/^Above usual: repeat it in a year\./);
    expect(skinMeaning('Usual for age')).toBeNull();
    expect(changeLine(2.3, 2.4)).toBe('Up 0.1 AU: under the smallest real change (about 0.6 AU), so no change.');
    expect(changeLine(2.4, 1.7)).toBe('Down 0.7 AU: more than the smallest real change (about 0.6 AU).');
    expect(averageOf([2.3, 2.5, 2.4])).toBe(2.4);
    expect(averageOf([])).toBeNull();
  });

  it('is a metric of its own and a source of the Inputs hub, with no file', () => {
    expect(metric('skin_af')).toMatchObject({ unit: 'AU', range: [0.5, 8], tier: 'S', category: 28 });
    const src = INPUT_SOURCES.find((x) => x.id === 'skinage')!;
    expect(src).toMatchObject({ dueDays: 365, enter: ['New reading', '#/markers/skinage'] });
    expect(src.csv).toBeUndefined();
    expect(inputSourceOf({ metric: 'skin_af', date: '2026-12-18', value: 2.4, unit: 'AU', source: 'skinage', tier: 'S' })?.id).toBe('skinage');
  });
});
