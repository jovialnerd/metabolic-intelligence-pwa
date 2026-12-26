/**
 * Input adapter: the app's own data → the workbook's profile inputs, in its standard units.
 *
 * Pure: it takes rows already read (see read.ts) and today's date, so tests can feed it fixed data. Each value
 * comes from a window that fits it (weeks of data, not one day) and carries where it came from, so a screen can
 * say "from Polar, last 14 nights". A value with no data stays missing; the engine counts it as the workbook does.
 *
 * Phase 1 (lifestyle strategy, 23 December 2026). Inputs with no rule here are listed in NOT_MAPPED, with the
 * reason, and appear in every release report until a later phase maps them.
 *
 * Health flags and questionnaire answers stay on the phone, in the lifestyleAnswers table.
 */
import { POLAR } from '../setup/polar';
import { ratingOf } from '../train/effort';
import type { LifestyleAnswer, LifestylePack, ProfileInputs, YesNo } from './types';

export type { LifestyleAnswer } from './types';


export interface AdapterLog {
  id?: number;
  metric: string;
  date: string;
  value: number;
  source?: string;
  removed?: boolean;
}

export interface AdapterSession {
  start: string;
  end?: string;
  kind: string;
  durationMin?: number;
  /** Polar's perceived load (rating × minutes), read back into a rating by train/effort.ts. */
  perceivedLoad?: number;
  removed?: boolean;
}

export interface AdapterData {
  /** Today, YYYY-MM-DD, local. */
  today: string;
  birthDate: string | null;
  /** The old dashboard's age and the day it was imported, used when no birth date is entered (as markers/profile.ts). */
  ageAt?: { age: number; on: string } | null;
  goals: [string, string];
  logs: AdapterLog[];
  sessions: AdapterSession[];
  answers: LifestyleAnswer[];
}

export interface Provenance {
  /** Where it came from, in plain words: "Labs", "Withings", "Polar sessions", "Your answer"… */
  from: string;
  /** The window or rule, e.g. "last 14 nights", "latest within 12 months". */
  window: string;
  /** Days, nights or results it rests on. */
  n?: number;
  /** The newest date it uses. */
  date?: string;
}

export interface AdapterResult {
  inputs: ProfileInputs;
  provenance: Record<string, Provenance>;
  /** Values found but not used, with why (out of the workbook's plausible range). */
  dropped: Record<string, string>;
}

// ---------- Windows ----------
export const WINDOW = {
  labDays: 365,
  dexaDays: 730,
  fitnessDays: 180,
  bodyDays: 28,
  bpDays: 28,
  activityDays: 28,
  sleepNights: 14,
  sleepMin: 5,
  spreadMin: 7,
  hrvNow: 7,
  hrvBase: 60,
  hrvBaseMin: 30,
  dietDays: 14,
  dietMin: 7,
  answerDays: 45
} as const;

/**
 * The habits check (7 questions, Nova 23 December): answer key → workbook input. The workbook's alcohol input is
 * left out: the app never asks about it or mentions it (Nova, 23 December; see view.ts).
 */
export const HABIT_KEYS: Record<string, string> = {
  smoke: 'smoke',
  vape: 'vape',
  daylight: 'daylight',
  screens: 'screens',
  upf: 'upf',
  veg: 'veg',
  waist: 'whtr' // centimetres; divided by height
};

/** The safety check (6 flags, Nova 23 December): answer key → workbook health flag. */
export const SAFETY_KEYS: Record<string, string> = {
  pregnant: 'Pregnant or breastfeeding',
  eatingDisorder: 'Eating disorder now or in the past',
  heart: 'Known heart disease, chest pain, fainting or new breathlessness',
  kidney: 'Kidney disease (known)',
  anticoagulant: 'Anticoagulant medicine',
  insulin: 'Diabetes treated with insulin or a sulfonylurea'
};

/**
 * Check-in set C (5 questions a month, Nova 22 December). Workbook v04 added inputs for these short forms (Profile
 * Input rows 121–123), so a v05 pack maps them; a v03 pack has no such inputs and they stay unused.
 */
export const CHECKIN_KEYS = ['phq2', 'gad2', 'lonely'] as const;

/**
 * Check-in answer → workbook input. Loneliness is stored 0 (never) to 4 (often or always); the workbook's ONS
 * question (lone1) is answered 1 (often or always) to 5 (never), so lone1 = 5 − answer.
 */
export const CHECKIN_INPUTS: Record<(typeof CHECKIN_KEYS)[number], { id: string; value: (a: number) => number }> = {
  phq2: { id: 'phq2', value: (a) => a },
  gad2: { id: 'gad2', value: (a) => a },
  lonely: { id: 'lone1', value: (a) => 5 - a }
};

/**
 * Inputs with no rule in phase 1, and why. Missing inputs count as "No data", as in the workbook.
 * Every release report lists these until they are mapped.
 */
export const NOT_MAPPED: Record<string, string> = {
  uacr: 'no urine albumin result in the app yet',
  sbp: 'clinic blood pressure is not kept apart from home readings',
  dbp: 'clinic blood pressure is not kept apart from home readings',
  orth: 'no standing blood-pressure test yet',
  bmip: 'under 18 only; the app is for adults over 20',
  bfp: 'needs a sourced body-fat reference by age and sex',
  almi: 'needs a sourced lean-mass reference by age and sex',
  vo2: 'needs a sourced VO₂max reference by age and sex',
  grip: 'needs a sourced grip-strength reference by age and sex',
  sts: 'the app has the 30-second sit-to-stand, not five sit-to-stands',
  gait: 'the app has maximum walking speed, not usual walking speed',
  pain: 'no 0–10 pain question yet',
  sit: 'no sitting-time data',
  falls: 'no falls question yet',
  isi: 'not asked (check-in set C)',
  stop: 'not asked (check-in set C)',
  pss: 'not asked (check-in set C)',
  phq: 'not asked: check-in set C asks the short form, PHQ-2 (phq2)',
  phq9: 'not asked (check-in set C)',
  gad: 'not asked: check-in set C asks the short form, GAD-2 (gad2)',
  ucla: 'not asked: check-in set C asks the one ONS question (lone1)',
  saf: 'the skin AGE reading is entered under Add and read by Home › Body and the Glycation Map (1.10.0-alpha.75); the workbook tracks it only, and it never changes the ranking',
  salt: 'the nutrition import has no sodium',
  ea: 'not worked out: food logs often miss intake, and a low value would trigger harm-first weighting',
  urine: 'no urine colour question',
  lastmeal: 'no meal log with times: Plan’s meal times are settings, not what was eaten (left out of phase 4)',
  alcohol: 'left out of the app (Nova, 23 December)',
  caf: 'no caffeine intake log: your stack covers supplements only, not coffee or tea (left out of phase 4)',
  cafgap: 'no caffeine intake log: your stack covers supplements only, not coffee or tea (left out of phase 4)',
  pm25: 'no air-quality data',
  burn: 'not in the short habits check',
  dental: 'oral and microbiome care is left out (Nova, 23 December)',
  gums: 'oral and microbiome care is left out (Nova, 23 December)',
  mouthw: 'oral and microbiome care is left out (Nova, 23 December)',
  abx: 'oral and microbiome care is left out (Nova, 23 December)'
};

// Lab and device metrics read as "the latest in a window".
const LATEST: Record<string, { metric: string; days: number; from: string }> = {
  a1c: { metric: 'hba1c', days: WINDOW.labDays, from: 'Labs' },
  fpg: { metric: 'glucose', days: WINDOW.labDays, from: 'Labs' },
  ldl: { metric: 'ldl', days: WINDOW.labDays, from: 'Labs' },
  apob: { metric: 'apob', days: WINDOW.labDays, from: 'Labs' },
  tg: { metric: 'triglycerides', days: WINDOW.labDays, from: 'Labs' },
  hdl: { metric: 'hdl', days: WINDOW.labDays, from: 'Labs' },
  crp: { metric: 'crp', days: WINDOW.labDays, from: 'Labs' },
  alt: { metric: 'alt', days: WINDOW.labDays, from: 'Labs' },
  egfr: { metric: 'egfr', days: WINDOW.labDays, from: 'Labs' },
  ferr: { metric: 'ferritin', days: WINDOW.labDays, from: 'Labs' },
  vitd: { metric: 'vitamin_d_25oh', days: WINDOW.labDays, from: 'Labs' },
  b12: { metric: 'b12', days: WINDOW.labDays, from: 'Labs' },
  hb: { metric: 'hemoglobin', days: WINDOW.labDays, from: 'Labs' },
  bmdt: { metric: 'dexa_t_score', days: WINDOW.dexaDays, from: 'DEXA' },
  bmdz: { metric: 'dexa_z_score', days: WINDOW.dexaDays, from: 'DEXA' },
  hrr: { metric: 'hrr_1min', days: WINDOW.fitnessDays, from: 'Field test' }
};

/**
 * Balance training (workbook input "bal"): only sports that train balance on purpose. Polar's own "balance" kind
 * also holds golf, sailing or esports, so it is not used here.
 */
export const BALANCE_SPORTS = ['yoga', 'les-mills-bodybalance', 'les-mills-barre'];

const POLAR_BY = new Map<string, { id: string; kind: string }>();
for (const x of POLAR) {
  POLAR_BY.set(x.id, x);
  POLAR_BY.set(x.label.toLowerCase(), x);
}
/** A stored session's sport ("polar:Strength training", "hc:Yoga") in Polar's list, if it is there. */
export function sportOf(kind: string): { id: string; kind: string } | undefined {
  return POLAR_BY.get(kind.replace(/^(polar|hc):/, '').trim().toLowerCase());
}

// ---------- Small helpers ----------
const DAY = 86_400_000;
const dayOf = (iso: string) => iso.slice(0, 10);
const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / DAY);
const mean = (xs: number[]) => xs.reduce((s, x) => s + x, 0) / xs.length;
const sd = (xs: number[]) => {
  const m = mean(xs);
  return Math.sqrt(xs.reduce((s, x) => s + (x - m) ** 2, 0) / (xs.length - 1));
};

/** Whole years from a birth date to a day (both YYYY-MM-DD). */
export function ageOn(birthDate: string, day: string): number {
  const [by = 0, bm = 0, bd = 0] = birthDate.split('-').map(Number);
  const [y = 0, m = 0, d = 0] = day.split('-').map(Number);
  return y - by - (m < bm || (m === bm && d < bd) ? 1 : 0);
}

export function buildProfileInputs(pack: LifestylePack, data: AdapterData): AdapterResult {
  const { today } = data;
  const values: Record<string, number> = {};
  const provenance: Record<string, Provenance> = {};
  const dropped: Record<string, string> = {};
  const ageAtDay = (d: string): number | null =>
    data.birthDate ? ageOn(data.birthDate, d) : data.ageAt ? Math.floor(data.ageAt.age + daysBetween(data.ageAt.on, d) / 365.25) : null;
  const age = ageAtDay(today);

  const live = data.logs.filter((l) => !l.removed && dayOf(l.date) <= today);
  const byMetric = new Map<string, AdapterLog[]>();
  for (const l of live) {
    const arr = byMetric.get(l.metric) ?? [];
    arr.push(l);
    byMetric.set(l.metric, arr);
  }
  const within = (metric: string, days: number) => (byMetric.get(metric) ?? []).filter((l) => daysBetween(dayOf(l.date), today) < days);
  const latestOf = (metric: string, days: number) => within(metric, days).sort((a, b) => b.date.localeCompare(a.date))[0];
  /** One value per day (the day's mean), newest first. */
  const perDay = (metric: string, days: number) => {
    const m = new Map<string, number[]>();
    for (const l of within(metric, days)) m.set(dayOf(l.date), [...(m.get(dayOf(l.date)) ?? []), l.value]);
    return [...m.entries()].map(([d, xs]) => ({ day: d, value: mean(xs) })).sort((a, b) => b.day.localeCompare(a.day));
  };
  const put = (id: string, v: number, p: Provenance) => {
    // Not rounded: the engine compares it with the workbook's cut-offs as Excel would.
    values[id] = v;
    provenance[id] = p;
  };

  // Labs, DEXA and field tests: the latest within their window.
  for (const [id, r] of Object.entries(LATEST)) {
    const l = latestOf(r.metric, r.days);
    if (l) put(id, l.value, { from: r.from, window: `latest within ${Math.round(r.days / 30.4)} months`, date: dayOf(l.date) });
  }

  // HOMA-IR (Matthews 1985, doi:10.1007/BF00280883): glucose (mmol/L) × insulin (µU/mL) / 22.5, same draw.
  // Insulin is stored in pmol/L; 6 pmol/L = 1 µU/mL is the metric registry's conversion.
  {
    const ins = within('insulin', WINDOW.labDays);
    const glu = within('glucose', WINDOW.labDays);
    const day = ins.map((l) => dayOf(l.date)).filter((d) => glu.some((g) => dayOf(g.date) === d)).sort().reverse()[0];
    if (day) {
      const i = mean(ins.filter((l) => dayOf(l.date) === day).map((l) => l.value)) / 6;
      const g = mean(glu.filter((l) => dayOf(l.date) === day).map((l) => l.value));
      put('homa', (g * i) / 22.5, { from: 'Labs', window: 'glucose and insulin from the same draw', date: day });
    }
  }

  // FIB-4 (Sterling 2006, doi:10.1002/hep.21178): age × AST / (platelets × √ALT), same draw, age at the draw.
  {
    const ast = within('ast', WINDOW.labDays);
    const alt = within('alt', WINDOW.labDays);
    const plt = within('platelets', WINDOW.labDays);
    const day = ast
      .map((l) => dayOf(l.date))
      .filter((d) => alt.some((x) => dayOf(x.date) === d) && plt.some((x) => dayOf(x.date) === d))
      .sort()
      .reverse()[0];
    const drawAge = day ? ageAtDay(day) : null;
    if (day && drawAge !== null) {
      const pick = (xs: AdapterLog[]) => mean(xs.filter((l) => dayOf(l.date) === day).map((l) => l.value));
      put('fib4', (drawAge * pick(ast)) / (pick(plt) * Math.sqrt(pick(alt))), { from: 'Labs', window: 'AST, ALT and platelets from the same draw', date: day });
    }
  }

  // Home systolic blood pressure: the mean of the last 28 days' readings.
  {
    const bp = within('bp_systolic', WINDOW.bpDays);
    if (bp.length) put('hbp', mean(bp.map((l) => l.value)), { from: 'Withings', window: 'mean of the last 28 days', n: bp.length, date: dayOf(bp.map((l) => l.date).sort().at(-1) as string) });
  }

  // Resting heart rate: the morning test (hr_supine), mean of the last 14 days.
  {
    const r = perDay('hr_supine', WINDOW.sleepNights);
    if (r.length) put('rhr', mean(r.map((x) => x.value)), { from: 'Morning check-in', window: 'mean of the last 14 days', n: r.length, date: r[0]?.day });
  }

  // Body: BMI from the latest weight (28 days) and height; waist-to-height from the habits answer.
  const height = latestOf('height', 100_000)?.value;
  const weightLog = latestOf('weight', WINDOW.bodyDays);
  if (weightLog && height) put('bmi', weightLog.value / height ** 2, { from: 'Withings', window: 'latest weight within 28 days, your height', date: dayOf(weightLog.date) });

  // Visceral fat: change between the two latest DEXA scans, in per cent.
  {
    const [last, before] = perDay('dexa_vat', 3 * 365);
    if (last && before && before.value > 0) put('vat', ((last.value - before.value) / before.value) * 100, { from: 'DEXA', window: 'the two latest scans', n: 2, date: last.day });
  }

  // Activity: sessions of the last 28 days, per week. Each session's minutes and 0–10 rating come from
  // train/effort.ts (your rating first, else Polar's). Vigorous = a rating of 7 or more: our rule, after the 2018
  // Physical Activity Guidelines for Americans, whose 0–10 effort scale puts vigorous at 7–8. Unrated sessions
  // count as moderate. The workbook's moderate-equivalent minutes count vigorous minutes twice.
  {
    const inWindow = (d: string) => daysBetween(dayOf(d), today) < WINDOW.activityDays && dayOf(d) <= today;
    const ss = data.sessions.filter((s) => !s.removed && inWindow(s.start));
    const stepsDays = perDay('steps', WINDOW.activityDays);
    if (ss.length) {
      let minutes = 0;
      let vigorous = 0;
      for (const s of ss) {
        const r = ratingOf(s, data.logs);
        const m = r?.minutes ?? s.durationMin ?? (s.end ? (Date.parse(s.end) - Date.parse(s.start)) / 60_000 : 0);
        minutes += m;
        if (r && r.rpe >= 7) vigorous += m;
      }
      const perWeek = (x: number) => (x * 7) / WINDOW.activityDays;
      const p = { from: 'Workouts', window: 'last 28 days, per week', n: ss.length };
      put('mvpa', perWeek(minutes + vigorous), p);
      put('vig', perWeek(vigorous), p);
      const days = (ok: (id: string, kind: string) => boolean) =>
        new Set(ss.filter((s) => { const x = sportOf(s.kind); return !!x && ok(x.id, x.kind); }).map((s) => dayOf(s.start))).size;
      put('str', perWeek(days((_, kind) => kind === 'strength')), p);
      put('bal', perWeek(days((id) => BALANCE_SPORTS.includes(id))), p);
    }
    if (stepsDays.length >= 7) put('steps', mean(stepsDays.map((x) => x.value)), { from: 'Steps', window: 'daily mean, last 28 days', n: stepsDays.length, date: stepsDays[0]?.day });
  }

  // Sleep: the last 14 nights.
  {
    const dur = perDay('sleep_duration', WINDOW.sleepNights);
    if (dur.length >= WINDOW.sleepMin) put('sleep', mean(dur.map((x) => x.value)) / 3600, { from: 'Sleep', window: 'mean of the last 14 nights', n: dur.length, date: dur[0]?.day });
    const eff = perDay('sleep_efficiency', WINDOW.sleepNights);
    if (eff.length >= WINDOW.sleepMin) put('sleff', mean(eff.map((x) => x.value)), { from: 'Sleep', window: 'mean of the last 14 nights', n: eff.length, date: eff[0]?.day });
    // Bedtime in minutes after midnight; a bedtime before noon counts as after midnight (+1,440), so 23:30 and 00:30 are an hour apart.
    const bed = perDay('sleep_start', WINDOW.sleepNights).map((x) => (x.value < 720 ? x.value + 1440 : x.value));
    if (bed.length >= WINDOW.spreadMin) put('sleepsd', sd(bed), { from: 'Sleep', window: 'spread of bedtime over the last 14 nights', n: bed.length });
  }

  // HRV: the last 7 nights' mean against your own 60 nights before them, in SDs.
  {
    const all = perDay('hrv_rmssd_night', WINDOW.hrvNow + WINDOW.hrvBase);
    const now = all.filter((x) => daysBetween(x.day, today) < WINDOW.hrvNow);
    const base = all.filter((x) => daysBetween(x.day, today) >= WINDOW.hrvNow);
    if (now.length >= 4 && base.length >= WINDOW.hrvBaseMin) {
      const s = sd(base.map((x) => x.value));
      if (s > 0) put('hrvsd', (mean(now.map((x) => x.value)) - mean(base.map((x) => x.value))) / s, { from: 'Night HRV', window: 'last 7 nights against your previous 60', n: now.length + base.length, date: now[0]?.day });
    }
  }

  // Nutrition: the nutrition import's daily totals, last 14 days.
  {
    const prot = perDay('diet_protein', WINDOW.dietDays);
    if (prot.length >= WINDOW.dietMin && weightLog) put('prot', mean(prot.map((x) => x.value)) / weightLog.value, { from: 'Nutrition', window: 'daily mean, last 14 days, per kg', n: prot.length, date: prot[0]?.day });
    const fib = perDay('diet_fibre', WINDOW.dietDays);
    if (fib.length >= WINDOW.dietMin) put('fibre', mean(fib.map((x) => x.value)), { from: 'Nutrition', window: 'daily mean, last 14 days', n: fib.length, date: fib[0]?.day });
  }

  // Answers: the latest of each key; habits within 45 days, safety flags whenever answered.
  const latestAnswer = (key: string, days: number | null) =>
    data.answers.filter((a) => a.key === key && a.date <= today && (days === null || daysBetween(a.date, today) < days)).sort((a, b) => b.date.localeCompare(a.date))[0];
  for (const [key, id] of Object.entries(HABIT_KEYS)) {
    const a = latestAnswer(key, WINDOW.answerDays);
    if (!a || typeof a.value !== 'number') continue;
    if (id === 'whtr') {
      if (height) put('whtr', a.value / (height * 100), { from: 'Your answer', window: 'waist (latest within 45 days) and your height', date: a.date });
    } else put(id, a.value, { from: 'Your answer', window: 'latest within 45 days', date: a.date });
  }
  // The monthly check-in (set C): the latest answer within the same window, where the pack has the inputs (v05 on).
  for (const [key, m] of Object.entries(CHECKIN_INPUTS)) {
    if (!pack.inputs.some((i) => i.id === m.id)) continue;
    const a = latestAnswer(key, WINDOW.answerDays);
    if (!a || typeof a.value !== 'number') continue;
    put(m.id, m.value(a.value), { from: 'Monthly check-in', window: 'latest within 45 days', date: a.date });
  }
  const flags: Record<string, YesNo> = {};
  for (const [key, label] of Object.entries(SAFETY_KEYS)) {
    const a = latestAnswer(key, null);
    if (a && (a.value === 'Yes' || a.value === 'No')) flags[label] = a.value;
  }

  // The workbook's plausible range: a value outside it is not used.
  for (const inp of pack.inputs) {
    const v = values[inp.id];
    if (v === undefined) continue;
    if ((inp.lo !== null && v < inp.lo) || (inp.hi !== null && v > inp.hi)) {
      dropped[inp.id] = `outside ${inp.lo}–${inp.hi} ${inp.unit}`;
      delete values[inp.id];
      delete provenance[inp.id];
    }
  }

  return { inputs: { age, goals: data.goals, flags, values }, provenance, dropped };
}

/**
 * The workbook's two goals from onboarding, until the goals step (phase 2) asks for them. Provisional:
 * athletes get their main sport kind's goal, everyone else "Healthy long life".
 */
export function defaultGoals(picks: readonly string[], kind: string | null): [string, string] {
  const byKind: Record<string, string> = { power: 'Speed, power and agility', strength: 'Muscle and strength', endurance: 'Endurance', balance: 'Bones and joints', everyday: 'Healthy long life' };
  const of = (pick: string | undefined, first: boolean) =>
    pick === 'athlete' ? (first && kind ? byKind[kind] ?? 'Healthy long life' : 'Muscle and strength') : pick === 'longevity' || pick === 'everyday' ? 'Healthy long life' : 'No goal set';
  const main = of(picks[0], true);
  const second = picks[1] ? of(picks[1], false) : 'No goal set';
  return [main, second === main ? 'No goal set' : second];
}

/** Workbook inputs the adapter can fill today (for reports and tests). */
export const MAPPED = (pack: LifestylePack) => pack.inputs.map((i) => i.id).filter((id) => !(id in NOT_MAPPED));
