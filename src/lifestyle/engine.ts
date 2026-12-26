/**
 * Lifestyle engine: a port of the v03 workbook's Profile Cut-offs, Age & Safety Gates, Lifestyle Engine and
 * Lifestyle Priorities sheets. Pure functions, no state, no dates, no network.
 *
 * Parity: tests/unit/lifestyle-engine.test.ts runs it on the workbook's five example people and requires every
 * score, gate, rank, aim and per-category order to match LibreOffice's recalculation of the workbook
 * (tests/fixtures/lifestyle/golden-*.json, made by scripts/lifestyle-golden.py). The converter also runs it on
 * the example the workbook was saved with and compares Excel's own numbers.
 *
 * The workbook's tie-breaks are kept on purpose: −row/10⁷ on scores and +column/10⁹ on need × points, so
 * equal scores order exactly as in Excel.
 *
 * Wording is the workbook's. It is not shown to anyone in this build (phase 1, no screens).
 *
 * Type imports only: tools/build-lifestyle.mjs runs this file with Node's type stripping.
 */
import type { ActionResult, Band, LifestyleAction, LifestylePack, LifestyleResult, ProfileInputs, SwitchKey, YesNo } from './types';

/** arr[i], checked: the port reads only indexes that the workbook's own layout guarantees. */
function at<T>(arr: readonly T[], i: number): T {
  const x = arr[i];
  if (x === undefined) throw new Error(`Lifestyle engine: no item ${i} of ${arr.length}`);
  return x;
}

/** The workbook version this port was written from. */
export const PORTED_FROM = 'v05';

/**
 * The workbook's formula fingerprint this port follows, per block (tools/build-lifestyle.mjs works it out:
 * formulas in R1C1 form, text literals blanked). A different value means a formula changed: run
 * scripts/lifestyle-golden.py, check tests/unit/lifestyle-engine.test.ts, then update these.
 */
// Workbook v05 (1.10.0-alpha.72): engine, cut-offs, inputs and priorities changed in v04 (the short check-in, the skin
// reading, the glycation lines); ported and checked against LibreOffice's results for seven examples.
export const PORTED_FINGERPRINT: Record<string, string> = {
  engine: '055f17f833564456',
  cutoffs: '27ab03cf052b34ce',
  input: '1a50c806d99cd7a9',
  grid: '4ee82fc39c9cbd34',
  gates: '8a6c5da5a3d062c4',
  priorities: '22a2f48e15d31b87'
};

/** Engine row of the first action in the workbook (row 7): the tie-breaks use the sheet's row numbers. */
const FIRST_ROW = 7;
/** Column of the first need × points value (Y = 25). */
const FIRST_NEED_COL = 25;

// Health flags the engine reads, by the workbook's labels.
export const FLAG = {
  pregnant: 'Pregnant or breastfeeding',
  eatingDisorder: 'Eating disorder now or in the past',
  heart: 'Known heart disease, chest pain, fainting or new breathlessness',
  rhythm: 'Heart rhythm disorder or long QT syndrome',
  frailty: 'Frailty',
  kidneyKnown: 'Kidney disease (known)',
  potassium: 'Medicine that raises potassium (ACE inhibitor, ARB, potassium-sparing diuretic)',
  osteoporosis: 'Osteoporosis',
  osteoSpine: 'Osteoporosis with a spine or several low-trauma fractures',
  anticoagulant: 'Anticoagulant medicine',
  unstableHeart: 'Unstable heart failure, severe angina or recent heart attack or stroke'
} as const;

export const DERIVED = {
  under18: 'Age under 18',
  over65: 'Age 65 or over',
  frailFalls: 'Frailty or falls in the past year',
  twoFalls: 'Two or more falls, or walking speed 0.8 m/s or below',
  bp180: 'Systolic 180+ or diastolic 110+',
  bp160: 'Blood pressure 160+ or 100+ (140+ or 90+ under 18)',
  kidney: 'Kidney disease, eGFR under 60 or urine albumin 300+',
  kidney30: 'Kidney disease, eGFR under 30',
  lowEnergy: 'Low energy availability or low BMI for age',
  osteo: 'Osteoporosis (ticked, spine fracture, or T-score −2.5 or below)',
  alcohol35: 'Alcohol 35 or more drinks a week',
  phq9: 'PHQ-9 question 9 above 0',
  inactive: 'Inactive: under half of the weekly activity target'
} as const;

const STATUS_WORD = ['Good', 'Watch', 'Act', 'Clinician first'] as const;
const HABIT_WORD = ['On target', 'Below target', 'Far from target', 'Clinician first'] as const;

export const bandOf = (age: number | null): Band => (age === null ? 1 : age < 18 ? 2 : age >= 65 ? 3 : 1);

/** Excel's text form of a number in a concatenation (up to 15 significant digits, no trailing zeros). */
export function xlText(v: number): string {
  if (Number.isInteger(v)) return String(v);
  return String(Number(v.toPrecision(15)));
}

/** The workbook's 0–3 score of one input, or null (no value, no cut-off at this age, or not used yet). */
export function scoreInput(pack: LifestylePack, id: string, value: number | undefined, age: number | null): number | null {
  const inp = pack.inputs.find((i) => i.id === id);
  if (!inp || value === undefined) return null;
  const th = at(inp.bands, bandOf(age) - 1);
  const young = age !== null && inp.fromAge !== null && age < inp.fromAge;
  const t = th.map((x) => (young ? null : x));
  if (t.every((x) => x === null)) return null;
  const [l3 = null, l2 = null, l1 = null, h1 = null, h2 = null, h3 = null] = t;
  return Math.max(
    l3 === null ? 0 : value < l3 ? 3 : 0,
    l2 === null ? 0 : value < l2 ? 2 : 0,
    l1 === null ? 0 : value < l1 ? 1 : 0,
    h1 === null ? 0 : value >= h1 ? 1 : 0,
    h2 === null ? 0 : value >= h2 ? 2 : 0,
    h3 === null ? 0 : value >= h3 ? 3 : 0
  );
}

/** Sum of the k largest values (Excel's SUMPRODUCT(LARGE(range,{1..k}))). */
const sumLargest = (xs: number[], k: number) => [...xs].sort((a, b) => b - a).slice(0, k).reduce((s, x) => s + x, 0);
/** k-th largest (1-based), as LARGE. */
const large = (xs: number[], k: number) => [...xs].sort((a, b) => b - a)[k - 1] ?? Number.NEGATIVE_INFINITY;

export function runEngine(pack: LifestylePack, p: ProfileInputs): LifestyleResult {
  const age = p.age;
  const band = bandOf(age);
  const ageValid = age !== null && age >= 13 && age <= 110;
  const w = pack.weights;
  const cats = pack.categories;
  const value = (id: string): number | undefined => p.values[id];

  // ---------- Profile Cut-offs: a 0–3 score per input ----------
  const scores: Record<string, number | null> = {};
  for (const inp of pack.inputs) scores[inp.id] = scoreInput(pack, inp.id, value(inp.id), age);
  const has = (id: string) => value(id) !== undefined && scores[id] !== null;
  const v = (id: string) => value(id) as number;

  // ---------- Health flags: answered, then worked out ----------
  const answered = (label: string): boolean => p.flags[label] === 'Yes';
  const yn = (b: boolean): YesNo => (b ? 'Yes' : 'No');
  const derivedFlags: Record<string, YesNo> = {
    [DERIVED.under18]: yn(age !== null && age < 18),
    [DERIVED.over65]: yn(age !== null && age >= 65),
    [DERIVED.frailFalls]: yn(answered(FLAG.frailty) || (has('falls') && v('falls') >= 1)),
    [DERIVED.twoFalls]: yn((has('falls') && v('falls') >= 2) || (has('gait') && v('gait') <= 0.8)),
    [DERIVED.bp180]: yn((has('sbp') && v('sbp') >= 180) || (has('dbp') && v('dbp') >= 110) || (has('hbp') && v('hbp') >= 180)),
    [DERIVED.bp160]: yn(
      (has('sbp') && v('sbp') >= 160) ||
        (has('dbp') && v('dbp') >= 100) ||
        (has('hbp') && v('hbp') >= 160) ||
        (age !== null && age < 18 && ((has('sbp') && v('sbp') >= 140) || (has('dbp') && v('dbp') >= 90) || (has('hbp') && v('hbp') >= 140)))
    ),
    [DERIVED.kidney]: yn(answered(FLAG.kidneyKnown) || (has('egfr') && v('egfr') < 60) || (has('uacr') && v('uacr') >= 300)),
    [DERIVED.kidney30]: yn(has('egfr') && v('egfr') < 30),
    [DERIVED.lowEnergy]: yn((has('ea') && v('ea') <= 30) || (has('bmi') && v('bmi') < 18.5) || (has('bmip') && v('bmip') < 5)),
    [DERIVED.osteo]: yn(answered(FLAG.osteoporosis) || answered(FLAG.osteoSpine) || (has('bmdt') && v('bmdt') <= -2.5)),
    [DERIVED.alcohol35]: yn(has('alcohol') && v('alcohol') >= 35),
    [DERIVED.phq9]: yn(has('phq9') && v('phq9') > 0),
    [DERIVED.inactive]: yn(scores.mvpa === 2)
  };
  const flagOn = (label: string) => (label in derivedFlags ? derivedFlags[label] === 'Yes' : answered(label));

  // Switches the results read (Lifestyle Engine rows 64–75).
  const sw: Record<SwitchKey, boolean> = {
    pregnant: answered(FLAG.pregnant),
    kidney: derivedFlags[DERIVED.kidney] === 'Yes',
    kidneyOld: derivedFlags[DERIVED.kidney] === 'Yes' && band === 3,
    kidneyOrPotassium: derivedFlags[DERIVED.kidney] === 'Yes' || answered(FLAG.potassium),
    eatingDisorder: answered(FLAG.eatingDisorder),
    alcohol35: derivedFlags[DERIVED.alcohol35] === 'Yes'
  };
  const lowEnergy = derivedFlags[DERIVED.lowEnergy] === 'Yes';

  // ---------- Need per category ----------
  const goalW = (name: string, i: number) => {
    const g = pack.goals.find((x) => x.name === name);
    if (!g) throw new Error(`Unknown goal: ${name}`);
    return at(g.weights, i);
  };
  const categories = cats.map((c, i) => {
    let worst: number | null = null;
    for (const inp of pack.inputs) {
      const s = scores[inp.id] ?? null;
      if (s !== null && inp.informs.includes(c.id)) worst = worst === null ? s : Math.max(worst, s);
    }
    const base = worst === null ? w.needNoData : at(w.need, worst);
    return { id: c.id, worst, need: base + goalW(p.goals[0], i) * w.needMainGoal + goalW(p.goals[1], i) * w.needSecondGoal };
  });
  // A category no input informs says so; one whose inputs are all empty is "No data".
  const informed = cats.map((c) => pack.inputs.some((inp) => inp.informs.includes(c.id)));
  const catStatus = (i: number) => {
    const worst = at(categories, i).worst;
    return worst === null ? (at(informed, i) ? 'No data' : 'No input for this category') : at(STATUS_WORD, worst);
  };

  // ---------- Gates ----------
  const activeGates = pack.gates.filter((g) => flagOn(g.situation));
  const gateCount = (a: string, e: string) => activeGates.filter((g) => g.action === a && g.effect === e).length;
  const gateText = (a: string, e: string, n: number) => activeGates.filter((g) => g.action === a && g.effect === e)[n - 1]?.why ?? '';

  // ---------- Habit score ----------
  const habitScores = (a: LifestyleAction): Array<number | null> => {
    if (a.habitRule === 'N6') {
      const e = (band === 1 ? scores.whtr : band === 2 ? scores.bmip : null) ?? null;
      const f = band === 3 ? (value('bmi') !== undefined ? (v('bmi') >= 30 ? 2 : 0) : null) : band === 1 ? (scores.bmi ?? null) : null;
      return [e, f];
    }
    if (a.habitRule === 'R5') {
      // workbook v04: the worst of PHQ-9, GAD-7 and their short forms PHQ-2 and GAD-2 (inputs a v03 pack does not have)
      const qs = [scores.phq, scores.gad, scores.phq2, scores.gad2].filter((x): x is number => x !== null && x !== undefined);
      return [scores.pss ?? null, qs.length ? Math.max(...qs) : null];
    }
    return a.habit.map((id) => scores[id] ?? null);
  };

  // ---------- Each action ----------
  const results: ActionResult[] = pack.actions.map((a, idx) => {
    const row = FIRST_ROW + idx;
    const roleName = a.id === 'P8' && band === 3 ? 'Foundation' : a.role;
    const role = w.role[roleName];
    if (role === undefined) throw new Error(`Unknown role: ${roleName}`);
    const hs = habitScores(a).filter((x): x is number => x !== null);
    const worst = hs.length ? Math.max(...hs) : null;
    const status = worst === null ? (a.choice ? 'Your choice' : 'No data') : at(HABIT_WORD, worst);
    const n = worst ?? 0;
    const targeted = a.role.startsWith('Targeted');
    const blank = a.id === 'P8' ? (band === 3 ? w.gapNoData : w.gapChoice) : a.choice ? w.gapChoice : w.gapNoData;
    let gap = targeted && n < 2 ? (n === 0 ? w.gapTargetedNone : w.gapTargetedWeak) : worst === null ? blank : at(w.gap, worst);
    if (a.id === 'N7' && lowEnergy) gap = w.gapLowEnergy;
    if (a.id === 'A1' && n >= 2) gap = w.gapTobacco;
    if (a.id === 'A2' && n >= 3) gap = w.gapAlcohol;

    const blocks = gateCount(a.id, 'Block');
    const clinician = gateCount(a.id, 'See clinician first');
    const adapt = gateCount(a.id, 'Adapt');
    const gate = !ageValid ? 0 : blocks > 0 ? w.gate.block : clinician > 0 ? w.gate.clinician : adapt > 0 ? w.gate.adapt : w.gate.none;

    const needPoints = a.points.map((pt, i) => (pt === 0 ? 0 : at(categories, i).need * pt + (FIRST_NEED_COL + i) / 1e9));
    const six = sumLargest(needPoints, 6);
    const down = needPoints.filter((x) => x < 0).reduce((s, x) => s + x, 0);
    const raw = Math.max(0, (six + down) * gap * role * gate);
    const q = raw - row / 1e7;
    const aims = pack.aims.map((aim) => needPoints.reduce((s, x, i) => s + x * at(aim.weights, i), 0) * gap * role * gate - row / 1e7);
    const inCat = a.points.map((pt, i) => {
      const letter = a.grid[i];
      const dir = `${letter ?? ''}  `.charAt(1);
      if (gate === 0 || dir !== '+' || pt <= 0 || (targeted && n < 1)) return 0;
      return pt * gate * (0.4 + 0.6 * gap) * (a.role === 'Optional tool' ? 0.85 : 1) - row / 1e7;
    });

    let care: string;
    if (blocks > 0) care = 'Not now.' + (blocks >= 1 ? ` ${gateText(a.id, 'Block', 1)}` : '') + (blocks >= 2 ? ` ${gateText(a.id, 'Block', 2)}` : '');
    else if (clinician > 0)
      care =
        'Ask a clinician first.' +
        [1, 2, 3].filter((k) => clinician >= k).map((k) => ` ${gateText(a.id, 'See clinician first', k)}`).join('') +
        [1, 2].filter((k) => adapt >= k).map((k) => ` ${gateText(a.id, 'Adapt', k)}`).join('');
    else if (adapt > 0) care = 'Adapt.' + [1, 2, 3].filter((k) => adapt >= k).map((k) => ` ${gateText(a.id, 'Adapt', k)}`).join('');
    else care = 'No gate for your data. General safety: Lifestyle Actions, column Q';

    const rule = a.targetRules.find((r) => sw[r.when]);
    const target = rule ? rule.text : (a.targets[band - 1] ?? '');

    return { id: a.id, name: a.name, role, worst, status, gap, blocks, clinician, adapt, gate, six, down, raw, q, rank: '—', aims, needPoints, inCat, care, helps: '', target };
  });

  // Rank among all 53 (RANK counts every row's score, blocked ones included).
  const qs = results.map((r) => r.q);
  for (const r of results) {
    if (r.role === 0 || !ageValid) r.rank = '—';
    else if (r.blocks > 0) r.rank = 'Not now';
    else r.rank = 1 + qs.filter((x) => x > r.q).length;
  }

  // Where each action helps most: its three largest need × points, with that category's status.
  for (const r of results) {
    const lines: string[] = [];
    for (let k = 1; k <= 3; k++) {
      const x = large(r.needPoints, k);
      if (x <= 0) continue;
      const i = r.needPoints.indexOf(x);
      lines.push(`${at(cats, i).name}: ${catStatus(i)}`);
    }
    r.helps = lines.join('\n');
  }

  // ---------- Lifestyle Priorities ----------
  const raws = results.map((r) => r.raw);
  const byQ = [...results].sort((a, b) => b.q - a.q);
  const top: string[] = [];
  for (let k = 1; k <= 15; k++) if (ageValid && large(raws, k) > 0) top.push(at(byQ, k - 1).id);

  const suffix = (r: ActionResult) => (r.clinician > 0 ? ' (ask a clinician first)' : r.adapt > 0 ? ' (adapted)' : '');
  const aims: Record<string, string[]> = {};
  pack.aims.forEach((aim, ai) => {
    const sorted = [...results].sort((a, b) => at(b.aims, ai) - at(a.aims, ai));
    aims[aim.name] = [1, 2, 3, 4, 5, 6].map((k) => {
      const r = at(sorted, k - 1);
      return at(r.aims, ai) <= 0 ? '—' : r.name + suffix(r);
    });
  });

  const categoryTop: Record<string, [string, string, string]> = {};
  const categoryStatus: Record<string, string> = {};
  cats.forEach((c, i) => {
    categoryStatus[String(c.id)] = catStatus(i);
    const sorted = [...results].map((r, idx) => ({ r, idx })).sort((a, b) => at(b.r.inCat, i) - at(a.r.inCat, i));
    const line = (k: number) => {
      const { r, idx } = at(sorted, k - 1);
      if (at(r.inCat, i) <= 0) return k === 1 ? 'No tested lifestyle benefit' : '—';
      return `${r.name} [${at(pack.actions, idx).grid[i] ?? ''}]${suffix(r)}`;
    };
    categoryTop[String(c.id)] = [line(1), line(2), line(3)];
  });

  // Clinician first: inputs scored 3, in the workbook's list order.
  const red = pack.inputs.filter((inp) => scores[inp.id] === 3);
  const order = (inp: (typeof red)[number]) => red.filter((x) => (x.clinicianOrder ?? 0) <= (inp.clinicianOrder ?? 0)).length;
  const clinician: string[] = [];
  for (let k = 1; k <= 8; k++) {
    const inp = red.find((x) => order(x) === k);
    if (inp) clinician.push(`${inp.label}: ${xlText(v(inp.id))} ${inp.unit}`);
  }

  const blocked = results.filter((r) => r.blocks > 0).map((r) => r.name).slice(0, 20);
  // workbook v04 on: never more than the band's maximum (the short forms can stand beside the long ones)
  const used = Math.min(Object.values(scores).filter((s) => s !== null).length, at(pack.maxMeasurements, band - 1));
  const dataCount = `${used} of up to ${pack.maxMeasurements[band - 1]} measurements used at this age. Fewer data mean a less personal ranking.`;

  // Glycation (Lifestyle Priorities, section 7; workbook v04): blood sugar (28a) and AGE exposure (28b), each the worst
  // score of its inputs, as a status only: no score, and nothing here changes the ranking.
  const WORD = ['Good', 'Watch', 'Act', 'Clinician first'];
  const glycation = (pack.glycation ?? []).map((g) => {
    const ss = g.inputs.map((id) => scores[id]).filter((x): x is number => x !== null && x !== undefined);
    const steps = g.steps.map((s, k) => s ?? at(categoryTop['28'] ?? ['', '', ''], k));
    const food = !g.food || 'category' in g.food ? null : sw.eatingDisorder ? g.food.eatingDisorder : g.food.base + (sw.kidney ? g.food.kidney : '');
    return { part: g.part, name: g.name, status: ss.length ? at(WORD, Math.max(...ss)) : 'No data', steps, food };
  });

  return { band, ageValid, scores, derivedFlags, categories, actions: results, top, aims, categoryTop, categoryStatus, clinician, blocked, dataCount, glycation };
}
