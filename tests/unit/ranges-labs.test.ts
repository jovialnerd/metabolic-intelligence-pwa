import { describe, expect, it } from 'vitest';
import sciencePack from '../../src/content/science-v1.json';
import explain from '../../src/content/categories-v1.json';
import { rangeFor, rangePlace, refFor, valueAt, type Science } from '../../src/content/science';
import { MARKER_METRICS, slots } from '../../src/markers/categories';
import { fromCanonical, METRICS, toCanonical } from '../../src/metrics/registry';
import { pack } from './pack';

// 1.10.0-alpha.29: sourced healthy ranges where a guideline gives one value for all adults, the lab's printed range
// where ranges differ between adults or lab methods, TSH by age (Surks 2007), and the new lab tests.
const s = sciencePack as unknown as Science;
const SEX = /\b(men|women|man|woman|male|female|males|females|sex|sexes|gender|estrogen|oestrogen|estradiol|menopaus\w*|menstru\w*|prostate|PSA)\b/i;

describe('healthy ranges', () => {
  it('cover only recorded metrics, and every sourced one names its source', () => {
    for (const r of s.ranges!) {
      expect(METRICS[r.metric], r.metric).toBeDefined();
      if (!r.lab) {
        expect(r.source && s.sources[r.source], `${r.metric} source`).toBeTruthy();
        expect(r.low !== undefined || r.high !== undefined, r.metric).toBe(true);
      }
    }
    expect(new Set(s.ranges!.map((r) => r.metric)).size).toBe(s.ranges!.length);
  });

  it('uses one value for all adults where a guideline gives one: 25(OH)D 50–125, Omega-3 Index 8%, eGFR 60, hs-CRP under 1', () => {
    expect(rangeFor(s, 'vitamin_d_25oh')).toMatchObject({ low: 50, high: 125, source: 'ross2011' });
    expect(rangeFor(s, 'omega3_index')).toMatchObject({ low: 8, source: 'harris2004' });
    expect(rangeFor(s, 'egfr')).toMatchObject({ low: 60, source: 'kdigo2024' });
    expect(rangeFor(s, 'crp')).toMatchObject({ high: 1, source: 'pearson2003' });
    expect(rangePlace(rangeFor(s, 'vitamin_d_25oh')!, 78)).toBe('within');
    expect(rangePlace(rangeFor(s, 'vitamin_d_25oh')!, 40)).toBe('below');
    expect(rangePlace(rangeFor(s, 'vitamin_d_25oh')!, 140)).toBe('above');
    expect(rangePlace(rangeFor(s, 'crp')!, 0.6)).toBe('within');
    expect(rangePlace(rangeFor(s, 'crp')!, 2.4)).toBe('above');
  });

  it('uses the lab’s printed range where ranges differ between adults (ferritin, uric acid, creatinine, ALT) or methods (B12, folate)', () => {
    for (const m of ['ferritin', 'uric_acid', 'creatinine', 'alt', 'b12', 'folate']) expect(rangeFor(s, m)?.lab, m).toBe(true);
    const ferritin = rangeFor(s, 'ferritin')!;
    expect(rangePlace(ferritin, 96)).toBeNull(); // no printed range stored: no verdict
    expect(rangePlace(ferritin, 96, { refLow: 30, refHigh: 400 })).toBe('within');
    expect(rangePlace(ferritin, 20, { refLow: 30, refHigh: 400 })).toBe('below');
  });

  it('stays gender agnostic in its wording', () => {
    expect(JSON.stringify(s.ranges)).not.toMatch(SEX);
  });
});

describe('TSH by age (Surks 2007, Table 3B)', () => {
  it('reads the reference population’s median by decade, with the 97.5th centile beside it, and no verdict', () => {
    const r = refFor(s, 'tsh')!;
    expect(r.id).toBe('tsh');
    expect(r.better).toBeUndefined();
    expect(valueAt(r, 25)?.value).toBe(1.26);
    expect(valueAt(r, 56)?.value).toBe(1.5);
    expect(valueAt(r, 85)?.value).toBe(1.9);
    expect(r.upper).toEqual([3.56, 3.69, 3.82, 4.03, 4.33, 5.9, 7.49]);
  });
});

describe('new lab tests', () => {
  it('convert folate ng/mL ↔ nmol/L (folic acid 441.40 g/mol) both ways', () => {
    expect(toCanonical('folate', 10, 'ng/mL')).toBeCloseTo(22.655, 3);
    expect(fromCanonical('folate', 22.655, 'ng/mL')).toBeCloseTo(10, 3);
  });
  it('convert homocysteine mg/L ↔ µmol/L (135.18 g/mol) both ways', () => {
    expect(toCanonical('homocysteine', 1.5, 'mg/L')).toBeCloseTo(11.096, 3);
    expect(fromCanonical('homocysteine', 11.096, 'mg/L')).toBeCloseTo(1.5, 3);
  });
  it('convert zinc µg/dL ↔ µmol/L (65.38 g/mol) both ways', () => {
    expect(toCanonical('zinc_plasma', 85, 'µg/dL')).toBeCloseTo(13.001, 3);
    expect(fromCanonical('zinc_plasma', 13.001, 'µg/dL')).toBeCloseTo(85, 2);
  });
  it('convert IGF-1 ng/mL ↔ nmol/L (7,649 g/mol) both ways', () => {
    expect(toCanonical('igf1', 150, 'ng/mL')).toBeCloseTo(19.61, 2);
    expect(fromCanonical('igf1', 19.61, 'ng/mL')).toBeCloseTo(150, 1);
  });
  it('treat mEq/L as mmol/L for sodium and potassium', () => {
    expect(toCanonical('sodium', 140, 'mEq/L')).toBe(140);
    expect(fromCanonical('potassium', 4.2, 'mEq/L')).toBe(4.2);
  });
  it('sit under the markers the data pack lists', () => {
    const where = (m: string) => Object.entries(MARKER_METRICS).filter(([, v]) => v.flat().includes(m)).map(([k]) => Number(k)).sort((a, b) => a - b);
    expect(where('folate')).toEqual([12]);
    expect(where('homocysteine')).toEqual([7, 12]);
    expect(where('zinc_plasma')).toEqual([12]);
    expect(where('transferrin_sat')).toEqual([12]);
    expect(where('sodium')).toEqual([18]);
    expect(where('inr')).toEqual([16]);
    expect(where('igf1')).toEqual([2, 21]);
    expect(where('dunedinpace')).toEqual([19]);
    const c12 = pack.categories.find((c) => c.id === 12)!;
    expect(slots(c12).find((x) => x.metrics.includes('zinc_plasma'))?.name).toMatch(/plasma or serum zinc/i);
  });
});

describe('category explanations', () => {
  const E = (explain as { categories: Record<string, { simply: string; science: string }> }).categories;
  it('give Simply and Science for all 32 categories', () => {
    expect(Object.keys(E).map(Number).sort((a, b) => a - b)).toEqual(pack.categories.map((c) => c.id).sort((a, b) => a - b));
    for (const [id, e] of Object.entries(E)) {
      expect(e.simply.length, id).toBeGreaterThan(20);
      expect(e.science.length, id).toBeGreaterThan(e.simply.length * 0.8);
    }
  });
  it('are gender agnostic and promise no outcome', () => {
    const t = JSON.stringify(explain);
    expect(t).not.toMatch(SEX);
    expect(t).not.toMatch(/\b(will (lower|raise|improve|reduce)|guarantee|cure|prevents?)\b/i);
  });
});
