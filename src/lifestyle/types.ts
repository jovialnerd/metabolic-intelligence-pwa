/**
 * Lifestyle pack: the v03 workbook's lifestyle layer, as the converter (tools/build-lifestyle.mjs) writes it.
 * Read-only reference data, versioned and immutable like the data pack. No personal values.
 *
 * Band: 1 = adults 18–64, 2 = under 18, 3 = 65 and over (the workbook's order).
 */
export type Band = 1 | 2 | 3;
export type YesNo = 'Yes' | 'No';
export type GateEffect = 'Block' | 'See clinician first' | 'Adapt';

export interface LifestyleCategory {
  id: number;
  name: string;
}

export interface LifestyleInput {
  /** Workbook id (Profile Cut-offs column A), e.g. "a1c", "sleep", "pss". */
  id: string;
  label: string;
  group: string;
  /** The standard unit every value is given in. */
  unit: string;
  /** Plausible range for a typed value; outside it the value is not used (the workbook's My profile rule). */
  lo: number | null;
  hi: number | null;
  /** The cut-offs apply from this age (blank before it). */
  fromAge: number | null;
  /** Order in the clinician-first list. */
  clinicianOrder: number | null;
  /** Thresholds per band: low 3, low 2, low 1, high 1, high 2, high 3 (null = not used). */
  bands: [Array<number | null>, Array<number | null>, Array<number | null>];
  /** Marker categories this input informs. */
  informs: number[];
  read: string | null;
  source: string | null;
  link: string | null;
  /** Accepted units with their conversion to the standard unit: standard = value × factor + offset. */
  units: Array<{ unit: string; factor: number; offset: number }>;
}

export interface LifestyleFlag {
  label: string;
  /** true = worked out from age and measurements; false = answered by the person. */
  derived: boolean;
}

/** A switch the target text depends on (see the engine's SWITCHES). */
export type SwitchKey = 'pregnant' | 'kidney' | 'kidneyOld' | 'kidneyOrPotassium' | 'eatingDisorder' | 'alcohol35';

export interface LifestyleAction {
  id: string;
  name: string;
  domain: string;
  role: string;
  verdict: string | null;
  grade: string | null;
  /** Independent sources counted toward the 5 (Lifestyle Actions column G). */
  sources: number | null;
  /** Evidence letter per category, in categories order (e.g. "B+ M"), null = not graded. */
  grid: Array<string | null>;
  /** Points per category from the letter and the weights (checked against the workbook). */
  points: number[];
  /** Inputs whose score is the habit score (one or two), when they are plain references. */
  habit: string[];
  /** A habit rule the engine works out itself (N6 by age band, R5 the larger of two questionnaires). */
  habitRule: 'N6' | 'R5' | null;
  /** No habit input at all: the workbook shows "Your choice". */
  choice: boolean;
  /** Target per band, adults / under 18 / 65 and over. */
  targets: [string | null, string | null, string | null];
  /** Target overrides in order: the first switch that is on gives the text. */
  targetRules: Array<{ when: SwitchKey; text: string }>;
  benefits: string | null;
  mixed: string | null;
  safety: string | null;
  track: string | null;
  limits: string | null;
  targetSource: string | null;
  link: string | null;
}

export interface LifestyleGate {
  situation: string;
  action: string;
  effect: GateEffect;
  why: string;
  source: string | null;
  link: string | null;
}

export interface LifestyleWeights {
  grade: Record<string, number>;
  direction: Record<string, number>;
  size: Record<string, number>;
  downside: number;
  /** Need by worst marker score 0–3, then for no data, and the goal bonuses. */
  need: [number, number, number, number];
  needNoData: number;
  needMainGoal: number;
  needSecondGoal: number;
  /** Gap by habit score 0–3. */
  gap: [number, number, number, number];
  gapNoData: number;
  gapTargetedNone: number;
  gapTargetedWeak: number;
  gapChoice: number;
  gapTobacco: number;
  gapAlcohol: number;
  gapLowEnergy: number;
  role: Record<string, number>;
  gate: { block: number; clinician: number; adapt: number; none: number };
}

export interface LifestylePack {
  schema: 1;
  pack: string;
  source: { workbook: string; sha256: string };
  built: string;
  /** SHA-256 of the workbook's formulas, normalised; the engine states the one it was ported from. */
  fingerprint: Record<string, string>;
  counts: Record<string, number>;
  weights: LifestyleWeights;
  categories: LifestyleCategory[];
  goals: Array<{ name: string; weights: number[] }>;
  aims: Array<{ name: string; weights: number[] }>;
  inputs: LifestyleInput[];
  flags: LifestyleFlag[];
  actions: LifestyleAction[];
  gates: LifestyleGate[];
  domains: string[];
  /** "of up to N measurements" per band, as the workbook counts them. */
  maxMeasurements: [number, number, number];
  /** Blood sugar (28a) and AGE exposure (28b), from workbook v04 on (Lifestyle Priorities, section 7); absent in v03. */
  glycation?: GlycationLine[];
}

/** One line of the workbook's glycation section: the inputs whose worst score is its status, three steps, food. */
export interface GlycationLine {
  part: '28a' | '28b';
  name: string;
  inputs: string[];
  /** null: category 28's own in-category line, which the engine gives. */
  steps: Array<string | null>;
  /** `category`: the category's own food line; otherwise the text for an eating disorder, the base, and the kidney add-on. */
  food: { category: true } | { eatingDisorder: string; base: string; kidney: string } | null;
  note: string;
}

/** One person's inputs, in standard units. Missing values are left out. */
export interface ProfileInputs {
  age: number | null;
  goals: [string, string];
  /** Answered health flags, by label. Missing = "No". */
  flags: Record<string, YesNo>;
  values: Record<string, number>;
}

export interface ActionResult {
  id: string;
  name: string;
  role: number;
  worst: number | null;
  status: string;
  gap: number;
  blocks: number;
  clinician: number;
  adapt: number;
  gate: number;
  /** Sum of the six largest need × points values. */
  six: number;
  down: number;
  raw: number;
  /** raw − row/10⁷: the workbook's tie-break, used for every ordering. */
  q: number;
  rank: number | '—' | 'Not now';
  aims: number[];
  /** Need × points per category (with the workbook's column tie-break). */
  needPoints: number[];
  inCat: number[];
  care: string;
  helps: string;
  target: string;
}

export interface LifestyleResult {
  band: Band;
  ageValid: boolean;
  scores: Record<string, number | null>;
  derivedFlags: Record<string, YesNo>;
  categories: Array<{ id: number; worst: number | null; need: number }>;
  actions: ActionResult[];
  /** Up to 15 action ids, highest leverage first. */
  top: string[];
  /** Per aim, six lines as the workbook prints them ("—" when none). */
  aims: Record<string, string[]>;
  /** Per category id, the three in-category lines as the workbook prints them. */
  categoryTop: Record<string, [string, string, string]>;
  categoryStatus: Record<string, string>;
  clinician: string[];
  blocked: string[];
  dataCount: string;
  /** Glycation's two statuses (workbook v04 on); empty with a v03 pack. */
  glycation: Array<{ part: string; name: string; status: string; steps: string[]; food: string | null }>;
}

/** One answer from a check-in (set C), the habits check or the safety check. */
export interface LifestyleAnswer {
  id?: number;
  /** A key of HABIT_KEYS, SAFETY_KEYS or CHECKIN_KEYS (src/lifestyle/inputs.ts). */
  key: string;
  value: number | YesNo;
  /** YYYY-MM-DD, the day it was answered. */
  date: string;
}
