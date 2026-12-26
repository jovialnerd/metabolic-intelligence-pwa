import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { DataPack } from '../../src/data/pack-types';
import { BUNDLED_KITCHEN, checkKitchen } from '../../src/kitchen/load';
import type { KitchenPack } from '../../src/kitchen/types';
import { bars, biggestSpreads, choosable, citedSources, compositionFor, cookingOf, dayAmounts, kitchenText, organicHigh, shortCitation, sourcingOf, stackBuying, wayOf } from '../../src/kitchen/view';

/**
 * Cooking and buying (Phase 15, boards 175–176; 1.10.0-alpha.74). The kitchen pack from workbook v05, its parity with
 * Excel when a food's method is changed (tests/fixtures/kitchen/golden.json, scripts/kitchen-golden.py: LibreOffice's
 * recalculation of a copy with Ingredient Master's Preparation (choose) set to each other method), and the views.
 */
const text = readFileSync('public/data/kitchen-v05.json', 'utf8');
const pointer = JSON.parse(readFileSync('public/data/kitchen.json', 'utf8')) as { pack: string; file: string; sha256: string; schema: number };
const k = JSON.parse(text) as KitchenPack;
const p = JSON.parse(readFileSync('public/data/datapack-v11.json', 'utf8')) as DataPack;
const golden = JSON.parse(readFileSync('tests/fixtures/kitchen/golden.json', 'utf8')) as { workbook: string; results: Array<{ id: string; preparation: string; doseG: number; perDay: Record<string, number> }> };
const ids = new Set(p.ingredients.map((i) => i.id));

describe('kitchen pack', () => {
  it('comes from workbook v05, the same file as data pack v11, and the build carries its pointer', () => {
    expect(k.pack).toBe('v05');
    expect(k.source.sha256).toBe((p as unknown as { source: { sha256: string } }).source.sha256);
    expect(BUNDLED_KITCHEN).toEqual(pointer);
    expect(golden.workbook).toBe(k.source.workbook);
  });

  it('holds the counts read from the workbook', () => {
    expect(k.counts).toEqual({ cooking: 183, cookingFoods: 101, choosableFoods: 43, preparations: 111, sourcing: 175, organic: 6 });
  });

  it('every row resolves to a data pack item; foods only cook, every item can be bought', () => {
    for (const r of [...k.cooking, ...k.sourcing]) expect(ids.has(r.id)).toBe(true);
    for (const id of Object.keys(k.preparations)) expect(p.ingredients.find((i) => i.id === id)?.type).toBe('Food');
  });

  it('no item of any stack has a choice of method: the choice never changes a stack total', () => {
    const inStack = p.ingredients.filter((i) => i.stackRole !== 'None').map((i) => i.id);
    expect(inStack.filter((id) => k.preparations[id])).toEqual([]);
  });

  it('the workbook’s own method is the data pack’s, and its composition row is the data pack’s', () => {
    for (const [id, way] of Object.entries(k.chosen)) {
      expect(way).toBe(p.ingredients.find((i) => i.id === id)?.preparation);
      expect(k.preparations[id]!.find((x) => x.preparation === way)!.values).toEqual(p.composition[id]);
    }
  });

  it('a day’s amounts for every other method match Excel with that method chosen (68 methods, 61 nutrients)', () => {
    expect(golden.results.length).toBe(68);
    let n = 0;
    for (const g of golden.results) {
      const i = p.ingredients.find((x) => x.id === g.id)!;
      expect(g.doseG).toBe(i.doseG);
      const c = compositionFor(k, p, g.id, g.preparation);
      const keys = new Set([...Object.keys(c), ...Object.keys(g.perDay)]);
      for (const nut of keys) {
        const app = (c[nut] ?? 0) * i.doseG!;
        const xl = g.perDay[nut] ?? 0;
        expect(Math.abs(app - xl), `${g.id} ${g.preparation} ${nut}`).toBeLessThanOrEqual(1e-9 * Math.max(1, Math.abs(xl)));
        n++;
      }
    }
    expect(n).toBeGreaterThan(1000);
  });

  it('loads a good file and refuses a damaged one', async () => {
    expect((await checkKitchen(text, pointer)).status).toBe('ready');
    expect((await checkKitchen(text.replace('"v05"', '"v04"'), pointer)).status).toBe('error');
  });
});

describe('cooking and buying views', () => {
  it('your way: the workbook’s method until you pick one that the food has', () => {
    expect(wayOf(k, p, 'I128', {})).toBe('Poached, boiled or steamed');
    expect(wayOf(k, p, 'I128', { I128: 'Pan-fried' })).toBe('Pan-fried');
    expect(wayOf(k, p, 'I128', { I128: 'Smoked' })).toBe('Poached, boiled or steamed');
    expect(choosable(k, 'I128')).toEqual(['Poached, boiled or steamed', 'Roasted in the oven', 'Grilled or broiled', 'Pan-fried', 'Breaded and deep-fried']);
    expect(choosable(k, 'I06')).toEqual([]);
  });

  it('chicken breast as the boards draw it', () => {
    const bs = bars(cookingOf(k, 'I128'));
    expect(bs.map((b) => [b.row.preparation, Number(b.row.times!.toFixed(1))])).toEqual([
      ['Poached, boiled or steamed', 1], ['Roasted in the oven', 5.3], ['Grilled or broiled', 4.8], ['Pan-fried', 4.4], ['Breaded and deep-fried', 8.8]
    ]);
    expect(bs[4]!.share).toBe(1);
    const day = dayAmounts(k, p, 'I128', 'Poached, boiled or steamed')!;
    expect(day.map((d) => [d.id, Number(d.value!.toFixed(2)), d.unit])).toEqual([['protein', 43.47, 'g'], ['potassium', 280.5, 'mg'], ['zinc', 1.46, 'mg'], ['vitamin_b6', 0.49, 'mg']]);
    expect(dayAmounts(k, p, 'I128', 'Grilled or broiled')![0]!.value).toBeCloseTo(45.81, 2);
  });

  it('texts lose their source codes; the codes become the data pack’s sources', () => {
    const grilled = cookingOf(k, 'I128').find((r) => r.preparation === 'Grilled or broiled')!;
    expect(kitchenText(grilled.grill)).not.toMatch(/\(P\d+\)/);
    const src = citedSources(p, grilled.grill, sourcingOf(k, 'I128')!.sources);
    expect(src.map((s) => s.id)).toEqual(['P32', 'P10', 'P19', 'P21']);
    expect(shortCitation(src[1]!)).toBe('Commission Regulation (EU) 2023/915 on maximum… (2023)');
    expect(kitchenText('Wine and beer were not tested. Boil it.')).toBe('Boil it.');
  });

  it('Home › Nutrition: the full stack’s buying and where the method matters most', () => {
    const full = p.ingredients.filter((i) => i.stack.full).map((i) => i.id);
    const b = stackBuying(k, full);
    expect([b.rows, b.high.map((r) => r.id), b.medium]).toEqual([25, ['I06', 'I18', 'I24', 'I25', 'I32'], 8]);
    expect(biggestSpreads(k).map((s) => [s.id, Math.round(s.top), s.lowest])).toEqual([
      ['I88', 31, 'Boiled or poached'], ['I170', 11, 'Canned in water, drained'], ['I128', 9, 'Poached, boiled or steamed'], ['I100', 7, 'Tofu, raw or simmered'], ['I162', 4, 'Microwaved']
    ]);
    expect(organicHigh(k).length).toBe(12);
    expect(k.organic.map((x) => x.label)).toEqual(['What is well shown', 'What is not shown', 'Where it is worth the money', 'Where it does not help', 'Never a reason to eat less', 'Glycation']);
  });
});
