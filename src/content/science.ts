import { signal } from '@preact/signals';

/**
 * The science foundation built into the app (src/content/science-v1.json, 1.10.0-alpha.19): the
 * reference values by age, the 20 system pages, the power goal path and the cold-water rule, all
 * taken from the "Metabolic Intelligence: science foundation" doc. It loads only when a screen
 * that shows it opens, and is cached for offline use like the rest of the app.
 *
 * Rules the content follows (the doc's decisions, Dec 2026):
 * - Two references for every marker: about 25, and the user's own age band. No fixed older age.
 * - One value for all adults: where a source reports two groups, the pack holds their midpoint.
 * - Every claim under The science names its sources; grades A–D with who was studied.
 * - Nothing personal: the user's values stay in the personal database and are shown beside these.
 */

export type Grade = 'A' | 'B' | 'C' | 'D';
export type ReadDepth = 'full' | 'abstract' | 'summary';

export interface Source { cite: string; url: string; read: ReadDepth; note?: string }

export interface Claim {
  text: string;
  sources: string[];
  grade?: Grade;
  gradeNote?: string;
  studiedIn?: string;
  /** Youngest and oldest age the studies included, where stated: the app says so when you fall outside. */
  ages?: [number, number];
}

/** [first age, last age, value]: the band holds every whole age from first to last. */
export type BandRow = [number, number, number];

export interface ScienceRef {
  id: string;
  metrics: string[];
  /**
   * "almi": the stored DXA lean mass (kg) is divided by height² before it is compared.
   * "homa": the stored fasting insulin is turned into HOMA-IR with the glucose of the same draw (1.10.0-alpha.26).
   */
  derive?: 'almi' | 'homa';
  label: string;
  unit: string;
  bands?: BandRow[];
  /** Values at exact ages (grip, every 5 years): the nearest age is read. */
  points?: [number, number][];
  /** A second value for each band (HbA1c's 97.5th percentile). */
  upper?: number[];
  upperLabel?: string;
  source: string;
  population: string;
  note?: string;
  /** Came through an automated summary of the source; being checked against the original. */
  check?: boolean;
  /** Typical values of a population, not a healthy range. */
  typical?: boolean;
  /** No reference value at all: this sentence is shown instead. */
  none?: string;
  /**
   * Which way is better (1.10.0-alpha.28), for the Metabolism categories' count and "reads like" age.
   * Left out where no single direction is better (creatinine, urea, uric acid, albumin, haemoglobin, vitamin D, B12):
   * those show their values by age with no verdict.
   */
  better?: 'higher' | 'lower';
}

/**
 * A healthy range for one marker (1.10.0-alpha.29). Sourced where a guideline gives one value for all adults; `lab`
 * where the range differs between adults or between lab methods, so the range the lab printed with the reading is used.
 */
export interface ScienceRange {
  metric: string;
  low?: number;
  high?: number;
  text: string;
  source?: string;
  lab?: boolean;
}

export type RangePlace = 'below' | 'within' | 'above';

export function rangeFor(s: Science, metricId: string): ScienceRange | undefined {
  return s.ranges?.find((r) => r.metric === metricId);
}

/** Where a value sits against a range: the sourced limits, or the lab's printed ones for a lab range. */
export function rangePlace(r: ScienceRange, value: number, lab?: { refLow?: number; refHigh?: number }): RangePlace | null {
  const lo = r.lab ? lab?.refLow : r.low;
  const hi = r.lab ? lab?.refHigh : r.high;
  if (lo === undefined && hi === undefined) return null;
  if (lo !== undefined && value < lo) return 'below';
  if (hi !== undefined && value > hi) return 'above';
  return 'within';
}

export interface SystemPage {
  id: string;
  name: string;
  sourced: boolean;
  simply: string;
  forYou?: string;
  markers: string[];
  science?: Claim[];
  stackNote?: { ingredient: string; text: string };
}

export interface GoalPath {
  id: string;
  title: string;
  intro: string;
  why: { simply: string; science: Claim[] };
  drives: { system?: string; text: string }[];
  do: (Claim & { where: string; whereLabel: string })[];
  measure: { label: string; how: string; often: string; metric: string }[];
  unknown: string;
}

export interface Intervention { id: string; title: string; simply: string; science: Claim[]; caution: string; cautionSources: string[] }

export interface Science {
  version: number;
  date: string;
  grades: Record<Grade, string>;
  sources: Record<string, Source>;
  references: ScienceRef[];
  typicalNote: string;
  checkNote: string;
  systems: SystemPage[];
  goals: GoalPath[];
  interventions: Intervention[];
  ranges?: ScienceRange[];
}

let loading: Promise<Science> | null = null;

/** The science pack, once loaded: screens read it through useScience(). */
export const science = signal<Science | null>(null);

export function loadScience(): Promise<Science> {
  return (loading ??= import('./science-v1.json').then((m) => {
    const s = (m.default ?? m) as unknown as Science;
    science.value = s;
    return s;
  }));
}

/** The pack for a component: starts loading on first use and re-renders once it is in. */
export function useScience(): Science | null {
  if (!science.value) void loadScience();
  return science.value;
}

/** The reference that covers a metric, if any. */
export function refFor(s: Science, metricId: string): ScienceRef | undefined {
  return s.references.find((r) => r.metrics.includes(metricId));
}

export interface AgeValue {
  /** "25–34", "under 30", "70+", "at 55". */
  label: string;
  value: number;
  upper?: number;
  /** The age is outside the source's bands: this is the nearest one. */
  nearest: boolean;
}

const bandLabel = (lo: number, hi: number) => (lo === 0 ? `under ${hi + 1}` : hi >= 120 ? `${lo}+` : `${lo}–${hi}`);

/** The source's value for an age: the band that holds the whole age, else the nearest band, flagged. */
export function valueAt(ref: ScienceRef, age: number): AgeValue | null {
  const a = Math.floor(age);
  if (ref.points?.length) {
    const p = ref.points.reduce((best, x) => (Math.abs(x[0] - age) < Math.abs(best[0] - age) ? x : best));
    const first = ref.points[0]!;
    const last = ref.points[ref.points.length - 1]!;
    return { label: `at ${p[0]}`, value: p[1], nearest: age < first[0] - 2.5 || age >= last[0] + 2.5 };
  }
  const bands = ref.bands ?? [];
  if (!bands.length) return null;
  let i = bands.findIndex(([lo, hi]) => a >= lo && a <= hi);
  let nearest = false;
  if (i < 0) {
    nearest = true;
    i = a < bands[0]![0] ? 0 : bands.length - 1;
  }
  const [lo, hi, value] = bands[i]!;
  return { label: bandLabel(lo, hi), value, ...(ref.upper?.[i] !== undefined ? { upper: ref.upper[i] } : {}), nearest };
}

/** The young reference age every screen compares with. */
export const YOUNG_AGE = 25;

export interface AgeRefs {
  young: AgeValue;
  /** Null when the user's age is not known yet. */
  yours: AgeValue | null;
  /** The user's age falls in the same band as 25, so one value covers both. */
  same: boolean;
}

/** The two references for a metric: at 25, and at the user's own age. */
export function ageRefs(ref: ScienceRef, age: number | null): AgeRefs | null {
  const young = valueAt(ref, YOUNG_AGE);
  if (!young) return null;
  const yours = age === null ? null : valueAt(ref, age);
  return { young, yours, same: !!yours && yours.label === young.label };
}

/**
 * HOMA-IR from fasting insulin (stored in pmol/L) and fasting glucose (mmol/L), as Gayoso-Diz 2013
 * (doi:10.1186/1472-6823-13-47) computes it: insulin (µU/mL) × glucose (mmol/L) / 22.5, with 1 µU/mL = 6 pmol/L,
 * the factor the app's insulin unit uses (src/metrics/labs.ts).
 */
export function homaIr(insulinPmol: number, glucoseMmol: number): number {
  return ((insulinPmol / 6) * glucoseMmol) / 22.5;
}

/** Appendicular lean mass index (kg/m²) from DXA arm and leg lean mass (kg) and height (m). */
export function almi(almKg: number, heightM: number): number {
  return almKg / (heightM * heightM);
}

/**
 * Relative 30-second sit-to-stand power (W/kg), Alcazar 2021 (doi:10.1002/jcsm.12737):
 * power = body mass · 0.9 · g · (height · 0.5 − chair height) / ((30 s / rises) · 0.5), with g = 9.81 m/s²,
 * then divided by body mass, so the mass cancels. Heights in metres.
 */
export function stsPowerRel(rises: number, heightM: number, chairM: number): number | null {
  const lift = heightM * 0.5 - chairM;
  if (!(rises > 0) || !(lift > 0)) return null;
  return (0.9 * 9.81 * lift) / ((30 / rises) * 0.5);
}

/** The user's age lies outside the ages a claim's studies included. */
export function outsideStudied(c: Pick<Claim, 'ages'>, age: number | null): boolean {
  return !!c.ages && age !== null && (age < c.ages[0] || age > c.ages[1] + 1);
}

/** A strength session, whatever logged it: the recovery log's "Strength", or a workout named for weights. */
export function isStrength(kind: string): boolean {
  return kind === 'strength' || /strength|weight|resistance|gym|lifting/i.test(kind.replace(/^(polar|hc):/, ''));
}

export const isCold = (kind: string) => kind === 'cold' || kind === 'contrast';

/** Days on which a cold-water session and a strength session were both logged, newest first. */
export function coldOnStrengthDays(sessions: { start: string; kind: string }[]): string[] {
  const day = (s: { start: string }) => s.start.slice(0, 10);
  const strength = new Set(sessions.filter((s) => isStrength(s.kind)).map(day));
  return [...new Set(sessions.filter((s) => isCold(s.kind) && strength.has(day(s))).map(day))].sort().reverse();
}
