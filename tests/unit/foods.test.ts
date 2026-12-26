import { describe, expect, it } from 'vitest';
import foodsJson from '../../src/content/foods-v1.json';
import map from '../../tools/foods-map.json';
import { amountOf, categoryFoods, foodView, isOpen, LEVEL_TEXT, type FoodsContent } from '../../src/markers/foods';
import { pack } from './pack';

// 1.10.0-alpha.29: foods from the user's workbook MetabolicMarkers_and_Nutrients_v10.xlsx, row by row
// (reports/foods-v10.md). The values are USDA SR Legacy scaled to the workbook's serving.
const f = foodsJson as unknown as FoodsContent;
const row = (n: number) => f.rows.find((r) => r.row === n)!;
const view = (n: number) => foodView(pack, f, row(n));

describe('foods: the workbook, as built', () => {
  it('holds all 217 rows of v10, 103 foods, in the data pack’s 32 categories', () => {
    expect(f.workbook.file).toBe('MetabolicMarkers_and_Nutrients_v10.xlsx');
    expect(f.rows).toHaveLength(217);
    expect(Object.keys(f.foods)).toHaveLength(103);
    expect(new Set(f.rows.map((r) => r.cat)).size).toBe(32);
    for (const r of f.rows) expect(pack.categories.some((c) => c.id === r.cat), `row ${r.row}`).toBe(true);
  });

  it('keeps every source, reference and data-pack ingredient it names', () => {
    for (const r of f.rows) {
      for (const k of [...(r.evidence ?? []), ...(r.source ? [r.source] : [])]) expect(f.sources[k], `row ${r.row} ${k}`).toBeDefined();
      if (r.ref) expect(f.refs[r.ref], `row ${r.row}`).toBeDefined();
      for (const id of r.pack ?? []) expect(pack.ingredients.some((i) => i.id === id), `row ${r.row} ${id}`).toBe(true);
      expect(r.why.length, `row ${r.row}`).toBeGreaterThan(10);
    }
    expect(Object.keys(map.sources).sort()).toEqual(Object.keys(f.sources).sort());
  });

  it('matches USDA for the spot-checked values (per 100 g): pumpkin seeds Mg 592 mg, Brazil nuts Se 1,917 µg, beef liver Cu 9.755 mg', () => {
    expect(f.foods['pumpkin-seed-kernels-dried']!.perGram['magnesium']! * 100).toBeCloseTo(592, 0);
    expect(f.foods['brazil-nuts-dried']!.perGram['selenium']! * 100).toBeCloseTo(1917, 0);
    expect(f.foods['beef-liver']!.perGram['copper']! * 100).toBeCloseTo(9.755, 2);
  });
});

describe('foods: grading', () => {
  it('grades a nutrient by its share of the Daily Value: 20% or more high, 10–19% a source, less small', () => {
    const seeds = view(174); // 30 g pumpkin seeds
    expect(seeds.lines[0]!.amount).toBeCloseTo(177.6, 1);
    expect(seeds.lines[0]!.dv).toBeCloseTo(177.6 / 420, 6);
    expect(seeds.level).toBe('high');
    expect(view(177).level).toBe('small'); // a banana's potassium: about 430 mg of 4,700
    expect(LEVEL_TEXT[view(174).level]).toBe('High source');
  });

  it('grades EPA + DHA against the EU claim amount the reason points to', () => {
    const salmon = view(101); // triglycerides: 2 g a day
    expect(amountOf(f, row(101), 'epa_dha')).toBeCloseTo(2.35, 1);
    expect(salmon.level).toBe('meets');
    expect(salmon.refText).toMatch(/2 g a day/);
    expect(view(55).lines).toHaveLength(1); // tuna canned in water, a lean protein, shows protein only
  });

  it('calls a serving low in sodium at 140 mg or less (FDA)', () => {
    const r = f.rows.find((x) => x.cat === 14 && x.food === 'cauliflower')!;
    expect(foodView(pack, f, r).level).toBe('low');
  });

  it('shows the data pack’s grade for the same category beside a food, or its verdict where it grades none', () => {
    const salmon = view(101);
    expect(salmon.graded).toEqual([{ ingredientId: 'I06', name: expect.stringMatching(/Fish Oil/), grade: pack.rows.find((x) => x.categoryId === 13 && x.ingredientId === 'I06')!.grade, verdict: expect.any(String) }]);
    const beet = view(190);
    expect(beet.level).toBe('trial');
    expect(beet.graded[0]).toMatchObject({ ingredientId: 'I10', grade: pack.rows.find((x) => x.categoryId === 29 && x.ingredientId === 'I10')!.grade });
    expect(view(203).graded).toEqual([{ ingredientId: 'I50', name: 'Fisetin', grade: null, verdict: 'Insufficient evidence' }]);
  });

  it('flags a serving above an upper limit for total intake: Brazil nuts’ selenium, beef liver’s vitamin A and copper', () => {
    expect(view(196).flags.map((x) => [x.nutrientId, x.over])).toEqual([['selenium', true]]);
    const liver = view(164).flags.map((x) => x.nutrientId).sort();
    expect(liver).toEqual(['copper', 'retinol']);
    expect(view(99).flags).toEqual([expect.objectContaining({ nutrientId: 'copper', over: false })]); // 45 g: near, not over
  });

  it('folds reasons from laboratory studies, missing values and no source', () => {
    expect(view(203).level).toBe('lab');
    expect(isOpen(view(203))).toBe(false);
    expect(view(64).level).toBe('unsupported'); // grapefruit "for drainage"
    expect(view(137).level).toBe('notindata'); // asparagus for folate, which v10 does not give
  });

  it('lists a category’s foods once each, best supported first', () => {
    const c13 = categoryFoods(pack, f, 13);
    expect(c13.map((v) => v.row.row)).toEqual([106, 103, 105, 102, 101, 104]); // trial, EU claims, then EPA + DHA meeting the claim amount
    const c27 = categoryFoods(pack, f, 27);
    expect(new Set(c27.map((v) => v.row.food)).size).toBe(c27.length);
  });
});
