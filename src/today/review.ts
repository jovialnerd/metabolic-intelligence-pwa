import type { MarkerLog, Session, StackItem } from '../data/db';
import { liveRows } from '../import/pipeline';
import { daysBetween, formatDay } from '../markers/dates';
import { scaleRow, watchSession, INPUT_SOURCES, sourceState } from '../markers/inputs';
import type { LimitFlag } from '../stack/active';
import { addDays, dayType, type DaySources } from '../train/plan';
import type { RecoveryProtocol } from '../train/store';
import { briefing, type DayStatus } from './status';
import { statusParts } from './history';
import type { Travel } from './travel';
// Kept in a small module since 1.10.0-alpha.38, so the shell does not load the whole review engine.
export { defaultReviewMonday, reviewKey } from './review-day';

/**
 * The guided Sunday review: four steps over one Monday–Sunday week.
 *   1 Is this week's data in?   2 How did recovery go?   3 Anything to change?   4 Mark week reviewed.
 * Everything here is read from data entered elsewhere; each row says where to add what is missing.
 */

export interface ReviewWeek {
  mon: string;
  sun: string;
  /** Last day counted: Sunday, or today while the week is still running. */
  end: string;
  current: boolean;
  /** Days counted so far, 1 to 7. */
  days: number;
}

export function reviewWeek(mon: string, today: string): ReviewWeek {
  const sun = addDays(mon, 6);
  const end = sun < today ? sun : today;
  return { mon, sun, end, current: today <= sun, days: Math.max(1, Math.min(7, daysBetween(mon, end) + 1)) };
}


/** "7–13 Dec 2026", or "29 Dec 2025 – 4 Jan 2026" across a year. */
export function weekLabel(w: ReviewWeek): string {
  const a = formatDay(w.mon).split(' ');
  const b = formatDay(w.sun).split(' ');
  if (a[2] !== b[2]) return `${formatDay(w.mon)} – ${formatDay(w.sun)}`;
  if (a[1] !== b[1]) return `${a[0]} ${a[1]} – ${formatDay(w.sun)}`;
  return `${a[0]}–${formatDay(w.sun)}`;
}

const day = (s: string) => s.slice(0, 10);
const inWeek = (w: ReviewWeek, d: string) => day(d) >= w.mon && day(d) <= w.end;
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

// ---- Step 1: is this week's data in? ----

export type RowState = 'ok' | 'todo' | 'info';
export interface DataRow {
  id: string;
  label: string;
  detail: string;
  state: RowState;
  action?: [label: string, href: string];
  alt?: [label: string, href: string];
}

export function dataRows(w: ReviewWeek, rows: MarkerLog[], sessions: Session[], stack: StackItem[], recovery: RecoveryProtocol[], today: string): DataRow[] {
  const live = liveRows(rows);
  const out: DataRow[] = [];

  const mornings = new Set(live.filter((r) => r.metric === 'hrv_rmssd_night' && inWeek(w, r.date)).map((r) => day(r.date))).size;
  // While the week runs, this morning may simply not be logged yet: one gap is fine.
  const morningOk = mornings >= w.days - 1 && mornings > 0;
  out.push({
    id: 'mornings', label: 'Morning check-ins', detail: `${mornings} of ${w.days} mornings with HRV`, state: morningOk ? 'ok' : 'todo',
    ...(morningOk ? {} : { action: ['Log a morning', '#/today/checkin'] as [string, string], alt: ['import polar_daily.csv', '#/markers/import'] as [string, string] })
  });

  const polar = sourceState(INPUT_SOURCES.find((s) => s.id === 'polar')!, live, sessions, stack, today);
  const watch = sessions.filter(watchSession);
  const workouts = watch.filter((s) => inWeek(w, s.start)).length;
  // Another app's workouts (Health Connect, 1.10.0-alpha.21) count here too; the words then name the watch, not Polar.
  const name = watch.some((s) => s.source !== 'polar') ? 'watch' : 'Polar';
  const polarStale = !polar.last || daysBetween(polar.last, w.end) > 7;
  out.push({
    id: 'polar', label: `${name === 'watch' ? 'Watch' : 'Polar'} workouts`, detail: `${plural(workouts, 'workout')} this week${polar.last ? ` · last ${name} data ${formatDay(polar.last)}` : ' · no Polar export yet'}`,
    state: polarStale ? 'todo' : 'info', ...(polarStale ? { action: ['Import Polar export', '#/markers/import'] as [string, string] } : {})
  });

  const body = sourceState(INPUT_SOURCES.find((s) => s.id === 'withings')!, live, sessions, stack, today);
  const scale = live.filter(scaleRow);
  const bodyThisWeek = scale.some((r) => inWeek(w, r.date));
  out.push({
    id: 'withings', label: scale.some((r) => r.source !== 'withings') ? 'Body scan (scale)' : 'Body scan (Withings)', detail: bodyThisWeek ? 'Reading this week' : body.last ? `Last reading ${formatDay(body.last)}` : 'No reading yet',
    state: bodyThisWeek ? 'ok' : 'todo', ...(bodyThisWeek ? {} : { action: ['Add a reading', '#/markers/profile/body'] as [string, string], alt: ['Withings export', '#/markers/import'] as [string, string] })
  });

  const kinds = new Set(recovery.map((p) => p.id));
  const target = recovery.reduce((a, p) => a + p.perWeek, 0);
  const done = sessions.filter((s) => s.source === 'self' && kinds.has(s.kind) && inWeek(w, s.start)).length;
  out.push(
    target === 0
      ? { id: 'recovery', label: 'Recovery sessions', detail: 'No weekly target set', state: 'info', action: ['Set a target', '#/train/recovery'] }
      : { id: 'recovery', label: 'Recovery sessions', detail: `${done} of ${target} this week`, state: done >= target ? 'ok' : 'todo', ...(done >= target ? {} : { action: ['Log a session', '#/train/recovery'] as [string, string] }) }
  );

  // Longer cycles: listed only when due, so the weekly list stays short.
  for (const id of ['labs', 'dexa', 'nutrition'] as const) {
    const src = INPUT_SOURCES.find((s) => s.id === id)!;
    const st = sourceState(src, live, sessions, stack, today);
    // Weekly list: only sources that have a dated value and are now due. Never-entered sources live on the Inputs hub.
    if (st.status !== 'due' && st.status !== 'overdue') continue;
    const label = id === 'labs' ? 'Blood draw' : id === 'dexa' ? 'DEXA scan' : 'Usual diet';
    const detail = `Last ${formatDay(st.last!)} · ${st.status === 'overdue' ? 'overdue' : 'due'}`;
    out.push({ id, label, detail, state: 'todo', action: [src.enter[0], src.enter[1]], ...(src.csv ? { alt: [src.csv[0], src.csv[1]] as [string, string] } : {}) });
  }
  return out;
}

// ---- Step 2: how did recovery go? ----

/** Workouts from a device export; sessions typed in Train › Recovery (source "self") are not training. */
export const trainingSessions = (sessions: Session[]) => sessions.filter((s) => s.source !== 'self');

export interface MorningMark {
  date: string;
  status?: DayStatus;
  /** 7-day HRV against your usual range, and resting pulse two nights over it (the briefing's signals). */
  hrvOk?: boolean;
  hrOk?: boolean;
}

export interface RecoverySummary {
  mornings: MorningMark[];
  counts: Record<DayStatus, number>;
  hrv: { under: number; judged: number };
  hr: { over: number; judged: number };
  /** Days that closed two Recover mornings in a row. */
  deload: string[];
  training: { hours: number; sessions: number; lastWeekHours: number };
}

export function recoverySummary(w: ReviewWeek, rows: MarkerLog[], sessions: Session[], travel: readonly Travel[] = []): RecoverySummary {
  const parts = statusParts(rows, sessions, travel);
  const mornings: MorningMark[] = [];
  const counts: Record<DayStatus, number> = { recover: 0, steady: 0, primed: 0 };
  // Two in a row can start on the Sunday before.
  let prevRecover = briefing({ ...parts, day: addDays(w.mon, -1) }).status === 'recover';
  const deload: string[] = [];
  let under = 0, hrvJudged = 0, over = 0, hrJudged = 0;
  for (let i = 0; i < 7; i++) {
    const d = addDays(w.mon, i);
    if (d > w.end) { mornings.push({ date: d }); continue; }
    // The same morning status as Today's briefing (1.10.0-alpha.37); feeling unwell is read only on Today.
    const b = briefing({ ...parts, day: d });
    const hrvOk = b.hrv.range && b.hrv.v7 !== undefined ? !b.hrv.worse : undefined;
    const hrOk = b.pulse.range && b.pulse.v7 !== undefined ? !b.pulse.worse : undefined;
    mornings.push({ date: d, ...(b.status ? { status: b.status } : {}), ...(hrvOk !== undefined ? { hrvOk } : {}), ...(hrOk !== undefined ? { hrOk } : {}) });
    if (b.status) counts[b.status]++;
    if (hrvOk !== undefined) { hrvJudged++; if (!hrvOk) under++; }
    if (hrOk !== undefined) { hrJudged++; if (!hrOk) over++; }
    if (b.status === 'recover' && prevRecover) deload.push(d);
    prevRecover = b.status === 'recover';
  }
  // Training is what the watch recorded; recovery sessions you log yourself are counted in step 1.
  const workouts = trainingSessions(sessions);
  const minutes = (from: string, to: string) => workouts.filter((s) => day(s.start) >= from && day(s.start) <= to).reduce((a, s) => a + (s.durationMin ?? 0), 0);
  const count = workouts.filter((s) => inWeek(w, s.start)).length;
  return {
    mornings, counts, hrv: { under, judged: hrvJudged }, hr: { over, judged: hrJudged }, deload,
    training: { hours: minutes(w.mon, w.end) / 60, sessions: count, lastWeekHours: minutes(addDays(w.mon, -7), addDays(w.mon, -1)) / 60 }
  };
}

// ---- Step 3: anything to change? ----

export interface ChangeItem {
  id: string;
  text: string;
  state: RowState;
  action?: [label: string, href: string];
}

export function changeItems(r: RecoverySummary, flags: LimitFlag[], days: DaySources, recovery: RecoveryProtocol[], nextMon: string): ChangeItem[] {
  const out: ChangeItem[] = [];
  if (r.deload.length) {
    out.push({ id: 'deload', state: 'todo', text: `Two Recover mornings in a row (to ${formatDay(r.deload[r.deload.length - 1]!)}). Worth a lighter week: fewer hard sessions, more recovery.`, action: ['Plan next week', '#/train/week'] });
  } else if (r.hrv.judged >= 3 && r.hrv.under >= 3) {
    out.push({ id: 'hrv-low', state: 'todo', text: `7-day HRV sat under your usual range on ${r.hrv.under} of ${r.hrv.judged} mornings. Worth a lighter start to next week?`, action: ['Plan next week', '#/train/week'] });
  }
  if (flags.length) {
    for (const f of flags) out.push({ id: `flag-${f.limit.nutrientId}`, state: 'todo', text: `${f.limit.label}: ${Math.round(f.ratio * 100)}% of its upper limit.`, action: ['Open Stack', '#/stack/builder'] });
  } else out.push({ id: 'flags', state: 'ok', text: 'Stack: no upper-limit flags.' });

  const types = Array.from({ length: 7 }, (_, i) => dayType(addDays(nextMon, i), days));
  if (types.every((t) => t === null)) out.push({ id: 'week', state: 'todo', text: 'Next week has no training pattern yet.', action: ['Set your week', '#/train/week'] });
  else {
    const n = (t: string) => types.filter((x) => x === t).length;
    const matchDays = types.map((t, i) => (t === 'match' ? formatDay(addDays(nextMon, i)).split(' ').slice(0, 2).join(' ') : null)).filter(Boolean);
    out.push({ id: 'week', state: 'info', text: `Next week: ${plural(n('training'), 'training day')}, ${plural(n('rest'), 'rest day')}${matchDays.length ? `, match ${matchDays.join(', ')}` : ''}.`, action: ['Change', '#/train/week'] });
  }
  const target = recovery.reduce((a, p) => a + p.perWeek, 0);
  out.push(target ? { id: 'target', state: 'info', text: `Recovery target: ${plural(target, 'session')} a week.`, action: ['Change', '#/train/recovery'] } : { id: 'target', state: 'info', text: 'No recovery target yet.', action: ['Set one', '#/train/recovery'] });
  return out;
}

// ---- Step 4: mark week reviewed ----

export interface ReviewRecord {
  at: string;
  note?: string;
}

