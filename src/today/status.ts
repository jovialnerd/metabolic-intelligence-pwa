import { avg7, baselineNights, dayValues, oneSource, rangeText, shift, usualRange, type Row } from './baseline';
import { levelOf, TALK_LEVELS, withJoints, type SymptomLevel } from './symptoms';
import { travelOn, type Travel } from './travel';

/**
 * The morning status (Phase 6, build B, 1.10.0-alpha.37; design boards 103–104): Primed, Steady or Recover, set at the
 * end of the morning check-in from 7-day trends against your own range and this morning's check-in. It replaces the
 * Ready / Caution / Easy day readiness rule. A wellness summary from your own data, not a medical assessment.
 *
 * - Recover needs two separate signals at once: 7-day HRV under your range and a check-in below your normal spread;
 *   or session effort 7 or more on both of the last two days and a low check-in; or feeling unwell and night heart
 *   rate above your range two nights running (Robertson 2017; Rebelo 2026; AIS HRV guide).
 * - One soft signal, or one bad night, is a note and changes nothing (Buchheit 2014).
 * - Primed: today's check-in at or above your usual, every other signal that can be read at or better than its
 *   middle value, and no guardrail (feeling unwell, or one of build C's: see guardsOf). Our own definition; on Nova's 18 readable mornings the night signals allowed it on
 *   1 (counted before shipping, as the design asks).
 * - Steady: anything else. The default.
 * - A symptom that needs a person pauses the briefing; feeling unwell otherwise is a guardrail (an easy day only),
 *   which rules Primed out.
 * - Without today's check-in there is no status yet: "Every morning at the end of the check-in."
 */

export type DayStatus = 'recover' | 'steady' | 'primed';
export const STATUS_WORD: Record<DayStatus, string> = { recover: 'Recover', steady: 'Steady', primed: 'Primed' };

export type SignalId = 'hrv' | 'pulse' | 'checkin' | 'effort' | 'unwell';
export type CheckItem = 'energy' | 'soreness' | 'joints' | 'stress';
export const CHECK_ITEMS: readonly CheckItem[] = ['energy', 'soreness', 'joints', 'stress'];
export const ITEM_LABEL: Record<CheckItem, string> = { energy: 'Energy', soreness: 'Soreness', joints: 'Joints', stress: 'Stress' };
/** 1–5, oriented so that higher is better (energy as typed, the others turned round). */
const good = (id: CheckItem, v: number) => (id === 'energy' ? v : 6 - v);

/** Check-in days and spread: the 28 days before, from 5 on; a floor on the spread so one point is never a signal. */
const CHECK_DAYS = 28;
const CHECK_MIN = 5;
const SPREAD_FLOOR = 0.5;
/** Effort 7 or more ("very hard" on the 0–10 scale) counts as a hard day. */
export const HARD_EFFORT = 7;

export interface NightSignal {
  id: 'hrv' | 'pulse';
  /** 7-day value; absent under 3 nights. */
  v7?: number;
  n7: number;
  range?: { lo: number; hi: number; mid: number };
  /** Nights in the baseline (14 needed). */
  nBase: number;
  provisional: boolean;
  state: 'none' | 'building' | 'under' | 'inside' | 'over';
  /** Worse than your range: HRV under it; resting pulse over it on the 7 days and the last two nights. */
  worse: boolean;
  /** Resting pulse over its range on the 7 days, not yet two nights running. */
  watch: boolean;
  /** At or better than your middle value (HRV at or above, pulse at or below). */
  better: boolean;
  /** 7-day values for the last 28 mornings, oldest first (charts and lines). */
  trend: { date: string; v: number }[];
  /** Single nights of the last 28 days, oldest first. */
  nights: { date: string; v: number }[];
}

export interface CheckinSignal {
  /** This morning's composite, 1–5 with higher better; absent without a check-in. */
  today?: number;
  items: { id: CheckItem; v: number; usual: number | null }[];
  usual: number | null;
  spread: number | null;
  /** Days with a check-in in the 28 before. */
  days: number;
  state: 'none' | 'building' | 'below' | 'soft' | 'usual' | 'above';
  worse: boolean;
  better: boolean;
  /** The item furthest below its own usual (energy when none is). */
  lead?: { id: CheckItem; v: number; usual: number | null };
}

export interface EffortSignal {
  /** The hardest rating yesterday and the day before; null for a day without one. */
  last2: [number | null, number | null];
  usual: number | null;
  days: number;
  state: 'none' | 'high' | 'usual';
  worse: boolean;
  better: boolean;
}

export interface SleepSignal {
  v7?: number;
  usual?: number;
  n7: number;
  trend: { date: string; v: number }[];
}

export interface Briefing {
  day: string;
  status: DayStatus | null;
  checkedIn: boolean;
  /** A symptom that needs a person: the briefing is paused. */
  pause: SymptomLevel | null;
  unwell: SymptomLevel | null;
  /** The first active guardrail's id; any guardrail rules Primed out (build C, 1.10.0-alpha.38). */
  guardrail: GuardId | null;
  /** Every active guardrail, most important first; Today shows one a morning (src/today/guard-budget.ts). */
  guards: Guard[];
  /** The two signals that agree, for Recover. */
  reasons: SignalId[];
  /** One soft signal, for Steady. */
  note: 'checkin' | 'hrv' | 'effort' | 'pulse' | null;
  hrv: NightSignal;
  pulse: NightSignal;
  sleep: SleepSignal;
  checkin: CheckinSignal;
  effort: EffortSignal;
  /** A range still resting on under 28 nights. */
  provisional: boolean;
  /** HRV or resting pulse exist at all (a watch). */
  watch: boolean;
}

export type GuardId = 'unwell' | 'norest' | 'hard2' | 'load' | 'long' | 'sleep' | 'hr2' | 'caffeine' | 'travel';

/** A guardrail (design Phase 6, "Guardrails, staff cards and red flags"): amber, one a morning, context and never a forecast. */
export interface Guard {
  id: GuardId;
  /** "Guardrail · load". */
  label: string;
  /** The card's sentence, from the design's bank. */
  text: string;
  /** In your numbers. */
  detail: string;
  /** How far over: a repeat shows again within 72 hours only when this grows. */
  value: number;
}

export interface StatusInput {
  day: string;
  hrv: readonly Row[];
  pulse: readonly Row[];
  sleep: readonly Row[];
  /** Rows of energy, soreness, joints and stress (only the ones you typed count). */
  checkin: readonly (Row & { metric: string })[];
  /** Rated workouts: the day and the rating (yours, else Polar Flow's). */
  efforts: readonly { day: string; rpe: number; load?: number }[];
  unwell?: boolean;
  symptoms?: readonly string[];
  /** Workouts from the watch or an export (not the recovery sessions you log yourself), for the guardrails. */
  sessions?: readonly { start: string; durationMin?: number }[];
  /** Under 18: the sleep guardrail starts under 8 hours, not 7. */
  under18?: boolean;
  /** Time zones crossed, from the check-in (1.10.0-alpha.40). */
  travel?: readonly Travel[];
}

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
};
const sdOf = (xs: number[]) => {
  const m = xs.reduce((a, b) => a + b, 0) / xs.length;
  return Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / Math.max(xs.length - 1, 1));
};

function night(id: 'hrv' | 'pulse', rows: readonly Row[], day: string): NightSignal {
  const log = id === 'hrv';
  const days = dayValues(oneSource(rows.filter((r) => r.date.slice(0, 10) <= day), day));
  const a = avg7(days, day, log);
  const r = usualRange(days, day, log);
  const trend: NightSignal['trend'] = [];
  for (let i = 27; i >= 0; i--) {
    const d = shift(day, -i);
    const x = avg7(days, d, log);
    if (x) trend.push({ date: d, v: x.v });
  }
  const nights = [...days].filter(([d]) => d > shift(day, -28) && d <= day).sort((p, q) => (p[0] < q[0] ? -1 : 1)).map(([date, v]) => ({ date, v }));
  const s: NightSignal = { id, n7: a?.n ?? 0, nBase: r?.n ?? baselineNights(days, day), provisional: !!r?.provisional, state: 'none', worse: false, watch: false, better: false, trend, nights };
  if (a) s.v7 = a.v;
  if (!a) return s;
  if (!r) return { ...s, state: 'building' };
  s.range = { lo: r.lo, hi: r.hi, mid: r.mid };
  s.state = a.v < r.lo ? 'under' : a.v > r.hi ? 'over' : 'inside';
  if (log) {
    s.worse = s.state === 'under';
    s.better = a.v >= r.mid;
  } else {
    const last2 = [days.get(day), days.get(shift(day, -1))];
    s.worse = s.state === 'over' && last2.every((x) => x !== undefined && x > r.hi);
    s.watch = s.state === 'over' && !s.worse;
    s.better = a.v <= r.mid;
  }
  return s;
}

function checkin(rows: StatusInput['checkin'], day: string): CheckinSignal {
  const mine = rows.filter((r) => r.source === 'self' && CHECK_ITEMS.includes(r.metric as CheckItem));
  const byItem = new Map(CHECK_ITEMS.map((id) => [id, dayValues(mine.filter((r) => r.metric === id))]));
  const composite = (d: string): number | null => {
    const xs = CHECK_ITEMS.flatMap((id) => {
      const v = byItem.get(id)!.get(d);
      return v === undefined ? [] : [good(id, v)];
    });
    return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null;
  };
  const from = shift(day, -CHECK_DAYS);
  const past: number[] = [];
  for (let d = from; d < day; d = shift(d, 1)) {
    const c = composite(d);
    if (c !== null) past.push(c);
  }
  const itemUsual = (id: CheckItem): number | null => {
    const xs = [...byItem.get(id)!].filter(([d]) => d >= from && d < day).map(([, v]) => v);
    return xs.length >= CHECK_MIN ? median(xs) : null;
  };
  const items = CHECK_ITEMS.flatMap((id) => {
    const v = byItem.get(id)!.get(day);
    return v === undefined ? [] : [{ id, v, usual: itemUsual(id) }];
  });
  const today = composite(day);
  const usual = past.length >= CHECK_MIN ? median(past) : null;
  const spread = past.length >= CHECK_MIN ? Math.max(SPREAD_FLOOR, sdOf(past)) : null;
  // The item furthest below its own usual, else energy, else the first.
  const below = items.filter((x) => x.usual !== null && good(x.id, x.v) < good(x.id, x.usual)).sort((p, q) => good(p.id, p.v) - good(p.id, p.usual!) - (good(q.id, q.v) - good(q.id, q.usual!)));
  const lead = below[0] ?? items.find((x) => x.id === 'energy') ?? items[0];
  const s: CheckinSignal = { items, usual, spread, days: past.length, state: 'none', worse: false, better: false, ...(lead ? { lead } : {}) };
  if (today === null) return s;
  s.today = today;
  if (usual === null || spread === null) return { ...s, state: 'building' };
  s.state = today < usual - spread ? 'below' : today < usual ? 'soft' : today > usual + spread ? 'above' : 'usual';
  s.worse = s.state === 'below';
  s.better = today >= usual;
  return s;
}

function effort(efforts: StatusInput['efforts'], day: string): EffortSignal {
  const max = new Map<string, number>();
  for (const e of efforts) if (e.day < day) max.set(e.day, Math.max(max.get(e.day) ?? -1, e.rpe));
  const last2: [number | null, number | null] = [max.get(shift(day, -1)) ?? null, max.get(shift(day, -2)) ?? null];
  const past = [...max].filter(([d]) => d >= shift(day, -CHECK_DAYS)).map(([, v]) => v);
  const usual = past.length >= CHECK_MIN ? median(past) : null;
  if (!past.length) return { last2, usual, days: 0, state: 'none', worse: false, better: false };
  const high = last2.every((x) => x !== null && x >= HARD_EFFORT);
  return { last2, usual, days: past.length, state: high ? 'high' : 'usual', worse: high, better: !(last2[0] !== null && last2[0] >= HARD_EFFORT) };
}

function sleep(rows: readonly Row[], day: string): SleepSignal {
  const days = dayValues(oneSource(rows.filter((r) => r.date.slice(0, 10) <= day), day));
  const a = avg7(days, day, false);
  const end = shift(day, -7);
  const base = [...days].filter(([d]) => d > shift(end, -60) && d <= end).map(([, v]) => v);
  const trend: SleepSignal['trend'] = [];
  for (let i = 6; i >= 0; i--) {
    const d = shift(day, -i);
    const v = days.get(d);
    if (v !== undefined) trend.push({ date: d, v });
  }
  return { n7: a?.n ?? 0, trend, ...(a ? { v7: a.v } : {}), ...(base.length >= 14 ? { usual: median(base) } : {}) };
}

const dayText = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });

/**
 * The guardrails the morning's numbers set off (build C, 1.10.0-alpha.38). Sources: weekly load up over 10%, Gabbett
 * 2016, Impellizzeri 2020; a session over 10% longer than the month's longest, Frandsen 2025 (runners; a design
 * default elsewhere); no rest day in 7 and two hard days, Meeusen 2013 (two hard days: a design default); 7-day sleep
 * under 7 h (8 h under 18), Walsh 2021; night heart rate 3 over its middle two nights running, Alavi 2022, Pietilä
 * 2018; feeling unwell, Schwellnus 2022. Caffeine timing needs the day plan, so Today adds it there.
 */
export function guardsOf(i: StatusInput, parts: { pulse: NightSignal; sleep: SleepSignal; unwell: SymptomLevel | null; pause: SymptomLevel | null }): Guard[] {
  const day = i.day;
  const out: Guard[] = [];
  if (parts.unwell && !parts.pause) out.push({ id: 'unwell', label: 'feeling unwell', text: 'Easy day only.', detail: 'You noted feeling unwell this morning.', value: 1 });
  const sessions = (i.sessions ?? []).filter((x) => x.start.slice(0, 10) < day);
  const trained = new Set(sessions.map((x) => x.start.slice(0, 10)));
  if (sessions.length && [1, 2, 3, 4, 5, 6, 7].every((k) => trained.has(shift(day, -k)))) {
    let k = 8;
    while (k < 90 && trained.has(shift(day, -k))) k++;
    out.push({ id: 'norest', label: 'rest', text: 'Seven days without a break. Today’s top action is rest or an easy day.', detail: k < 90 ? `Last rest day ${dayText(shift(day, -k))}.` : 'No rest day in the workouts on record.', value: k });
  }
  const max = new Map<string, number>();
  for (const e of i.efforts) if (e.day < day) max.set(e.day, Math.max(max.get(e.day) ?? -1, e.rpe));
  const y1 = max.get(shift(day, -1)), y2 = max.get(shift(day, -2));
  if (y1 !== undefined && y2 !== undefined && y1 >= HARD_EFFORT && y2 >= HARD_EFFORT) out.push({ id: 'hard2', label: 'effort', text: 'Two hard days in a row. Make today lighter.', detail: `Efforts ${y2} and ${y1} on the last two days.`, value: y1 + y2 });
  // Load: Monday to today against all of last week, from rated workouts (effort × minutes).
  const t = new Date(`${day}T12:00:00Z`);
  t.setUTCDate(t.getUTCDate() - ((t.getUTCDay() + 6) % 7));
  const mon = t.toISOString().slice(0, 10);
  const sum = (from: string, to: string) => i.efforts.filter((e) => e.load !== undefined && e.day >= from && e.day <= to).reduce((a, e) => a + e.load!, 0);
  const thisWeek = sum(mon, day), lastWeek = sum(shift(mon, -7), shift(mon, -1));
  if (lastWeek > 0 && thisWeek > lastWeek * 1.1) out.push({ id: 'load', label: 'load', text: 'This week’s load is well above last week’s. Keep tomorrow steady.', detail: `Your load: ${Math.round(thisWeek).toLocaleString()} this week, ${Math.round(lastWeek).toLocaleString()} last week (effort × minutes).`, value: thisWeek / lastWeek });
  // A session over 10% longer than the longest of the 30 days before it, yesterday or the day before.
  for (const x of sessions.filter((s) => s.start.slice(0, 10) >= shift(day, -2) && s.durationMin)) {
    const d = x.start.slice(0, 10);
    const before = sessions.filter((s) => s.durationMin && s.start.slice(0, 10) < d && s.start.slice(0, 10) >= shift(d, -30)).map((s) => s.durationMin!);
    const longest = before.length >= 3 ? Math.max(...before) : 0;
    if (longest && x.durationMin! > longest * 1.1 && !out.some((g) => g.id === 'long')) out.push({ id: 'long', label: 'a long session', text: 'Longer than any session this month. Build up in steps.', detail: `${Math.round(x.durationMin!)} min on ${dayText(d)}; your longest in the 30 days before: ${Math.round(longest)} min.`, value: x.durationMin! / longest });
  }
  const floor = i.under18 ? 8 : 7;
  if (parts.sleep.v7 !== undefined && parts.sleep.v7 < floor * 3600) out.push({ id: 'sleep', label: 'sleep', text: 'Your week’s sleep is below your range. Sleep is today’s first action.', detail: `7-day sleep ${hm(parts.sleep.v7)}, under ${floor} h.`, value: floor * 3600 - parts.sleep.v7 });
  const p = parts.pulse;
  const n0 = p.nights.find((x) => x.date === day)?.v, n1 = p.nights.find((x) => x.date === shift(day, -1))?.v;
  if (p.range && n0 !== undefined && n1 !== undefined && n0 >= p.range.mid + 3 && n1 >= p.range.mid + 3)
    out.push({ id: 'hr2', label: 'night heart rate', text: 'Night heart rate up two nights running; travel or stress can do this. How do you feel?', detail: `${Math.round(n1)} and ${Math.round(n0)} bpm; your middle value is ${Math.round(p.range.mid)}.`, value: (n0 + n1) / 2 - p.range.mid });
  // Travel: 3 time zones or more, a day per zone eastward and half a day westward (Janse van Rensburg 2021).
  const tr = travelOn(i.travel ?? [], day);
  if (tr) out.push({ id: 'travel', label: 'travel', text: 'About a day per zone eastward, half a day westward; keep training moderate.', detail: `${tr.t.zones} time zones ${tr.t.east ? 'east' : 'west'} on ${dayText(tr.t.day)}: ${tr.left} more day${tr.left === 1 ? '' : 's'} to adjust.`, value: tr.t.zones });
  return out;
}

/** This morning's briefing. */
export function briefing(i: StatusInput): Briefing {
  const day = i.day;
  const hrv = night('hrv', i.hrv, day);
  const pulse = night('pulse', i.pulse, day);
  const ch = checkin(i.checkin, day);
  const ef = effort(i.efforts, day);
  const joints = i.checkin.filter((r) => r.metric === 'joints' && r.date.slice(0, 10) === day && r.source === 'self').sort((a, b) => (b.id ?? 0) - (a.id ?? 0))[0]?.value;
  const level = levelOf(i.unwell, withJoints(i.symptoms ? [...i.symptoms] : [], joints));
  const pause = level && TALK_LEVELS.includes(level) ? level : null;
  const unwell = level;
  const sleepSig = sleep(i.sleep, day);
  const guards = guardsOf(i, { pulse, sleep: sleepSig, unwell: level, pause });
  const guardrail = guards[0]?.id ?? null;
  // The check-in is done once this morning's feelings or "Feeling unwell?" are saved; watch numbers alone are not.
  const checkedIn = ch.today !== undefined || i.unwell !== undefined;
  const base: Briefing = {
    day, status: null, checkedIn, pause, unwell, guardrail, guards, reasons: [], note: null,
    hrv, pulse, sleep: sleepSig, checkin: ch, effort: ef,
    provisional: [hrv, pulse].some((s) => s.range && s.provisional),
    watch: hrv.nights.length + pulse.nights.length > 0 || hrv.nBase + pulse.nBase > 0
  };
  if (pause || !checkedIn) return base;
  let reasons: SignalId[] = [];
  if (hrv.worse && ch.worse) reasons = ['hrv', 'checkin'];
  else if (ef.worse && ch.worse) reasons = ['effort', 'checkin'];
  else if (unwell && pulse.worse) reasons = ['unwell', 'pulse'];
  if (reasons.length) return { ...base, status: 'recover', reasons };
  const readable = [hrv, pulse].filter((s) => s.range && s.v7 !== undefined).map((s) => s.better);
  if (ef.state !== 'none') readable.push(ef.better);
  const comparable = ch.state !== 'none' && ch.state !== 'building';
  if (!guardrail && comparable && ch.better && readable.length >= 1 && readable.every(Boolean)) return { ...base, status: 'primed' };
  const note = ch.worse ? 'checkin' : hrv.worse ? 'hrv' : ef.worse ? 'effort' : pulse.worse || pulse.watch ? 'pulse' : ch.state === 'soft' ? 'checkin' : null;
  return { ...base, status: 'steady', note };
}

// ---------------------------------------------------------------- words (a checked bank of templates, no free text)

const ms = (v: number) => `${Math.round(v)} ms`;
const bpm = (v: number) => String(Math.round(v));
const range = rangeText;
export const hm = (secs: number) => {
  const t = Math.round(secs / 60);
  return `${Math.floor(t / 60)} h ${String(t % 60).padStart(2, '0')}`;
};
const usualOf = (x: { usual: number | null }) => (x.usual === null ? '' : String(Math.round(x.usual)));

/** The opening line of the briefing. `sport` words the Primed day for the key session. */
export function leadOf(b: Briefing, sport: boolean): string {
  if (b.pause) return 'Today’s briefing is paused. Talk to someone first.';
  if (!b.status) return 'Your status comes with this morning’s check-in: about 45 seconds.';
  if (b.status === 'recover')
    return b.reasons[0] === 'unwell'
      ? 'A recovery day. Two signals agree: you feel unwell, and your night heart rate is above your usual.'
      : 'A recovery day. Two signals agree: your week has run ahead of your recovery.';
  if (b.status === 'primed')
    return sport ? 'A primed day. Every signal is at or above your usual: the day for the key session.' : 'A primed day. Every signal is at or above your usual: a good day for your harder session.';
  if (b.guardrail === 'unwell') return 'A steady day by your numbers. You feel unwell, so an easy day only.';
  return b.note ? 'A steady day. Train as planned; one soft signal to keep an eye on.' : 'A steady day. Train as planned.';
}

/** The soft signal of a Steady day, in your numbers. */
export function noteOf(b: Briefing): string | null {
  const c = b.checkin;
  switch (b.note) {
    case 'checkin': {
      const l = c.lead;
      if (!l) return null;
      const said = `${ITEM_LABEL[l.id]} ${l.v}${l.usual !== null ? `, your usual is ${usualOf(l)}` : ''}`;
      return c.worse ? `${said}: further from your usual than your normal day-to-day spread. One signal alone is a note, not a change.` : `${said}. One morning like this is normal.`;
    }
    case 'hrv':
      return `7-day HRV ${ms(b.hrv.v7!)}, under your usual ${range(b.hrv.range!)} ms. One signal alone is a note, not a change.`;
    case 'effort':
      return `Efforts ${b.effort.last2[1]} then ${b.effort.last2[0]} on the last two days. One signal alone is a note, not a change.`;
    case 'pulse':
      return b.pulse.watch
        ? `Resting pulse ${bpm(b.pulse.v7!)} over 7 days, above your usual ${range(b.pulse.range!)}. Watched; it counts once it holds 2 nights running.`
        : `Resting pulse above your usual ${range(b.pulse.range!)} two nights running. One signal alone is a note, not a change.`;
    default:
      return null;
  }
}

/** The line under the signals. */
export function footOf(b: Briefing): string {
  const p = b.provisional ? ' · range provisional' : '';
  if (!b.status) return b.pause ? 'Paused · your check-in is saved' : 'Set at the end of the check-in';
  if (b.status === 'recover') return `2 signals agree · 7-day trends${p}`;
  if (b.status === 'primed') return `All signals at or above your usual${p}`;
  if (b.checkin.state === 'building') return `Your usual builds over ${CHECK_MIN} mornings · ${b.checkin.days} so far`;
  if (b.guardrail && !b.note) return `A guardrail holds Primed back · see below${p}`;
  return `${b.note ? '1 soft signal · a note, not a change' : 'No two signals agree'}${p}`;
}

export interface Tile {
  key: string;
  label: string;
  value: string;
  arrow: '↑' | '↓' | '→' | '';
  usual: string;
  /** Counted toward today's status. */
  on: boolean;
}

const arrowNight = (s: NightSignal): Tile['arrow'] => (s.state === 'under' ? '↓' : s.state === 'over' ? '↑' : s.state === 'inside' ? '→' : '');
const nightUsual = (s: NightSignal, unit = '') =>
  s.range ? `Your usual ${range(s.range)}${unit}` : s.v7 === undefined ? 'Needs 3 nights in 7' : `Your range builds · ${Math.min(s.nBase, 14)} of 14 nights`;

/** The four signals on the briefing card: the watch's with a watch, the check-in's and effort's without. */
export function tilesOf(b: Briefing, load?: { thisWeek: number; lastWeek: number }): Tile[] {
  const primed = b.status === 'primed';
  const c = b.checkin;
  const l = c.lead;
  const checkTile: Tile = {
    key: 'checkin',
    label: 'Check-in',
    value: l ? `${ITEM_LABEL[l.id]} ${l.v}` : 'Not yet',
    arrow: !l || l.usual === null ? '' : good(l.id, l.v) < good(l.id, l.usual) ? (l.id === 'energy' ? '↓' : '↑') : good(l.id, l.v) > good(l.id, l.usual) ? (l.id === 'energy' ? '↑' : '↓') : '→',
    usual: c.state === 'none' ? 'This morning' : c.state === 'building' ? `Your usual builds · ${c.days} of 5` : l?.usual != null ? `Your usual ${usualOf(l)}` : 'Your usual',
    on: b.reasons.includes('checkin') || (primed && c.better)
  };
  if (b.watch) {
    const s = b.sleep;
    return [
      { key: 'hrv', label: 'HRV · 7-day', value: b.hrv.v7 !== undefined ? ms(b.hrv.v7) : '–', arrow: arrowNight(b.hrv), usual: nightUsual(b.hrv), on: b.reasons.includes('hrv') || (primed && b.hrv.better) },
      checkTile,
      { key: 'sleep', label: 'Sleep · 7-day', value: s.v7 !== undefined ? hm(s.v7) : '–', arrow: s.v7 === undefined || s.usual === undefined ? '' : s.v7 < s.usual - 900 ? '↓' : s.v7 > s.usual + 900 ? '↑' : '→', usual: s.usual !== undefined ? `Your usual ${hm(s.usual)}` : 'Shown, not counted', on: false },
      { key: 'pulse', label: 'Resting pulse', value: b.pulse.v7 !== undefined ? bpm(b.pulse.v7) : '–', arrow: arrowNight(b.pulse), usual: nightUsual(b.pulse), on: b.reasons.includes('pulse') || (primed && b.pulse.better) }
    ];
  }
  const e = b.effort;
  const stress = c.items.find((x) => x.id === 'stress');
  const pct = load && load.lastWeek > 0 ? Math.round(((load.thisWeek - load.lastWeek) / load.lastWeek) * 100) : null;
  return [
    checkTile,
    { key: 'effort', label: 'Session effort', value: e.state === 'none' ? '–' : e.last2[0] === null ? 'Rest day' : e.state === 'high' ? `${e.last2[1]} then ${e.last2[0]}` : String(e.last2[0]), arrow: e.state === 'high' ? '↑' : e.state === 'none' ? '' : '→', usual: e.usual !== null ? `Your usual ${Math.round(e.usual)}` : 'Rate each workout', on: b.reasons.includes('effort') || (primed && e.better && e.state !== 'none') },
    { key: 'stress', label: 'Stress', value: stress ? `${stress.v} of 5` : '–', arrow: !stress || stress.usual === null ? '' : stress.v > stress.usual ? '↑' : stress.v < stress.usual ? '↓' : '→', usual: stress?.usual != null ? `Your usual ${usualOf(stress)}` : 'In the check-in', on: false },
    { key: 'load', label: 'Load · this week', value: pct === null ? (load ? load.thisWeek.toLocaleString() : '–') : `${pct >= 0 ? '+' : '−'}${Math.abs(pct)}%`, arrow: pct === null ? '' : pct > 10 ? '↑' : pct < -10 ? '↓' : '→', usual: pct === null ? 'Effort × minutes' : 'On last week', on: false }
  ];
}
