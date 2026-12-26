import { describe, expect, it } from 'vitest';
import type { MarkerLog } from '../../src/data/db';
import { METRICS } from '../../src/metrics/registry';
import { norm, scoreOf, search, studyParts, tokens, type SearchInput } from '../../src/search/search';
import { pack } from './pack';

// Search and ask (navigation build 4, 1.10.0-alpha.44; board 98): everything comes from the data pack and your data.

const input = (o: Partial<SearchInput> = {}): SearchInput => ({
  pack,
  metrics: Object.values(METRICS),
  latest: new Map(),
  stack: [],
  systems: [{ id: 'mtor', name: 'mTOR regulation', simply: 'growth and repair' }],
  foods: [{ key: 'salmon', name: 'Salmon, Atlantic', cats: [22, 13] }],
  reading: (_id, r) => `${r.value} · ${r.date}`,
  ...o
});

describe('words', () => {
  it('match without case, accents or punctuation', () => {
    expect(norm('Omega-3 (EPA+DHA)')).toBe('omega 3 epa dha');
    expect(tokens('  Vitamin   D ')).toEqual(['vitamin', 'd']);
    expect(norm('Café')).toBe('cafe');
  });

  it('rank the whole name, then its start, then a word start, then anywhere, then other fields', () => {
    expect(scoreOf(['magnesium'], 'Magnesium')).toBe(100);
    expect(scoreOf(['magnesium'], 'Magnesium Glycinate')).toBe(80);
    expect(scoreOf(['glycinate'], 'Magnesium Glycinate')).toBe(60);
    expect(scoreOf(['nesium'], 'Magnesium')).toBe(40);
    expect(scoreOf(['sleep'], 'Magnesium', 'helps sleep')).toBe(20);
    expect(scoreOf(['zinc'], 'Magnesium')).toBe(0);
    expect(scoreOf([], 'Magnesium')).toBe(0);
  });
});

describe('the answer card is the data pack’s, line by line', () => {
  it('magnesium: verdict, studies counted, grades, upper limit, timing', () => {
    const { answer } = search('magnesium', input());
    expect(answer?.ingredient.name).toBe('Magnesium Glycinate');
    const ing = answer!.ingredient;
    const ledger = pack.ledger.filter((l) => l.ingredientId === ing.id);
    expect(answer!.screened).toBe(ledger.length);
    expect(answer!.qualifying).toBe(ledger.filter((l) => l.qualifies).length);
    const rows = pack.rows.filter((r) => r.ingredientId === ing.id);
    const best = [...rows].sort((a, b) => a.grade.localeCompare(b.grade))[0]!.grade;
    expect(answer!.best).toBe(best);
    expect(answer!.bestFor.map((c) => c.id).sort((a, b) => a - b)).toEqual(rows.filter((r) => r.grade === best).map((r) => r.categoryId).sort((a, b) => a - b));
    const ul = pack.limits.find((l) => l.nutrientId === 'magnesium')!;
    expect(answer!.limits).toContainEqual({ label: 'Magnesium', text: `${ul.strictestUl} mg a day from supplements` });
    expect(answer!.mapCat).toBe(rows.find((r) => r.grade === best)!.categoryId);
  });

  it('no answer card for words that only touch an ingredient’s role', () => {
    expect(search('xyzzy', input()).answer).toBeNull();
    expect(search('xyzzy', input()).hits).toEqual([]);
    expect(search('   ', input())).toEqual({ answer: null, hits: [] });
  });
});

describe('hits, in groups: yours, your Map, the Library, the studies', () => {
  it('a marker with no reading offers Add, where it is entered', () => {
    const { hits } = search('hba1c', input());
    const m = hits.find((h) => h.kind === 'marker' && h.id === 'hba1c')!;
    expect(m.sub).toMatch(/^No reading yet · in .+ \(lab\)$/);
    expect(m.add).toBe('#/markers/lab');
    expect(m.href).toBe(`#/markers/cat/${METRICS.hba1c!.category}`);
  });

  it('a marker you have measured shows your reading, first', () => {
    const r: MarkerLog = { metric: 'hba1c', date: '2026-11-03', value: 5.3, unit: '%', source: 'lab', tier: 'R' };
    const { hits } = search('hba1c', input({ latest: new Map([['hba1c', r]]) }));
    expect(hits[0]).toMatchObject({ kind: 'marker', id: 'hba1c', sub: '5.3 · 2026-11-03' });
    expect(hits[0]!.add).toBeUndefined();
  });

  it('what is in your stack, with its dose and window', () => {
    const mg = pack.ingredients.find((i) => i.name === 'Magnesium Glycinate')!;
    const { hits } = search('magnesium', input({ stack: [{ id: mg.id, dose: '0.5 g', window: 'Wind-down' }] }));
    expect(hits.find((h) => h.kind === 'stack')).toMatchObject({ group: 'me', sub: '0.5 g · Wind-down', href: '#/plan' });
  });

  it('categories, cell systems, foods and studies', () => {
    const cat = search('glycaemic', input()).hits.find((h) => h.kind === 'category');
    expect(cat?.href).toMatch(/^#\/markers\/cat\/\d+$/);
    expect(search('mtor', input()).hits.find((h) => h.kind === 'system')?.href).toBe('#/library/system/mtor');
    const food = search('salmon', input()).hits.find((h) => h.kind === 'food')!;
    expect(food.href).toBe('#/markers/cat/22');
    const st = search('creatine', input()).hits.filter((h) => h.group === 'st');
    expect(st.length).toBeGreaterThan(0);
    // the groups come in order
    const order = search('magnesium', input()).hits.map((h) => h.group);
    expect(order).toEqual([...order].sort((a, b) => ['me', 'map', 'lib', 'st'].indexOf(a) - ['me', 'map', 'lib', 'st'].indexOf(b)));
  });

  it('a study reads as its title and first author', () => {
    expect(studyParts({ ...pack.ledger[0]!, citation: 'Sharifian G, Aseminia P. Creatine and training in older adults: SR/MA. Eur Rev Aging Phys Act' })).toEqual({ title: 'Creatine and training in older adults: SR/MA', who: 'Sharifian et al.' });
    expect(studyParts({ ...pack.ledger[0]!, citation: 'Davies TW, Watson N, ... Puthucheary Z. Creatine for physical function: SR/MA. JPEN 48(4):389-405' })).toEqual({ title: 'Creatine for physical function: SR/MA', who: 'Davies et al.' });
    expect(studyParts({ ...pack.ledger[0]!, citation: 'ESC/EAS 2025 focused update on dyslipidaemias' })).toEqual({ title: 'ESC/EAS 2025 focused update on dyslipidaemias', who: '' });
  });
});
