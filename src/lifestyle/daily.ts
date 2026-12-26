/**
 * The daily layer (lifestyle phase 4, boards 151–155; 1.10.0-alpha.62): what Today, Plan, Train and Map show of the
 * Playbook for one day. Pure: the Playbook, the pack and the day's clock in, rows out. Rank and grade only, never the
 * leverage number; every text passes appText (no alcohol); a reason from one of your safety answers is never named.
 *
 * The day planner is the only part with no workbook counterpart: which slot an action fills and what waits on a rest
 * day, a Recover morning or a match day are the app's rules (fitsDay in playbook.ts), agreed by Nova on 23 December.
 */
import { fitsDay, type DayFit, type Playbook, type PlayRow } from './playbook';
import type { LifestylePack } from './types';
import { appText, targetText } from './view';

export type SlotKind = 'move' | 'food' | 'sleep';

/** Three for Today's slots by the workbook's domain: Train or Move, Food or Fuel, and sleep or light (board 151). */
const SLOT_OF_DOMAIN: Record<string, SlotKind> = {
  'Physical Activity & Movement': 'move',
  'Nutrition & Diet Quality': 'food',
  'Meal Timing & Fasting': 'food',
  'Restorative Sleep': 'sleep',
  'Circadian & Light Entrainment': 'sleep'
};
/** The caffeine cut-off is about sleep, so it shares the sleep slot. */
const SLOT_OF_ID: Record<string, SlotKind> = { A6: 'sleep' };

export const slotOf = (r: Pick<PlayRow, 'id' | 'domain'>): SlotKind | null => SLOT_OF_ID[r.id] ?? SLOT_OF_DOMAIN[r.domain] ?? null;

/** One Playbook action as Three for Today shows it. */
export interface PlayPick {
  /** "pb-P3": what Done and Not today are saved under. */
  id: string;
  actionId: string;
  slot: SlotKind;
  /** A workout-type action: on a training day it names the session the plan already holds. */
  workout: boolean;
  title: string;
  sub: string;
  why: string;
  /** The line under its title: "Grade B · 9th in your Playbook", with the action's name first when the title is not it. */
  from: string;
  /** Always with the name: "Resistance training · grade A · 1st in your Playbook" (for a session that serves it). */
  named: string;
}

/** The day's clock: the anchors as they apply (measured, else Plan's) and the planned session. */
export interface DayClock {
  bed: string;
  wake: string;
  session?: { time: string; min: number };
}

const toMin = (t: string) => {
  const [h, m] = t.split(':').map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
};
export const clock = (min: number) => {
  const r = ((min % 1440) + 1440) % 1440;
  return `${String(Math.floor(r / 60)).padStart(2, '0')}:${String(r % 60).padStart(2, '0')}`;
};
const before = (t: string, h: number) => clock(toMin(t) - h * 60);

export function ordinal(n: number): string {
  const t = n % 100;
  const s = t >= 11 && t <= 13 ? 'th' : n % 10 === 1 ? 'st' : n % 10 === 2 ? 'nd' : n % 10 === 3 ? 'rd' : 'th';
  return `${n}${s}`;
}

export const fromLine = (r: PlayRow) => `${r.name} · grade ${r.grade ?? '–'} · ${ordinal(r.rank)} in your Playbook`;

/** The first sentence of a target, up to its first semicolon: "At least 25 g/day (EFSA/WHO)". */
export function shortTarget(t: string): string {
  const first = (t.split(/(?<=\.)\s+/)[0] ?? '').split(';')[0]!.trim().replace(/\.$/, '');
  return first;
}

/** "7–8 h/night" → "7 to 8 hours for your age"; otherwise the short target. */
export function sleepHours(target: string): string {
  const m = /(\d+)\s*[–-]\s*(\d+)\s*h/.exec(target);
  return m ? `${m[1]} to ${m[2]} hours for your age` : shortTarget(target);
}

/** The why line: your number, as the Playbook gives it. */
export function whyOf(r: PlayRow): string {
  const you = r.you.replace(/\.$/, '');
  return /^(Your choice|No data)/.test(you) ? `${you}.` : `Your number: ${you}.`;
}

/** An action in the words of the day: clock times for the timed ones, else its name and short target. */
export function dayText(r: PlayRow, c: DayClock): { title: string; sub: string } {
  const target = shortTarget(r.target);
  switch (r.id) {
    case 'S1':
      return { title: `Lights out by ${c.bed}`, sub: `${sleepHours(r.target)}.` };
    case 'S2':
      return { title: `Bed by ${c.bed}, up at ${c.wake}`, sub: 'The same times most nights, within about an hour.' };
    case 'C1':
      return { title: toMin(c.wake) < 600 ? 'Daylight before 10:00' : 'Daylight soon after waking', sub: 'Outdoors or by a window; bright light through the day.' };
    case 'C2':
      return { title: `Lights dim from ${before(c.bed, 3)}, out by ${c.bed}`, sub: 'Dim, warm light for the last 3 hours before bed.' };
    case 'A6':
      return { title: `Last caffeine by ${before(c.bed, 9)}`, sub: `About 9 hours before your ${c.bed} bedtime.` };
    case 'M3':
      return { title: `Finish eating by ${before(c.bed, 2)}`, sub: '2 hours before bed, on most days.' };
    case 'M5':
      return c.session
        ? { title: `Carbohydrate 1 to 4 h before your ${c.session.time} session`, sub: 'Then a meal with carbohydrate and 20 to 40 g protein within about 2 hours.' }
        : { title: r.name, sub: target ? `${target}.` : '' };
    case 'P7':
      return { title: 'A short walk after lunch', sub: 'Even light walking helps, above all after a meal; break up long sitting.' };
    default:
      return { title: r.name, sub: target ? `${target}.` : '' };
  }
}

/**
 * Today's Playbook actions for Three for Today, in rank order, each in its slot: only those that fit today, and
 * never one that asks for a clinician first (board 151; guardrails are applied where the slots are filled).
 */
export function dailyPicks(book: Playbook, fit: DayFit, c: DayClock): PlayPick[] {
  const out: PlayPick[] = [];
  for (const r of book.ranked) {
    const slot = slotOf(r);
    if (!slot || !fitsDay(r, fit)) continue;
    const t = dayText(r, c);
    // When the title is the action's own name, the line under it does not repeat it.
    const from = t.title === r.name ? `Grade ${r.grade ?? '–'} · ${ordinal(r.rank)} in your Playbook` : fromLine(r);
    out.push({ id: `pb-${r.id}`, actionId: r.id, slot, workout: r.fit === 'workout', title: appText(t.title), sub: appText(t.sub), why: whyOf(r), from, named: fromLine(r) });
  }
  return out;
}

// ---------------------------------------------------------------- Plan › Day: timed rules (board 152)

export interface TimedRow {
  key: string;
  time: string;
  icon: 'sunrays' | 'sun' | 'fork' | 'bolt' | 'dumbbell' | 'moon' | 'trophy';
  title: string;
  sub: string;
  /** The workbook's grade for the action, or null for the anchors and the session. */
  grade: string | null;
  actionId: string | null;
  /** "Ask a clinician first", with its reason when it is not from your safety answers. */
  clinician: string | null;
}

export interface TimedInput {
  bed: string;
  wake: string;
  /** Nights the wake time rests on; 0 when it is Plan's. */
  wakeNights: number;
  type: 'training' | 'rest' | 'match';
  session?: { time: string; min: number };
  firstServe?: string;
  /** Plan's lunch, the day's largest meal (Nova, 23 December). */
  lunch: string | null;
  sport: string | null;
}

/**
 * The day's timed rules, from the anchors as they apply (Nova, 23 December): daylight early, a walk after lunch
 * (the day's largest meal), the caffeine cut-off 9 h before bed (Gardiner 2023), carbohydrate 1 to 4 h before a
 * session and carbohydrate with 20 to 40 g protein after it (ACSM/AND/DC 2016), lights dim 3 h before bed, finish
 * eating 2 h before bed, lights out. An action left out for you drops its row; one that asks for a clinician first
 * keeps it, marked. The workbook gives no minutes for the walk or the light, so none are shown.
 */
export function timedRules(pack: LifestylePack, book: Playbook, d: TimedInput): TimedRow[] {
  const row = (id: string) => book.ranked.find((x) => x.id === id);
  const grade = (id: string) => pack.actions.find((a) => a.id === id)?.grade ?? null;
  const rows: { at: number; r: TimedRow }[] = [];
  const add = (key: string, time: string, icon: TimedRow['icon'], title: string, sub: string, actionId: string | null) => {
    if (actionId && book.blocked[actionId]) return;
    const pr = actionId ? row(actionId) : undefined;
    rows.push({
      at: toMin(time),
      r: { key, time, icon, title: appText(title), sub: appText(sub), grade: actionId ? grade(actionId) : null, actionId, clinician: pr?.clinician ? (pr.clinicianText ? `Ask a clinician first. ${pr.clinicianText}` : 'Ask a clinician first: your safety check calls for it.') : null }
    });
  };
  add('wake', d.wake, 'sunrays', 'Wake', d.wakeNights ? `Your median wake time, ${d.wakeNights} nights` : 'Plan’s wake time', null);
  add('light', d.wake, 'sun', toMin(d.wake) < 600 ? 'Daylight early, before 10:00' : 'Daylight soon after waking', 'Outdoors or by a window; bright light through the day', 'C1');
  if (d.lunch) add('lunch', d.lunch, 'fork', 'Lunch, the day’s largest meal, then a short walk', 'Even light walking helps, above all in the hours after a meal', 'P7');
  add('caffeine', before(d.bed, 9), 'bolt', 'Last caffeine', '9 h before bed', 'A6');
  if (d.type === 'training' && d.session) {
    const s = toMin(d.session.time);
    add('pre', clock(Math.max(s - 120, toMin(d.wake))), 'fork', 'Carbohydrate 1 to 4 h before', 'A fist of rice or pasta, or two slices of bread', 'M5');
    add('session', d.session.time, 'dumbbell', `${d.sport ?? 'Session'}, ${d.session.min} min`, 'Your session from Plan', null);
    add('post', clock(s + d.session.min), 'fork', 'A meal with carbohydrate and 20 to 40 g protein', 'Within about 2 hours of the session', 'M5');
  }
  if (d.type === 'match' && d.firstServe) add('match', d.firstServe, 'trophy', `Match: first serve ${d.firstServe}`, 'Plan’s match-day timings apply', null);
  add('dim', before(d.bed, 3), 'moon', 'Lights dim', '3 h before bed; a low, warm night light for the way to the toilet', 'C2');
  add('eat', before(d.bed, 2), 'fork', 'Finish eating', '2 h before bed, on most days', 'M3');
  const s1 = row('S1')?.target ?? targetText(pack.actions.find((a) => a.id === 'S1')?.targets[0]);
  add('bed', d.bed, 'moon', 'Lights out', sleepHours(s1), 'S1');
  // The day runs from waking: a bedtime after midnight sorts last.
  const w = toMin(d.wake);
  return rows.map((x, i) => ({ ...x, i, k: (x.at - w + 1440) % 1440 })).sort((a, b) => a.k - b.k || a.i - b.i).map((x) => x.r);
}

// ---------------------------------------------------------------- Map › a category (board 154)

export interface CategoryAction {
  actionId: string;
  name: string;
  /** The category's own evidence letter: "A". */
  grade: string;
  /** "large effect", "medium effect" or "small effect", with "mixed results" for ±. */
  effect: string;
  rank: number | null;
  note: string | null;
}

const SIZE: Record<string, string> = { L: 'large effect', M: 'medium effect', S: 'small effect' };

/**
 * The workbook's three lifestyle actions for a category (its "Top lifestyle actions" lines), with the category's
 * grade and effect size, your rank, and whether it is adapted or asks for a clinician first. Null when the workbook
 * finds no tested lifestyle benefit for it.
 */
export function categoryThree(pack: LifestylePack, book: Playbook, catId: number): CategoryAction[] | null {
  const lines = book.categoryTop[String(catId)] ?? [];
  if (!lines.length || lines[0] === 'No tested lifestyle benefit') return null;
  const out: CategoryAction[] = [];
  for (const l of lines) {
    const m = /^(.*) \[([A-D])([+±−-]?)\s*([LMS]?)\](?: \((adapted|ask a clinician first)\))?$/.exec(l);
    if (!m) continue;
    const a = pack.actions.find((x) => x.name === m[1]);
    if (!a) continue;
    const pr = book.ranked.find((x) => x.id === a.id);
    const effect = [SIZE[m[4] ?? ''], m[3] === '±' ? 'mixed results' : null].filter(Boolean).join(', ');
    const note = m[5] === 'ask a clinician first' ? 'ask a clinician first' : m[5] === 'adapted' ? (pr?.adaptText ? `adapted: ${pr.adaptText}` : 'adapted') : null;
    out.push({ actionId: a.id, name: a.name, grade: m[2]!, effect, rank: pr?.rank ?? null, note });
  }
  return out;
}

// ---------------------------------------------------------------- Train › Recovery (board 153)

/** Train's recovery presets and the workbook action each one is (contrast is both). */
export const RECOVERY_ACTIONS: Record<string, string[]> = { sauna: ['T1'], cold: ['T2'], contrast: ['T1', 'T2'], altitude: ['T3'] };

export interface RecoveryEvidence {
  actionId: string;
  name: string;
  grade: string | null;
  sources: number | null;
  verdict: string | null;
  /** The trials' dose, from the workbook's adult target ("In the trials: …"). */
  dose: string | null;
  /** The first line of the workbook's safety text. */
  care: string | null;
  gate: { kind: 'block' | 'clinician' | 'adapt'; text: string } | null;
}

export function recoveryEvidence(pack: LifestylePack, book: Playbook, actionId: string): RecoveryEvidence | null {
  const a = pack.actions.find((x) => x.id === actionId);
  if (!a) return null;
  const pr = book.ranked.find((x) => x.id === actionId);
  const trials = /In the trials:\s*(.*)$/.exec(a.targets[0] ?? '');
  const care = appText(a.safety).split(/(?<=\.)\s+/)[0] ?? '';
  const gate: RecoveryEvidence['gate'] = book.blocked[actionId]
    ? { kind: 'block', text: book.blocked[actionId]! }
    : pr?.clinician
      ? { kind: 'clinician', text: pr.clinicianText ?? 'Your safety check calls for it.' }
      : pr?.adapted
        ? { kind: 'adapt', text: pr.adaptText ?? 'Adapted after your safety check.' }
        : null;
  return {
    actionId,
    name: a.name,
    grade: a.grade,
    sources: a.sources,
    verdict: a.verdict,
    dose: trials ? targetText(trials[1]) || null : null,
    care: care || null,
    gate
  };
}
