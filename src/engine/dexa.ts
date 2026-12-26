/**
 * DEXA musculoskeletal age: the old BioAge dashboard's 3-pillar model
 * (calculateDEXAAge in Personalized_BioAge_CellHomeostasis.html), ported unchanged so
 * the app gives the same number the dashboard did for the same scan.
 *
 * This is the dashboard's own heuristic. Its anchors (spine BMD 1.20 g/cm², ALMI
 * 8.50 kg/m², VAT 0.40 kg at age 30), yearly slopes, pillar weights (bone 35 %,
 * muscle 40 %, adipose 25 %) and the pull toward calendar age have no published
 * validation as a biological age. The thresholds it borrows are published: WHO
 * T-score categories, EWGSOP2 low ALMI (< 7.0 kg/m² in men), TBS bands.
 *
 * The dashboard's formula card shows simpler numbers (0.010 g/cm²/yr, 0.06 kg/m²/yr,
 * VAT 0.50 kg); the code below is what the dashboard actually computed.
 */

export interface DexaAgeInputs {
  /** Lumbar spine BMD, g/cm². */
  bmdSpine: number;
  /** Total hip BMD, g/cm². */
  bmdHip: number;
  /** Spine T-score, SD. */
  tScore: number;
  /** Trabecular bone score. */
  tbs: number;
  /** Appendicular lean mass index, kg/m² (ALM / height²). */
  almi: number;
  /** Lean mass symmetry, %. */
  leanSym: number;
  /** Visceral adipose tissue, kg. */
  vat: number;
  /** Android/gynoid fat ratio. */
  agRatio: number;
  /** Fat mass index, kg/m². */
  fmi: number;
}

export interface DexaAgeResult {
  age: number;
  boneAge: number;
  muscleAge: number;
  adiposeAge: number;
  /** Weighted pillar age before the pull toward calendar age. */
  rawAge: number;
  /** Share of calendar age mixed in, 0.15 to 0.35. */
  anchorWeight: number;
}

const r1 = (x: number) => Math.round(x * 10) / 10;
const clamp = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, x));

export function dexaAge(calendarAge: number, d: DexaAgeInputs): DexaAgeResult {
  // Pillar 1: bone (35 %). Peak spine BMD 1.20 g/cm² at 30, −0.008 g/cm² a year;
  // above the peak the gain is logarithmic.
  const bmdDelta = 1.2 - d.bmdSpine;
  let bone = bmdDelta <= 0 ? 30 - Math.log(1 + Math.abs(bmdDelta) / 0.008) * 3 : 30 + bmdDelta / 0.008;
  if (d.tScore >= 0) bone -= 1;
  else if (d.tScore < -1.0) bone += Math.abs(d.tScore + 1.0) * 4;
  // The dashboard also had "else if (T < −2.5) +10", which can never run because
  // T < −2.5 is caught by T < −1.0 first. Left out, so results match the dashboard.
  if (d.tbs >= 1.35) bone -= 1.5;
  else if (d.tbs < 1.2) bone += 5;
  else bone += (1.35 - d.tbs) * 15;
  if (d.bmdHip < 0.85) bone += (0.85 - d.bmdHip) * 25;
  else if (d.bmdHip >= 1.0) bone -= 1.5;
  bone = clamp(bone, 25, 90);

  // Pillar 2: muscle (40 %). Peak ALMI 8.50 kg/m² at 30, −0.05 a year; log above peak.
  const almiDelta = 8.5 - d.almi;
  let muscle = almiDelta <= 0 ? 30 - Math.log(1 + Math.abs(almiDelta) / 0.05) * 4 : 30 + almiDelta / 0.05;
  if (d.almi < 7.0) muscle += 8;
  if (d.leanSym < 90) muscle += 3;
  else if (d.leanSym < 95) muscle += 1;
  muscle = clamp(muscle, 25, 90);

  // Pillar 3: adipose distribution (25 %). VAT 0.40 kg at 30, +0.025 kg a year; log below.
  const vatDelta = d.vat - 0.4;
  let adipose = vatDelta <= 0 ? 30 - Math.log(1 + Math.abs(vatDelta) / 0.025) * 3 : 30 + vatDelta / 0.025;
  if (d.agRatio > 1.0) adipose += (d.agRatio - 1.0) * 10;
  else if (d.agRatio < 0.8) adipose -= 1.5;
  if (d.fmi > 6.0) adipose += (d.fmi - 6.0) * 2.5;
  else if (d.fmi < 4.0) adipose -= Math.min(3, (4.0 - d.fmi) * 1.5);
  adipose = clamp(adipose, 25, 90);

  const raw = bone * 0.35 + muscle * 0.4 + adipose * 0.25;
  // Pull toward calendar age: 15 % plus 0.4 % per year of difference, at most 35 %.
  const anchorWeight = Math.min(0.35, 0.15 + Math.abs(raw - calendarAge) * 0.004);
  const age = clamp(raw * (1 - anchorWeight) + calendarAge * anchorWeight, 20, 95);

  return { age: r1(age), boneAge: r1(bone), muscleAge: r1(muscle), adiposeAge: r1(adipose), rawAge: r1(raw), anchorWeight };
}
