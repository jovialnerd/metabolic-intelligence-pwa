/**
 * Phenotypic Age (PhenoAge) from nine routine blood markers and age.
 *
 * Levine ME et al. An epigenetic biomarker of aging for lifespan and healthspan.
 * Aging (Albany NY) 2018;10(4):573-591. doi:10.18632/aging.101414
 * Weights and units: Table 1 of the paper. Albumin g/L, creatinine µmol/L,
 * glucose mmol/L (not logged), CRP mg/dL (natural log), lymphocytes %,
 * MCV fL, RDW %, ALP U/L, WBC 1000 cells/µL (= 10^9/L).
 * The intercept (-19.9067), the Gompertz gamma (0.0076927) and the conversion to
 * years (141.50225, 0.00553, 0.090165) come from the paper's Supplement 1. They
 * match common implementations but were not re-checked against the supplement here.
 *
 * The old dashboard applied these weights to albumin in g/dL, creatinine in mg/dL
 * and log glucose in mg/dL; see tests/unit/phenoage.test.ts for the effect.
 */

export interface PhenoAgeInputs {
  age: number;
  albuminGL: number;
  creatinineUmolL: number;
  glucoseMmolL: number;
  crpMgL: number;
  lymphocytePct: number;
  mcvFL: number;
  rdwPct: number;
  alpUL: number;
  wbc10e9L: number;
}

export const PHENOAGE = {
  intercept: -19.9067,
  albumin: -0.0336,
  creatinine: 0.0095,
  glucose: 0.1953,
  lnCrpMgDl: 0.0954,
  lymphocytePct: -0.012,
  mcv: 0.0268,
  rdw: 0.3306,
  alp: 0.00188,
  wbc: 0.0554,
  age: 0.0804,
  gamma: 0.0076927,
  months: 120
} as const;

/** Linear predictor of the Gompertz mortality model. */
export function phenoAgeXb(x: PhenoAgeInputs): number {
  const k = PHENOAGE;
  const crpMgDl = Math.max(x.crpMgL / 10, 0.001); // CRP below detection would make ln() undefined
  return (
    k.intercept +
    k.albumin * x.albuminGL +
    k.creatinine * x.creatinineUmolL +
    k.glucose * x.glucoseMmolL +
    k.lnCrpMgDl * Math.log(crpMgDl) +
    k.lymphocytePct * x.lymphocytePct +
    k.mcv * x.mcvFL +
    k.rdw * x.rdwPct +
    k.alp * x.alpUL +
    k.wbc * x.wbc10e9L +
    k.age * x.age
  );
}

/** 10-year mortality score from the linear predictor. */
export function mortalityScore(xb: number): number {
  const { gamma, months } = PHENOAGE;
  return 1 - Math.exp((-Math.exp(xb) * (Math.exp(months * gamma) - 1)) / gamma);
}

/** Phenotypic age in years (unrounded). */
export function phenoAge(x: PhenoAgeInputs): number {
  const m = mortalityScore(phenoAgeXb(x));
  return 141.50225 + Math.log(-0.00553 * Math.log(1 - m)) / 0.090165;
}

export const PHENOAGE_MARKERS = ['albumin', 'creatinine', 'glucose', 'crp', 'lymphocyte_pct', 'mcv', 'rdw', 'alp', 'wbc'] as const;
export type PhenoAgeMarker = (typeof PHENOAGE_MARKERS)[number];

export interface LabValue {
  metric: string;
  /** ISO date or date-time of the blood draw. */
  date: string;
  /** Value in the app's stored unit: albumin g/L, creatinine µmol/L, glucose mmol/L, CRP mg/L, %, fL, U/L, 10^9/L. */
  value: number;
  tier: 'R' | 'S' | 'F' | 'X';
  estimate?: boolean;
}

export type PhenoAgeResult =
  | { status: 'measured'; age: number; drawDate: string; inputs: PhenoAgeInputs }
  | { status: 'incomplete'; missing: PhenoAgeMarker[]; drawDate: string | null };

/**
 * PhenoAge counts as measured only when all nine markers are real lab values
 * (tier R, not estimates or old defaults) from the same blood draw. The most
 * recent complete draw wins. Lymphocyte % may be derived from an absolute
 * lymphocyte count and WBC of the same draw.
 */
export function phenoAgeFromLabs(ageYears: number, labs: LabValue[]): PhenoAgeResult {
  const real = labs.filter((l) => l.tier === 'R' && !l.estimate && Number.isFinite(l.value));
  const byDraw = new Map<string, Map<string, number>>();
  for (const l of real) {
    const day = l.date.slice(0, 10);
    if (!byDraw.has(day)) byDraw.set(day, new Map());
    byDraw.get(day)!.set(l.metric, l.value);
  }
  const days = [...byDraw.keys()].sort().reverse();
  let best: { day: string; missing: PhenoAgeMarker[] } | null = null;
  for (const day of days) {
    const v = byDraw.get(day)!;
    if (!v.has('lymphocyte_pct') && v.has('lymphocytes_abs') && (v.get('wbc') ?? 0) > 0) {
      v.set('lymphocyte_pct', ((v.get('lymphocytes_abs') as number) / (v.get('wbc') as number)) * 100);
    }
    const missing = PHENOAGE_MARKERS.filter((m) => !v.has(m));
    if (missing.length === 0) {
      const inputs: PhenoAgeInputs = {
        age: ageYears,
        albuminGL: v.get('albumin')!,
        creatinineUmolL: v.get('creatinine')!,
        glucoseMmolL: v.get('glucose')!,
        crpMgL: v.get('crp')!,
        lymphocytePct: v.get('lymphocyte_pct')!,
        mcvFL: v.get('mcv')!,
        rdwPct: v.get('rdw')!,
        alpUL: v.get('alp')!,
        wbc10e9L: v.get('wbc')!
      };
      return { status: 'measured', age: phenoAge(inputs), drawDate: day, inputs };
    }
    if (!best || missing.length < best.missing.length) best = { day, missing };
  }
  return { status: 'incomplete', missing: best?.missing ?? [...PHENOAGE_MARKERS], drawDate: best?.day ?? null };
}
