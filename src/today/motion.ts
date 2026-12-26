import type { Session, SleepStage, SleepStagesRow, WorkoutHrRow } from '../data/db';
import { addDays, mondayOf } from '../train/plan';
import { curveStats, joinWorkouts, minutesOf, sportName } from '../train/workouts';

/**
 * Daily activity from Health Connect (Phase 7, revised 21 December; 1.10.0-alpha.51; boards 117–121, and in alpha.52 Today's
 * 24-hour dial and the week's chart, boards 122, 123 and 127): today as far as
 * synced, the week and the month, from the workouts and nights the app's own sync brings in. Pure: the screens pass in
 * stored rows.
 *
 * - A workout with distance shows its kilometres; one without shows its peak heart rate. A day of several adds up its
 *   kilometres, or, with none, takes its highest peak.
 * - Your usual is by sport: the middle of your 8 workouts of that sport before the day shown, once there are 3. One rule
 *   everywhere, so the tile, the week and By Sport agree.
 * - Descriptive only: a difference from your own usual, never a percentage, a goal or a score.
 */

export interface DayWorkout {
  /** The stored workout's kind ("polar:Hiking"): what "the same sport" means. */
  kind: string;
  name: string;
  /** Local start ("2026-12-20T10:05:00-05:00"). */
  start: string;
  minutes: number;
  /** Kilometres, when Health Connect has a distance for it. */
  km: number | null;
  hrMax?: number;
  hrAvg?: number;
  kcal?: number;
  kcalKind?: 'active' | 'total';
  kcalTotal?: number;
}

const round1 = (v: number) => Math.round(v * 10) / 10;

/** Local date of a stored workout's start. */
export const dayOf = (s: Pick<Session, 'start'>) => s.start.slice(0, 10);

function asDay(s: Session): DayWorkout {
  const w: DayWorkout = { kind: s.kind, name: sportName(s.kind), start: s.start, minutes: minutesOf(s) ?? 0, km: (s.distanceM ?? 0) > 0 ? s.distanceM! / 1000 : null };
  if (s.hrMax !== undefined) w.hrMax = s.hrMax;
  if (s.hrAvg !== undefined) w.hrAvg = s.hrAvg;
  if (s.kcal !== undefined) w.kcal = s.kcal;
  if (s.kcalKind) w.kcalKind = s.kcalKind;
  if (s.kcalTotal !== undefined) w.kcalTotal = s.kcalTotal;
  return w;
}

/** The workouts still stored (Undo and removals left out), oldest first. */
export function liveWorkouts(sessions: Session[]): Session[] {
  return joinWorkouts(sessions, []).map((x) => x.s).sort((a, b) => (a.start < b.start ? -1 : a.start > b.start ? 1 : 0));
}

/** The day's workouts, in the order they started. */
export function workoutsOn(live: readonly Session[], date: string): DayWorkout[] {
  return live.filter((s) => dayOf(s) === date).map(asDay);
}

export type Lead = { kind: 'km'; km: number; sport: DayWorkout; count: number } | { kind: 'peak'; bpm: number; sport: DayWorkout } | null;

/** The day's number: its kilometres added up, or, with none, its highest peak; null with neither. */
export function leadOf(ws: readonly DayWorkout[]): Lead {
  const far = ws.filter((w) => w.km !== null);
  if (far.length) {
    const top = far.reduce((a, b) => (b.km! > a.km! ? b : a));
    return { kind: 'km', km: round1(far.reduce((a, w) => a + w.km!, 0)), sport: top, count: far.length };
  }
  const hr = ws.filter((w) => w.hrMax !== undefined);
  if (!hr.length) return null;
  const top = hr.reduce((a, b) => (b.hrMax! > a.hrMax! ? b : a));
  return { kind: 'peak', bpm: top.hrMax!, sport: top };
}

export const USUAL_OF = 8;
/** Fewer earlier workouts of the sport than this give no usual yet. */
export const USUAL_MIN = 3;

export interface Usual {
  value: number;
  /** How many workouts it is the middle of (3 to 8). */
  n: number;
}

function median(v: number[]): number {
  const s = [...v].sort((a, b) => a - b);
  const m = s.length / 2;
  return s.length % 2 ? s[Math.floor(m)]! : (s[m - 1]! + s[m]!) / 2;
}

/** Your usual for a sport: the middle of its 8 workouts before `date` that have the measure, once there are 3. */
export function usualOf(live: readonly Session[], kind: string, date: string, measure: 'km' | 'peak'): Usual | null {
  const v: number[] = [];
  for (const s of live) {
    if (s.kind !== kind || dayOf(s) >= date) continue;
    if (measure === 'km' && (s.distanceM ?? 0) > 0) v.push(s.distanceM! / 1000);
    if (measure === 'peak' && s.hrMax !== undefined) v.push(s.hrMax);
  }
  const last = v.slice(-USUAL_OF);
  if (last.length < USUAL_MIN) return null;
  const m = median(last);
  return { value: measure === 'km' ? round1(m) : Math.round(m), n: last.length };
}

/** "hike", "ride": how the sentences name one workout of a sport; null where no short word fits. */
export function nounOf(name: string): string | null {
  const n = name.toLowerCase();
  if (n.includes('hik')) return 'hike';
  if (n.includes('cycl') || n.includes('bik') || n.includes('ride')) return 'ride';
  if (n.includes('run') || n.includes('jog')) return 'run';
  if (n.includes('walk')) return 'walk';
  if (n.includes('swim')) return 'swim';
  if (n.includes('row')) return 'row';
  return null;
}

export const km1 = (v: number) => v.toFixed(1);
export const fmt = (n: number) => Math.round(n).toLocaleString('en-CA');

/** "1.8 km more than your usual hike, 9.4". */
export function vsKm(km: number, name: string, u: Usual | null): string {
  const noun = nounOf(name);
  const your = noun ? `your usual ${noun}` : `your usual for ${name}`;
  if (!u) return `Your usual shows after ${USUAL_MIN} ${noun ? `${noun}s` : 'workouts of this sport'}`;
  const d = round1(km - u.value);
  if (Math.abs(d) < 0.1) return `The same as ${your}, ${km1(u.value)}`;
  return `${km1(Math.abs(d))} km ${d > 0 ? 'more' : 'less'} than ${your}, ${km1(u.value)}`;
}

/** "3 above your usual peak, 149". */
export function vsPeak(bpm: number, u: Usual | null): string {
  if (!u) return `Your usual peak shows after ${USUAL_MIN} workouts of this sport`;
  const d = bpm - u.value;
  if (d === 0) return `The same as your usual peak, ${u.value}`;
  return `${Math.abs(d)} ${d > 0 ? 'above' : 'below'} your usual peak, ${u.value}`;
}

/** "1 h 55". */
export const hm = (minutes: number) => `${Math.floor(minutes / 60)} h ${String(Math.round(minutes % 60)).padStart(2, '0')}`;
/** "7:18". */
export const hmShort = (minutes: number) => `${Math.floor(minutes / 60)}:${String(Math.round(minutes % 60)).padStart(2, '0')}`;
/** "23:52" from minutes after midnight (negative: before). */
export function clock(min: number): string {
  const m = ((Math.round(min) % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}

const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const dow = (date: string) => new Date(`${date}T00:00:00Z`).getUTCDay();
/** "Sat 19 Dec". */
export function shortDay(date: string): string {
  return `${DAY_NAMES[dow(date)]!.slice(0, 3)} ${Number(date.slice(8, 10))} ${MONTHS[Number(date.slice(5, 7)) - 1]}`;
}
export const dayName = (date: string) => DAY_NAMES[dow(date)]!;
/** "22 Nov". */
export const dayMonth = (date: string) => `${Number(date.slice(8, 10))} ${MONTHS[Number(date.slice(5, 7)) - 1]}`;

// ---------------------------------------------------------------- one day (board 117)

/** Minutes from `date`'s local midnight to a stored local time ("2026-12-19T13:08:00-05:00"). */
export function minutesInto(date: string, local: string): number {
  const day = Math.round((Date.parse(`${local.slice(0, 10)}T00:00:00Z`) - Date.parse(`${date}T00:00:00Z`)) / 86_400_000);
  return day * 1440 + Number(local.slice(11, 13)) * 60 + Number(local.slice(14, 16)) + Number(local.slice(17, 19) || 0) / 60;
}

export interface StripWorkout extends DayWorkout {
  from: number;
  to: number;
  /** Per minute (minutes from the day's midnight), gaps left out. */
  hr: [number, number][];
  /** Where the curve peaks; the bubble there shows the stored maximum, the same number the tiles show. */
  peakAt: number | null;
}

export interface DayStrip {
  date: string;
  /** Sleep by stage, clipped to the day; a night without stages comes as one 's' block from bedtime to waking. */
  sleep: { from: number; to: number; stage: SleepStage }[];
  workouts: StripWorkout[];
}

const clip = (a: number, b: number): [number, number] | null => {
  const x = Math.max(0, a);
  const y = Math.min(1440, b);
  return y > x ? [x, y] : null;
};

/** The night that ended on `date` and any begun that evening, the day's workouts and their heart rate. */
export function dayStrip(
  date: string,
  stages: readonly SleepStagesRow[],
  bed: ReadonlyMap<string, number>,
  wake: ReadonlyMap<string, number>,
  sessions: Session[],
  curves: WorkoutHrRow[]
): DayStrip {
  const sleep: DayStrip['sleep'] = [];
  for (const night of [date, addDays(date, 1)]) {
    const shift = night === date ? 0 : 1440;
    const row = stages.find((s) => s.date === night);
    if (row) {
      const t0 = minutesInto(date, row.start);
      for (const [a, b, stage] of row.segs) {
        const c = clip(t0 + a / 60, t0 + b / 60);
        if (c) sleep.push({ from: c[0], to: c[1], stage });
      }
    } else if (bed.has(night) && wake.has(night)) {
      const c = clip(bed.get(night)! + shift, wake.get(night)! + shift);
      if (c) sleep.push({ from: c[0], to: c[1], stage: 's' });
    }
  }
  const workouts: StripWorkout[] = [];
  for (const { s, hr } of joinWorkouts(sessions, curves)) {
    const from = minutesInto(date, s.start);
    if (from < 0 || from >= 1440) continue;
    const base = asDay(s);
    const c = clip(from, from + base.minutes);
    if (!c) continue;
    const pts: [number, number][] = [];
    let peakAt: number | null = null;
    if (hr) {
      const h0 = minutesInto(date, hr.start);
      const per = Math.max(1, Math.round(60 / hr.step));
      let best = 0;
      for (let i = 0; i < hr.bpm.length; i += per) {
        const v = hr.bpm.slice(i, i + per).filter((x) => x > 0);
        if (!v.length) continue;
        const m = v.reduce((a, b) => a + b, 0) / v.length;
        const t = h0 + (i * hr.step) / 60;
        if (t < 0 || t > 1440) continue;
        pts.push([t, Math.round(m)]);
        if (m > best) {
          best = m;
          peakAt = t;
        }
      }
      const st = curveStats(hr.bpm);
      if (base.hrMax === undefined && st) base.hrMax = st.max;
      if (base.hrAvg === undefined && st) base.hrAvg = st.avg;
    }
    workouts.push({ ...base, from: c[0], to: c[1], hr: pts, peakAt });
  }
  workouts.sort((a, b) => a.from - b.from);
  return { date, sleep, workouts };
}

/** Workout calories added up: in all and active, as far as the workouts have them. */
export function workoutKcal(ws: readonly Pick<DayWorkout, 'kcal' | 'kcalKind' | 'kcalTotal'>[]): { all: number | null; active: number | null } {
  let all = 0, active = 0, nAll = 0, nActive = 0;
  for (const w of ws) {
    if (w.kcal !== undefined && w.kcalKind !== 'total') {
      active += w.kcal;
      nActive++;
    }
    const t = w.kcalKind === 'total' ? w.kcal : w.kcalTotal;
    if (t !== undefined) {
      all += t;
      nAll++;
    }
  }
  return { all: nAll ? all : null, active: nActive ? active : null };
}

// ---------------------------------------------------------------- the week (board 118)

export interface WeekDay {
  date: string;
  lead: Lead;
  workouts: DayWorkout[];
  today: boolean;
  /** After today: nothing yet. */
  later: boolean;
  asleepS: number | null;
}

export interface Totals {
  km: number;
  /** Workouts with distance, and in all. */
  far: number;
  count: number;
  minutes: number;
  kcal: { all: number | null; active: number | null };
}

function totals(ws: readonly DayWorkout[]): Totals {
  return {
    km: round1(ws.reduce((a, w) => a + (w.km ?? 0), 0)),
    far: ws.filter((w) => w.km !== null).length,
    count: ws.length,
    minutes: ws.reduce((a, w) => a + w.minutes, 0),
    kcal: workoutKcal(ws)
  };
}

export interface WeekMotion {
  mon: string;
  /** This week, or the last one while this week has no workout yet. */
  last: boolean;
  days: WeekDay[];
  totals: Totals;
  sleepAvgS: number | null;
}

function weekOf(mon: string, today: string, live: readonly Session[], asleep: ReadonlyMap<string, number>, last: boolean): WeekMotion {
  const days: WeekDay[] = [];
  for (let i = 0; i < 7; i++) {
    const date = addDays(mon, i);
    const later = date > today;
    const ws = later ? [] : workoutsOn(live, date);
    days.push({ date, lead: leadOf(ws), workouts: ws, today: date === today, later, asleepS: later ? null : (asleep.get(date) ?? null) });
  }
  const nights = days.map((d) => d.asleepS).filter((x): x is number => x !== null);
  return { mon, last, days, totals: totals(days.flatMap((d) => d.workouts)), sleepAvgS: nights.length ? nights.reduce((a, b) => a + b, 0) / nights.length : null };
}

/** "14–20 Dec", "28 Dec–3 Jan". */
export function weekSpan(mon: string): string {
  const sun = addDays(mon, 6);
  return mon.slice(5, 7) === sun.slice(5, 7) ? `${Number(mon.slice(8, 10))}–${dayMonth(sun)}` : `${dayMonth(mon)}–${dayMonth(sun)}`;
}

/** Monday to Sunday of this week; the week before while this one has no workout yet. Null with neither. */
export function weekMotion(today: string, sessions: Session[], asleep: ReadonlyMap<string, number>): WeekMotion | null {
  const start = startWeek(today, sessions, asleep);
  return start === null ? null : weekAt(today, start, sessions, asleep);
}

/** The week `offset` weeks from this one (0 this week, -1 last week), Monday to Sunday (1.10.0-alpha.53: swiping). */
export function weekAt(today: string, offset: number, sessions: Session[], asleep: ReadonlyMap<string, number>): WeekMotion {
  return weekOf(addDays(mondayOf(today), 7 * offset), today, liveWorkouts(sessions), asleep, offset === -1);
}

/** The week the screen opens on: this one; last week while this one has no workout yet; null with neither. */
export function startWeek(today: string, sessions: Session[], asleep: ReadonlyMap<string, number>): number | null {
  const live = liveWorkouts(sessions);
  const mon = mondayOf(today);
  const cur = weekOf(mon, today, live, asleep, false);
  if (cur.totals.count) return 0;
  if (weekOf(addDays(mon, -7), today, live, asleep, true).totals.count) return -1;
  return cur.sleepAvgS !== null ? 0 : null;
}

/** The first day with a workout or a night stored, or null: how far back the screens swipe. */
export function firstDay(sessions: Session[], asleep: ReadonlyMap<string, number>): string | null {
  let first: string | null = null;
  for (const s of liveWorkouts(sessions)) if (!first || dayOf(s) < first) first = dayOf(s);
  for (const d of asleep.keys()) if (!first || d < first) first = d;
  return first;
}

const dayNo = (date: string) => Math.round(Date.parse(`${date}T00:00:00Z`) / 86_400_000);
/** How far back the screens go: days, weeks or months from today's to the one holding `first` (0 or less). */
export function backTo(today: string, first: string | null, unit: 'day' | 'week' | 'month'): number {
  if (!first || first >= today) return 0;
  if (unit === 'day') return dayNo(first) - dayNo(today);
  if (unit === 'week') return Math.round((dayNo(mondayOf(first)) - dayNo(mondayOf(today))) / 7);
  return (Number(first.slice(0, 4)) - Number(today.slice(0, 4))) * 12 + Number(first.slice(5, 7)) - Number(today.slice(5, 7));
}

// ---------------------------------------------------------------- the month (board 119)

export interface MonthMotion {
  /** "2026-12" */
  month: string;
  first: string;
  /** Monday-first blanks before the 1st. */
  lead: number;
  cells: { date: string; lead: Lead; workouts: number; today: boolean; later: boolean }[];
  totals: Totals;
  sleepAvgS: number | null;
  /** In-month days by Monday-to-Sunday week, up to today, with their kilometres and workouts. */
  weeks: { label: string; km: number; count: number }[];
}

const daysIn = (month: string) => new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)).getUTCDate();

/** This month's calendar of workouts; last month's while this one has no workout yet. Null with neither. */
export function monthMotion(today: string, sessions: Session[], asleep: ReadonlyMap<string, number>): MonthMotion | null {
  const start = startMonth(today, sessions, asleep);
  return start === null ? null : monthAt(today, start, sessions, asleep);
}

/** "2026-11" for `offset` -1 from "2026-12-21". */
export function monthFrom(today: string, offset: number): string {
  const n = Number(today.slice(0, 4)) * 12 + Number(today.slice(5, 7)) - 1 + offset;
  return `${Math.floor(n / 12)}-${String((n % 12) + 1).padStart(2, '0')}`;
}

/** The month the screen opens on: this one; last month while this one has no workout yet; null with neither. */
export function startMonth(today: string, sessions: Session[], asleep: ReadonlyMap<string, number>): number | null {
  if (monthAt(today, 0, sessions, asleep).totals.count) return 0;
  return monthAt(today, -1, sessions, asleep).totals.count ? -1 : null;
}

/** The month `offset` months from this one (1.10.0-alpha.53: swiping). */
export function monthAt(today: string, offset: number, sessions: Session[], asleep: ReadonlyMap<string, number>): MonthMotion {
  const live = liveWorkouts(sessions);
  const pick = (month: string): MonthMotion => {
    const first = `${month}-01`;
    const n = daysIn(month);
    const cells: MonthMotion['cells'] = [];
    const all: DayWorkout[] = [];
    for (let i = 0; i < n; i++) {
      const date = addDays(first, i);
      const later = date > today;
      const ws = later ? [] : workoutsOn(live, date);
      all.push(...ws);
      cells.push({ date, lead: leadOf(ws), workouts: ws.length, today: date === today, later });
    }
    const nights = cells.filter((c) => !c.later).map((c) => asleep.get(c.date)).filter((x): x is number => x !== undefined);
    const weeks: MonthMotion['weeks'] = [];
    const mon = MONTHS[Number(month.slice(5, 7)) - 1];
    for (let i = 0; i < n; ) {
      const start = addDays(first, i);
      if (start > today) break;
      const sun = addDays(mondayOf(start), 6);
      const endI = Math.min(n - 1, i + Math.round((Date.parse(`${sun}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`)) / 86_400_000));
      const part = cells.slice(i, endI + 1).filter((c) => !c.later);
      const ws = part.flatMap((c) => workoutsOn(live, c.date));
      const a = Number(part[0]!.date.slice(8, 10));
      const b = Number(part.at(-1)!.date.slice(8, 10));
      weeks.push({ label: `${a === b ? a : `${a}–${b}`} ${mon}`, km: round1(ws.reduce((x, w) => x + (w.km ?? 0), 0)), count: ws.length });
      i = endI + 1;
    }
    return {
      month,
      first,
      lead: (dow(first) + 6) % 7,
      cells,
      totals: totals(all),
      sleepAvgS: nights.length ? nights.reduce((a, b) => a + b, 0) / nights.length : null,
      weeks
    };
  };
  return pick(monthFrom(today, offset));
}

/** "December", "December 2025" when it is not this year's. */
export function monthLabel(month: string, today: string): string {
  const name = MONTH_NAMES[Number(month.slice(5, 7)) - 1]!;
  return month.slice(0, 4) === today.slice(0, 4) ? name : `${name} ${month.slice(0, 4)}`;
}

// ---------------------------------------------------------------- by sport (board 120)

export interface SportRow {
  kind: string;
  name: string;
  count: number;
  /** Distance sports: kilometres; the others: the highest peak. */
  km: number | null;
  highest: number | null;
  usual: Usual | null;
}

/** The month's workouts by sport, up to today: distance sports by kilometres, the others by peak; usual as of today. */
export function bySport(today: string, sessions: Session[]): { distance: SportRow[]; peak: SportRow[] } {
  const live = liveWorkouts(sessions);
  const month = today.slice(0, 7);
  const groups = new Map<string, Session[]>();
  for (const s of live) if (dayOf(s).startsWith(month) && dayOf(s) <= today) groups.set(s.kind, [...(groups.get(s.kind) ?? []), s]);
  const distance: SportRow[] = [];
  const peak: SportRow[] = [];
  for (const [kind, ss] of groups) {
    const far = ss.filter((s) => (s.distanceM ?? 0) > 0);
    const name = sportName(kind);
    if (far.length) distance.push({ kind, name, count: ss.length, km: round1(far.reduce((a, s) => a + s.distanceM! / 1000, 0)), highest: null, usual: usualOf(live, kind, today, 'km') });
    else {
      const hr = ss.map((s) => s.hrMax).filter((x): x is number => x !== undefined);
      peak.push({ kind, name, count: ss.length, km: null, highest: hr.length ? Math.max(...hr) : null, usual: usualOf(live, kind, today, 'peak') });
    }
  }
  const order = (a: SportRow, b: SportRow) => b.count - a.count || a.name.localeCompare(b.name);
  return { distance: distance.sort(order), peak: peak.sort(order) };
}

/** The newest workout of a sport, its 7 before, and the usual before the newest one: the chart on By Sport. */
export function lastEight(sessions: Session[], kind: string, measure: 'km' | 'peak'): { points: { date: string; value: number }[]; usual: Usual | null } {
  const live = liveWorkouts(sessions).filter((s) => s.kind === kind && (measure === 'km' ? (s.distanceM ?? 0) > 0 : s.hrMax !== undefined));
  const pts = live.slice(-USUAL_OF).map((s) => ({ date: dayOf(s), value: measure === 'km' ? round1(s.distanceM! / 1000) : s.hrMax! }));
  const newest = pts.at(-1);
  return { points: pts, usual: newest ? usualOf(liveWorkouts(sessions), kind, newest.date, measure) : null };
}

// ---------------------------------------------------------------- 1.10.0-alpha.52: the dial and the week's heart-rate lane

/** Heart rate in 5-minute steps, each the step's highest, so the peak always shows. */
export function fiveMinute(hr: readonly [number, number][]): [number, number][] {
  const out = new Map<number, number>();
  for (const [t, b] of hr) {
    const k = Math.floor(t / 5) * 5;
    out.set(k, Math.max(out.get(k) ?? 0, b));
  }
  return [...out].sort((a, b) => a[0] - b[0]);
}

/** The day's highest-peak workout with its average, for the heart-rate lane. */
export function dayPulse(ws: readonly DayWorkout[]): { w: DayWorkout; peak: number; avg: number | null } | null {
  const hr = ws.filter((w) => w.hrMax !== undefined);
  if (!hr.length) return null;
  const w = hr.reduce((a, b) => (b.hrMax! > a.hrMax! ? b : a));
  return { w, peak: w.hrMax!, avg: w.hrAvg ?? null };
}

/** A scale that holds every bar and usual line, in steps of 20 bpm. */
export function pulseScale(vals: readonly number[]): { lo: number; hi: number; grid: number[] } {
  const lo = Math.max(40, Math.floor((Math.min(...vals) - 5) / 20) * 20);
  // room above the highest bar for its heart and value
  const hi = Math.max(lo + 40, Math.ceil((Math.max(...vals) + 12) / 20) * 20);
  const grid: number[] = [];
  for (let g = lo; g <= hi; g += 20) grid.push(g);
  return { lo, hi, grid };
}


// ---------------------------------------------------------------- 1.10.0-alpha.53: the week as a picture to share (board 128)

export interface ShareCard {
  /** "14–20 Dec" */
  span: string;
  big: string;
  unit: string;
  /** "3 h 57 moving · peak 158 · 2,161 active kcal" */
  sub: string;
  /** Monday to Sunday: the day's highest peak and its average, its kilometres, a rest day, or a day still to come. */
  days: { label: string; peak: number | null; avg: number | null; km: number | null; rest: boolean; later: boolean }[];
}

const LETTERS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

/** What the share card shows: numbers and dates only, the same ones as the week's card. */
export function shareCardOf(w: WeekMotion): ShareCard {
  const T = w.totals;
  const peaks = w.days.flatMap((x) => x.workouts.map((k) => k.hrMax ?? 0));
  const top = Math.max(0, ...peaks);
  const kcal = T.kcal.active ?? T.kcal.all;
  const sub = [`${hm(T.minutes)} moving`, top ? `peak ${top}` : '', kcal !== null ? `${fmt(kcal)} ${T.kcal.active !== null ? 'active ' : ''}kcal` : ''].filter(Boolean).join(' · ');
  return {
    span: weekSpan(w.mon),
    big: T.far ? km1(T.km) : String(T.count),
    unit: T.far ? 'km' : T.count === 1 ? 'workout' : 'workouts',
    sub,
    days: w.days.map((x, i) => {
      const p = dayPulse(x.workouts);
      return { label: `${LETTERS[i]} ${Number(x.date.slice(8, 10))}`, peak: p?.peak ?? null, avg: p?.avg ?? null, km: x.lead?.kind === 'km' ? x.lead.km : null, rest: !x.later && !x.workouts.length, later: x.later };
    })
  };
}
