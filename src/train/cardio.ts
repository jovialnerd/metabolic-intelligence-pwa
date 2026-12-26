import type { Session, WorkoutHrRow } from '../data/db';
import type { DayStatus } from '../today/status';

/**
 * Cardio Load, as Polar's Training Load Pro defines it (support page and white paper, read 2026-12-18):
 * Banister's training impulse (TRIMP), summed second by second over a workout from heart rate, resting
 * and maximum heart rate and one of two weighting curves; Strain, the daily average over 7 days; Tolerance,
 * the daily average over 28 days; their ratio with Polar's four words (the ratio method of Polar's watches);
 * and each session against the average session of the 90 days before it.
 *
 * Checked on the owner's own data (1.10.0-alpha.35): for 38 Polar sessions, this formula gave Polar's own
 * Cardio Load within 0.9% (median; 90% within 3.1%) from Polar's 1-second samples, and within 0.8% from the
 * 5-second curve this app stores from Health Connect.
 *
 * The weighting curves are Banister's (Morton, Fitz-Clarke & Banister 1990, doi:10.1152/jappl.1990.69.3.1171):
 * y = a·e^(b·x), x the share of heart-rate reserve. Curve A (0.64, 1.92) was fitted on men, curve B (0.86, 1.67)
 * on women; Polar picks one from the physical settings. Screens name them A and B.
 *
 * Polar's injury and illness alerts are left out on purpose: the acute:chronic ratio behind them predicts injury
 * close to chance (Impellizzeri 2021), so the words describe the load only.
 */

export type HrCurve = 'a' | 'b';
export const CURVES: Record<HrCurve, readonly [number, number]> = { a: [0.64, 1.92], b: [0.86, 1.67] };

/** Typed on Train › Workouts; when unset, Polar's physical settings from its export are used. */
export const HRMAX_KEY = 'train.hrMax';
export const HRREST_KEY = 'train.hrRest';
export const HRCURVE_KEY = 'train.hrCurve';

export interface HrSettings {
  max?: number;
  rest?: number;
  curve?: HrCurve;
  /** Where each came from: typed here, Polar's physical settings (with the session's day), or the highest on record. */
  from: { max?: 'typed' | 'polar' | 'highest'; rest?: 'typed' | 'polar'; curve?: 'typed' | 'polar' };
  /** The day of the Polar session whose physical settings were used. */
  polarDay?: string;
}

export const complete = (s: HrSettings): s is HrSettings & { max: number; rest: number; curve: HrCurve } =>
  s.max !== undefined && s.rest !== undefined && s.curve !== undefined && s.max > s.rest;

/**
 * Typed values first, then Polar's physical settings from the newest export session that carries them, then
 * (maximum only) the highest heart rate in the last 12 months of workouts.
 */
export function resolveHr(typed: { max: number | null; rest: number | null; curve: HrCurve | null }, sessions: Session[], today: string): HrSettings {
  const out: HrSettings = { from: {} };
  const polar = sessions.filter((s) => !s.removed && s.phys).sort((a, b) => Date.parse(b.start) - Date.parse(a.start))[0];
  if (typed.max) (out.max = typed.max), (out.from.max = 'typed');
  else if (polar?.phys?.max) (out.max = polar.phys.max), (out.from.max = 'polar');
  else {
    const from = Date.parse(`${today}T00:00:00Z`) - 365 * 86_400_000;
    const xs = sessions.filter((s) => !s.removed && Date.parse(s.start) >= from && (s.hrMax ?? 0) > 0).map((s) => s.hrMax!);
    if (xs.length) (out.max = Math.max(...xs)), (out.from.max = 'highest');
  }
  if (typed.rest) (out.rest = typed.rest), (out.from.rest = 'typed');
  else if (polar?.phys?.rest) (out.rest = polar.phys.rest), (out.from.rest = 'polar');
  if (typed.curve) (out.curve = typed.curve), (out.from.curve = 'typed');
  else if (polar?.phys?.curve) (out.curve = polar.phys.curve), (out.from.curve = 'polar');
  if (polar && (out.from.max === 'polar' || out.from.rest === 'polar' || out.from.curve === 'polar')) out.polarDay = polar.start.slice(0, 10);
  return out;
}

/** Banister TRIMP of one curve: each slot with a reading adds step/60 · x · a · e^(b·x), x clamped to 0–1. */
export function trimp(bpm: number[], step: number, s: { max: number; rest: number; curve: HrCurve }): number {
  const [a, b] = CURVES[s.curve];
  const span = s.max - s.rest;
  let t = 0;
  for (const v of bpm) {
    if (!(v > 0)) continue;
    const x = Math.min(1, Math.max(0, (v - s.rest) / span));
    t += (step / 60) * x * a * Math.exp(b * x);
  }
  return t;
}

const round1 = (x: number) => Math.round(x * 10) / 10;

/** The curve that belongs to a workout: by Health Connect id, else one starting within 2 minutes. */
export function curveFor(s: Session, byKey: Map<string, WorkoutHrRow>, byTime: { c: WorkoutHrRow; t: number }[]): WorkoutHrRow | undefined {
  if (s.externalId) {
    const c = byKey.get(s.externalId);
    if (c) return c;
  }
  const t = Date.parse(s.start);
  return byTime.find((x) => Math.abs(x.t - t) <= 120_000)?.c;
}

/**
 * Every session with its Cardio Load: Polar's own number when the export carried it, else the formula over its
 * stored heart-rate curve once the three settings are known. One function, so every screen shows the same number.
 */
export function withCardio(sessions: Session[], curves: WorkoutHrRow[], s: HrSettings): Session[] {
  const byKey = new Map(curves.map((c) => [c.key, c]));
  const byTime = curves.map((c) => ({ c, t: Date.parse(c.start) }));
  const ok = complete(s);
  return sessions.map((x) => {
    if (x.load !== undefined) return x.loadFrom ? x : { ...x, loadFrom: 'polar' as const };
    if (!ok || x.removed) return x;
    const c = curveFor(x, byKey, byTime);
    if (!c || !c.bpm.some((v) => v > 0)) return x;
    return { ...x, load: round1(trimp(c.bpm, c.step, s)), loadFrom: 'hr' as const };
  });
}

/**
 * Workouts that have a heart-rate curve but no Cardio Load because a setting is missing (1.10.0-alpha.41): every
 * screen that shows Strain, Tolerance or the status says so instead of counting them as zero.
 */
export function waitingForHr(sessions: Session[], curves: WorkoutHrRow[], s: HrSettings): Session[] {
  if (complete(s)) return [];
  const byKey = new Map(curves.map((c) => [c.key, c]));
  const byTime = curves.map((c) => ({ c, t: Date.parse(c.start) }));
  return sessions.filter((x) => !x.removed && x.load === undefined && !!curveFor(x, byKey, byTime)?.bpm.some((v) => v > 0));
}

/** Where the three settings are typed: the last card of Plan › Workouts. */
export const HR_SETTINGS_HREF = '#/train/workouts/settings';

/** YYYY-MM-DD, n days from a day. */
export function shiftDay(day: string, n: number): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
}

const dayOf = (s: Session) => s.start.slice(0, 10);

/** The waiting workouts in the 28 days up to a day (the window Tolerance reads). */
export const waiting28 = (waiting: readonly Session[], day: string): Session[] =>
  waiting.filter((s) => !s.removed && dayOf(s) >= shiftDay(day, -27) && dayOf(s) <= day);

/** Cardio Load by day from `from` to `to` (both included), zero on days without a session. */
export function dailyLoad(sessions: Session[], from: string, to: string): Map<string, number> {
  const out = new Map<string, number>();
  for (let d = from; d <= to; d = shiftDay(d, 1)) out.set(d, 0);
  for (const s of sessions) {
    if (s.removed || s.load === undefined) continue;
    const d = dayOf(s);
    if (out.has(d)) out.set(d, out.get(d)! + s.load);
  }
  return out;
}

export type LoadWord = 'Detraining' | 'Recovering' | 'Maintaining' | 'Productive' | 'Overreaching';

/** What each word means, in plain terms and without Polar's risk claims. */
export const WORD_MEANS: Record<LoadWord, string> = {
  Detraining: 'Your last 7 days are lighter than your last 28.',
  Recovering: 'Lighter than your last 28 days, after a stretch well above them.',
  Maintaining: 'Your last 7 days are close to your last 28.',
  Productive: 'Your last 7 days are somewhat above your last 28.',
  Overreaching: 'Your last 7 days are well above your last 28.'
};

export interface StrainTolerance {
  strain: number;
  tolerance: number;
  ratio: number;
  word: LoadWord;
  /** Sessions with a load in the 28 days; Polar needs 3 before a status. */
  sessions28: number;
}

function ratioOn(byDay: Map<string, number>, day: string): { strain: number; tolerance: number; ratio: number } {
  let s7 = 0, s28 = 0;
  for (let i = 0; i < 28; i++) {
    const v = byDay.get(shiftDay(day, -i)) ?? 0;
    s28 += v;
    if (i < 7) s7 += v;
  }
  const strain = s7 / 7, tolerance = s28 / 28;
  return { strain, tolerance, ratio: tolerance > 0 ? strain / tolerance : 0 };
}

const wordOf = (r: number): LoadWord => (r < 0.8 ? 'Detraining' : r < 1 ? 'Maintaining' : r <= 1.3 ? 'Productive' : 'Overreaching');

/**
 * Strain and Tolerance on a day, with Polar's word by the ratio method: under 0.8 Detraining (Recovering when any of
 * the 14 days before was over 1.3), 0.8 to 1.0 Maintaining, 1.0 to 1.3 Productive, over 1.3 Overreaching.
 * Null with fewer than 3 sessions in the 28 days.
 */
export function strainTolerance(sessions: Session[], day: string): StrainTolerance | null {
  const byDay = dailyLoad(sessions, shiftDay(day, -55), day);
  const from28 = shiftDay(day, -27);
  const sessions28 = sessions.filter((s) => !s.removed && s.load !== undefined && dayOf(s) >= from28 && dayOf(s) <= day).length;
  if (sessions28 < 3) return null;
  const now = ratioOn(byDay, day);
  if (now.tolerance <= 0) return null;
  let word = wordOf(now.ratio);
  if (word === 'Detraining') {
    for (let i = 1; i <= 14; i++) if (ratioOn(byDay, shiftDay(day, -i)).ratio > 1.3) { word = 'Recovering'; break; }
  }
  return { ...now, word, sessions28 };
}

/** One day of the Cardio Load Buildup chart (board 129): its load, Strain, Tolerance and Polar's word. */
export interface CardioDay {
  day: string;
  load: number;
  strain: number;
  tolerance: number;
  /** Null with fewer than 3 sessions in the 28 days, as strainTolerance gives null. */
  word: LoadWord | null;
  sessions28: number;
}

/**
 * Every day from `from` to `to` (both included), each worked out exactly as strainTolerance works out one day (the same
 * sums in the same order), so a day on the Buildup chart reads as My Focus, Week and Workouts read it (1.10.0-alpha.54).
 */
export function cardioDays(sessions: Session[], from: string, to: string): CardioDay[] {
  if (from > to) return [];
  const start = shiftDay(from, -55);
  const byDay = dailyLoad(sessions, start, to);
  const loads = [...byDay.values()];
  const counts = new Array<number>(loads.length).fill(0);
  const t0 = Date.parse(`${start}T00:00:00Z`);
  for (const s of sessions) {
    if (s.removed || s.load === undefined) continue;
    const i = Math.round((Date.parse(`${dayOf(s)}T00:00:00Z`) - t0) / 86_400_000);
    if (i >= 0 && i < counts.length) counts[i]! += 1;
  }
  // the same arithmetic as ratioOn: day i, then i-1, … i-27
  const ratio = (i: number) => {
    let s7 = 0, s28 = 0;
    for (let k = 0; k < 28; k++) {
      const v = loads[i - k] ?? 0;
      s28 += v;
      if (k < 7) s7 += v;
    }
    const strain = s7 / 7, tolerance = s28 / 28;
    return { strain, tolerance, ratio: tolerance > 0 ? strain / tolerance : 0 };
  };
  const memo = new Map<number, number>();
  const ratioAt = (i: number) => {
    let r = memo.get(i);
    if (r === undefined) memo.set(i, (r = ratio(i).ratio));
    return r;
  };
  const out: CardioDay[] = [];
  let d = from;
  for (let i = 55; i < loads.length; i++, d = shiftDay(d, 1)) {
    let n28 = 0;
    for (let k = 0; k < 28; k++) n28 += counts[i - k] ?? 0;
    const now = ratio(i);
    memo.set(i, now.ratio);
    let word: LoadWord | null = null;
    if (n28 >= 3 && now.tolerance > 0) {
      word = wordOf(now.ratio);
      if (word === 'Detraining') for (let k = 1; k <= 14; k++) if (ratioAt(i - k) > 1.3) { word = 'Recovering'; break; }
    }
    out.push({ day: d, load: loads[i]!, strain: now.strain, tolerance: now.tolerance, word, sessions28: n28 });
  }
  return out;
}

/**
 * The top of the Buildup chart's scale (1.10.0-alpha.54, Nova's choice): Polar's fixed 0 to 300, raised to the next
 * hundred only when a day of the whole history is above 300, so no stem is ever cut and the scale never moves.
 */
export const fixedTop = (days: readonly { load: number }[]): number => Math.max(300, Math.ceil(Math.max(0, ...days.map((d) => d.load)) / 100) * 100);

/** Days the Buildup chart shows: two years back at most, to keep the strip light on an older phone (1.10.0-alpha.54). */
export const BUILDUP_DAYS = 730;

/** The Buildup chart's first day: the first workout with a load, or two years back; null with none yet. */
export function buildupFrom(sessions: Session[], today: string): string | null {
  const first = sessions.filter((s) => !s.removed && s.load !== undefined).map(dayOf).sort()[0];
  if (!first) return null;
  const limit = shiftDay(today, -(BUILDUP_DAYS - 1));
  return first > limit ? first : limit;
}

export type Step = 'Very low' | 'Low' | 'Medium' | 'High' | 'Very high';

/** Polar's five steps: a session against the average session of the 90 days before it (cut-offs from Polar's white paper). */
export const STEPS: { step: Step; lo: number; hi: number }[] = [
  { step: 'Very low', lo: 0, hi: 0.5 },
  { step: 'Low', lo: 0.5, hi: 0.75 },
  { step: 'Medium', lo: 0.75, hi: 1.25 },
  { step: 'High', lo: 1.25, hi: 2 },
  { step: 'Very high', lo: 2, hi: Infinity }
];

/** The average session load in the 90 days before an instant (that instant left out); null under 3 sessions. */
export function average90(sessions: Session[], before: string): number | null {
  const t = Date.parse(before), from = t - 90 * 86_400_000;
  const xs = sessions.filter((s) => !s.removed && s.load !== undefined && Date.parse(s.start) < t && Date.parse(s.start) >= from).map((s) => s.load!);
  return xs.length >= 3 ? xs.reduce((a, b) => a + b, 0) / xs.length : null;
}

export function stepOf(load: number, avg: number): Step {
  const r = load / avg;
  return STEPS.find((x) => r >= x.lo && r < x.hi)!.step;
}

/** A session's step for you, against the average session of the 90 days before it; null under 3 sessions then. */
export function stepFor(sessions: Session[], s: Session): Step | null {
  if (s.load === undefined) return null;
  const avg = average90(sessions, s.start);
  return avg ? stepOf(s.load, avg) : null;
}

/** Today's range by the morning status (1.10.0-alpha.37): Primed points to high, Steady to medium, Recover to very low. */
export const RANGE_FOR: Record<DayStatus, Step> = { primed: 'High', steady: 'Medium', recover: 'Very low' };

const to5 = (x: number) => Math.max(0, Math.round(x / 5) * 5);

/** The range of Cardio Load that is this step for you, in round numbers. */
export function rangeOf(step: Step, avg: number): { step: Step; lo: number; hi: number | null } {
  const s = STEPS.find((x) => x.step === step)!;
  return { step, lo: to5(s.lo * avg), hi: Number.isFinite(s.hi) ? to5(s.hi * avg) : null };
}

/**
 * Today's range of Cardio Load (one function for My Focus and Today So Far): this morning's status picks the step,
 * an easy day from "Feeling unwell?" keeps it very low, a rest level gives no range; the average of your sessions in
 * the 90 days before today sets the numbers.
 */
export function todayRange(sessions: Session[], today: string, o: { status?: DayStatus | null; rest?: boolean; easy?: boolean }): { step: Step; lo: number; hi: number | null } | null {
  if (o.rest) return null;
  const avg = average90(sessions, `${today}T00:00:00`);
  return avg ? rangeOf(o.easy ? 'Very low' : o.status ? RANGE_FOR[o.status] : 'Medium', avg) : null;
}

/** A load against today's range. */
export function vsRange(load: number, r: { lo: number; hi: number | null }): 'below' | 'in' | 'above' {
  if (load < r.lo) return 'below';
  return r.hi !== null && load > r.hi ? 'above' : 'in';
}

/** "60–100", "under 40" or "120+". */
export const rangeText = (r: { lo: number; hi: number | null }): string => (r.hi === null ? `${r.lo}+` : r.lo === 0 ? `under ${r.hi}` : `${r.lo}–${r.hi}`);
