import { describe, expect, it } from 'vitest';
import { phenoAge, phenoAgeFromLabs, type LabValue, type PhenoAgeInputs } from '../../src/engine/phenoage';

// The old dashboard's function, copied as it was, to document what changed.
function oldDashboardPhenoAge(age: number, albuminGdl: number, creatUmol: number, glucMmol: number, crpMgL: number, lymphAbs: number, wbc: number, mcv: number, rdw: number, alp: number) {
  const creatMgdl = creatUmol / 88.4;
  const glucMgdl = glucMmol * 18.0182;
  const crpMgdl = crpMgL / 10;
  const lymphPct = wbc > 0 ? (lymphAbs / wbc) * 100 : 26;
  const xb = -19.9067 - 0.0336 * albuminGdl + 0.0095 * creatMgdl + 0.1953 * Math.log(glucMgdl) + 0.0954 * Math.log(Math.max(crpMgdl, 0.001)) - 0.012 * lymphPct + 0.0268 * mcv + 0.3306 * rdw + 0.00188 * alp + 0.0554 * wbc + 0.0804 * age;
  const g = 0.0076927;
  const m = 1 - Math.exp((-Math.exp(xb) * (Math.exp(120 * g) - 1)) / g);
  return Math.round((141.50225 + Math.log(-0.00553 * Math.log(Math.max(1e-12, 1 - m))) / 0.090165) * 10) / 10;
}

// Values the old dashboard used (age 65; albumin, CRP, MCV, RDW and ALP were defaults, not lab results).
const OLD = { age: 65, albuminGdl: 4.5, creatUmol: 104, glucMmol: 5.3, crpMgL: 0.8, lymphAbs: 1.2, wbc: 4.6, mcv: 88.5, rdw: 12.8, alp: 60 };
const SAME_IN_SI: PhenoAgeInputs = {
  age: 65, albuminGL: 45, creatinineUmolL: 104, glucoseMmolL: 5.3, crpMgL: 0.8,
  lymphocytePct: (1.2 / 4.6) * 100, mcvFL: 88.5, rdwPct: 12.8, alpUL: 60, wbc10e9L: 4.6
};

describe('PhenoAge (Levine 2018)', () => {
  it('reproduces the old dashboard result with its unit handling', () => {
    expect(oldDashboardPhenoAge(OLD.age, OLD.albuminGdl, OLD.creatUmol, OLD.glucMmol, OLD.crpMgL, OLD.lymphAbs, OLD.wbc, OLD.mcv, OLD.rdw, OLD.alp)).toBe(59.1);
  });

  it('uses the paper units: the same inputs give about 56.5, 2.6 years younger than the old 59.1', () => {
    // Hand-calculated from Table 1 weights: xb ≈ -7.752, mortality score ≈ 0.081, PhenoAge ≈ 56.5.
    expect(phenoAge(SAME_IN_SI)).toBeCloseTo(56.5, 1);
  });

  it('moves the expected way with each marker', () => {
    const base = phenoAge(SAME_IN_SI);
    expect(phenoAge({ ...SAME_IN_SI, crpMgL: 3 })).toBeGreaterThan(base);
    expect(phenoAge({ ...SAME_IN_SI, albuminGL: 48 })).toBeLessThan(base);
    expect(phenoAge({ ...SAME_IN_SI, rdwPct: 14 })).toBeGreaterThan(base);
    expect(phenoAge({ ...SAME_IN_SI, lymphocytePct: 35 })).toBeLessThan(base);
    expect(phenoAge({ ...SAME_IN_SI, age: 66 })).toBeGreaterThan(base);
  });
});

describe('PhenoAge from lab logs', () => {
  const draw = (date: string, over: Partial<Record<string, number>> = {}, tier: LabValue['tier'] = 'R'): LabValue[] =>
    Object.entries({ albumin: 45, creatinine: 104, glucose: 5.3, crp: 0.8, lymphocytes_abs: 1.2, mcv: 88.5, rdw: 12.8, alp: 60, wbc: 4.6, ...over }).map(([metric, value]) => ({ metric, date, value: value as number, tier }));

  it('is measured when one draw has all nine markers (lymphocyte % derived from the count)', () => {
    const r = phenoAgeFromLabs(65, draw('2026-12-08'));
    expect(r.status).toBe('measured');
    if (r.status === 'measured') expect(r.age).toBeCloseTo(phenoAge(SAME_IN_SI), 6);
  });

  it('lists what is missing and does not mix draws', () => {
    const labs = [...draw('2026-03-11').filter((l) => !['albumin', 'alp', 'mcv', 'rdw', 'crp'].includes(l.metric)), ...draw('2026-12-08').filter((l) => ['albumin'].includes(l.metric))];
    const r = phenoAgeFromLabs(65, labs);
    expect(r.status).toBe('incomplete');
    if (r.status === 'incomplete') {
      expect(r.drawDate).toBe('2026-03-11');
      expect(r.missing.sort()).toEqual(['albumin', 'alp', 'crp', 'mcv', 'rdw']);
    }
  });

  it('never uses estimates or home-device values', () => {
    const labs = draw('2026-12-08').map((l) => (l.metric === 'crp' ? { ...l, estimate: true } : l));
    expect(phenoAgeFromLabs(65, labs).status).toBe('incomplete');
    expect(phenoAgeFromLabs(65, draw('2026-12-08', {}, 'F')).status).toBe('incomplete');
  });

  it('uses the most recent complete draw', () => {
    const r = phenoAgeFromLabs(65, [...draw('2025-06-01', { crp: 5 }), ...draw('2026-12-08')]);
    expect(r.status === 'measured' && r.drawDate).toBe('2026-12-08');
  });
});
