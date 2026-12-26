import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { bandOf, PORTED_FINGERPRINT, runEngine, scoreInput, xlText } from '../../src/lifestyle/engine';
import type { LifestylePack, ProfileInputs } from '../../src/lifestyle/types';

/**
 * Phase 1 gate (lifestyle strategy, Nova 23 December 2026): the TypeScript engine reproduces the workbook (v05 since
 * 1.10.0-alpha.72) for its five example people, and two of them with the short check-in answered (F, G), value by value. The fixtures come from LibreOffice's recalculation of the workbook with
 * each example selected (scripts/lifestyle-golden.py); LibreOffice matched Excel's saved results for example C on
 * all 53 actions.
 */
const pack = JSON.parse(readFileSync('staging-data/lifestyle-v05.json', 'utf8')) as LifestylePack;
const EXAMPLES = ['A', 'B', 'C', 'D', 'E'] as const;
/** C and B with PHQ-2, GAD-2 and the ONS loneliness question answered (scripts/lifestyle-golden.py, VARIANTS). */
const VARIANTS = ['F', 'G'] as const;

type Golden = {
  example: string;
  inputs: { age: number | null; goals: [string, string]; flags: Record<string, string>; values: Record<string, number> };
  expected: Record<string, any>;
};
const golden = (x: string) => JSON.parse(readFileSync(`tests/fixtures/lifestyle/golden-${x}.json`, 'utf8')) as Golden;

const near = (a: unknown, b: unknown) =>
  typeof a === 'number' && typeof b === 'number' ? Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(b)) : (a === '' ? null : a ?? null) === (b === '' ? null : b ?? null);

function compare(x: string) {
  const g = golden(x);
  const p: ProfileInputs = { age: g.inputs.age, goals: g.inputs.goals, flags: g.inputs.flags as ProfileInputs['flags'], values: g.inputs.values };
  const r = runEngine(pack, p);
  const e = g.expected;
  const diffs: string[] = [];
  const check = (what: string, got: unknown, want: unknown) => {
    if (!near(got, want)) diffs.push(`${what}: got ${JSON.stringify(got)}, workbook ${JSON.stringify(want)}`);
  };
  for (const [id, s] of Object.entries(e.scores)) check(`score ${id}`, r.scores[id], s);
  for (const [l, f] of Object.entries(e.derivedFlags)) check(`flag ${l}`, r.derivedFlags[l], f);
  for (const c of r.categories) {
    check(`category ${c.id} worst`, c.worst, e.categories[String(c.id)].worst);
    check(`category ${c.id} need`, c.need, e.categories[String(c.id)].need);
  }
  for (const a of r.actions) {
    const w = e.actions[a.id];
    for (const k of ['role', 'worst', 'status', 'gap', 'blocks', 'clinician', 'adapt', 'gate', 'six', 'down', 'raw', 'rank', 'care', 'helps', 'target'] as const)
      check(`${a.id} ${k}`, (a as any)[k], w[k]);
    a.aims.forEach((v, i) => check(`${a.id} aim ${i}`, v, w.aims[i]));
    pack.categories.forEach((c, i) => check(`${a.id} in-category ${c.id}`, a.inCat[i], w.inCat[String(c.id)]));
  }
  check('top', JSON.stringify(r.top), JSON.stringify(e.top));
  for (const [aim, lines] of Object.entries(e.aims)) check(`aim ${aim}`, JSON.stringify(r.aims[aim]), JSON.stringify(lines));
  for (const [c, lines] of Object.entries(e.categoryTop)) check(`category ${c} top`, JSON.stringify(r.categoryTop[c]), JSON.stringify(lines));
  for (const [c, s] of Object.entries(e.categoryStatus)) check(`category ${c} status`, r.categoryStatus[c], s);
  check('clinician', JSON.stringify(r.clinician), JSON.stringify(e.clinician));
  check('blocked', JSON.stringify(r.blocked), JSON.stringify(e.blocked));
  check('data count', r.dataCount, e.dataCount);
  // section 7 (workbook v04 on): the two glycation statuses, their steps and 28b's food line
  for (const g of e.glycation ?? []) {
    const got = r.glycation.find((x) => x.part === g.part);
    check(`glycation ${g.part} status`, got?.status, g.status);
    g.steps.forEach((s: string, k: number) => check(`glycation ${g.part} step ${k + 1}`, got?.steps[k], s));
    if (g.part === '28b') check('glycation 28b food', got?.food, g.food);
  }
  return diffs;
}

describe('lifestyle engine parity with the workbook (phase 1; v05 since 1.10.0-alpha.72)', () => {
  it('the pack carries the formula fingerprint the engine was ported from', () => {
    expect(pack.fingerprint).toEqual(PORTED_FINGERPRINT);
    expect(pack.pack).toBe('v05');
    expect(pack.counts).toMatchObject({ inputs: 78, actions: 53, categories: 33, gates: 207 });
  });

  for (const x of [...EXAMPLES, ...VARIANTS]) {
    it(`example ${x}: every score, gate, rank, aim, category order and glycation status matches the workbook`, () => {
      const diffs = compare(x);
      expect(diffs.slice(0, 25), `${diffs.length} differences`).toEqual([]);
    });
  }

  it('the five examples rank differently, and the 15-year-old gets no fasting or weight-loss plan', () => {
    const tops = EXAMPLES.map((x) => {
      const g = golden(x);
      return runEngine(pack, { age: g.inputs.age, goals: g.inputs.goals, flags: g.inputs.flags as ProfileInputs['flags'], values: g.inputs.values }).top.slice(0, 5).join(',');
    });
    expect(new Set(tops).size).toBe(5);
    const a = golden('A');
    const r = runEngine(pack, { age: a.inputs.age, goals: a.inputs.goals, flags: a.inputs.flags as ProfileInputs['flags'], values: a.inputs.values });
    const notNow = r.actions.filter((x) => x.rank === 'Not now').map((x) => x.id);
    expect(notNow).toEqual(expect.arrayContaining(['N6', 'M1', 'M2']));
    for (const id of notNow) expect(r.top).not.toContain(id);
  });
});

describe('lifestyle engine building blocks', () => {
  it('age bands follow the workbook: under 18, 18–64, 65 and over; no age counts as an adult', () => {
    expect([bandOf(17.9), bandOf(18), bandOf(64.9), bandOf(65), bandOf(null)]).toEqual([2, 1, 1, 3, 1]);
  });

  it('a score is the highest band the value reaches, low lines and high lines alike', () => {
    expect(scoreInput(pack, 'a1c', 5.6, 40)).toBe(0);
    expect(scoreInput(pack, 'a1c', 5.7, 40)).toBe(1);
    expect(scoreInput(pack, 'a1c', 6.5, 40)).toBe(3);
    expect(scoreInput(pack, 'veg', 450, 40)).toBe(0);
    expect(scoreInput(pack, 'veg', 220, 40)).toBe(1);
    expect(scoreInput(pack, 'veg', 150, 40)).toBe(2);
    expect(scoreInput(pack, 'a1c', undefined, 40)).toBeNull();
  });

  it('with no age the ranking is empty, as the workbook asks for an age first', () => {
    const g = golden('C');
    const r = runEngine(pack, { age: null, goals: g.inputs.goals, flags: {}, values: g.inputs.values });
    expect(r.ageValid).toBe(false);
    expect(r.top).toEqual([]);
    expect(r.actions.every((a) => a.rank === '—')).toBe(true);
  });

  it('numbers print as Excel prints them in text', () => {
    expect([xlText(6.1), xlText(220), xlText(0.1 + 0.2), xlText(-2.5)]).toEqual(['6.1', '220', '0.3', '-2.5']);
  });
});
