import type { DataPack, Ingredient } from '../data/pack-types';
import type { DashSlot, DashSlotKind } from '../legacy/dayplan';
import { formatDose, passesGate, type ActiveItem } from '../stack/active';
import { CAFFEINE_ADVICE, caffeineFlag } from './caffeine';
import type { WindowId } from '../stack/windows';
import { fromMin, type DayType } from '../train/plan';
import { playLines, proteinDay, proteinMeal, REHYDRATE_LINE, SESSION_LINES } from './food';

/**
 * Today's plan by day type: dose windows timed from your day (wake, bedtime, the session or
 * the first serve), with v08's timing rules per day type, your own per-day-type choices, and
 * (optionally) the items of your imported dashboard that your stack does not cover.
 *
 * Pure: the screens load the settings and pass them in.
 */

export type SlotId = 'wake' | 'breakfast' | 'lunch' | 'preload' | 'pre' | 'session' | 'post' | 'afternoon' | 'dinner' | 'winddown' | 'prematch' | 'final' | 'warmup' | 'play' | 'recovery';

export interface DayAnchors {
  wake: string;
  bed: string;
}
export interface SessionTime {
  time: string;
  min: number;
}
/** Optional rest-day eating window (the dashboard's 16–18 h fast). */
export interface FastWindow {
  on: boolean;
  breakFast: string;
  lastMeal: string;
}
/** Your choices per day type: a slot for an ingredient, or off. */
export type DayOverrides = Record<string, SlotId | 'off'>;

export const DEFAULT_ANCHORS: DayAnchors = { wake: '06:30', bed: '22:30' };
export const DEFAULT_SESSION: SessionTime = { time: '17:30', min: 90 };
export const DEFAULT_FAST: FastWindow = { on: false, breakFast: '11:00', lastMeal: '18:00' };

/** Windows closer than this merge into one. */
export const MERGE_MIN = 45;
/** v08 caffeine timing: none within 8 h of bedtime. */
export const CAFFEINE_GAP_MIN = 8 * 60;

const IDS = { betaAlanine: 'I02', beetroot: 'I10', caffeine: 'I69' } as const;
/** v08 timing "away from training": ALA, NAC. */
const AWAY_FROM_TRAINING = new Set(['I20', 'I21']);

export const SLOT_LABEL: Record<SlotId, string> = {
  wake: 'On waking',
  breakfast: 'Breakfast',
  lunch: 'Lunch',
  preload: 'Pre-load',
  pre: 'Pre-session',
  session: 'Session',
  post: 'Recovery meal',
  afternoon: 'Afternoon',
  dinner: 'Dinner',
  winddown: 'Wind-down',
  prematch: 'Pre-match meal',
  final: 'Final hour',
  warmup: 'Warm-up and weigh-in',
  play: 'Between matches',
  recovery: 'Recovery'
};

/** The windows you can choose for an item on each day type (Stack › Timing). */
export const DAY_SLOTS: Record<DayType, SlotId[]> = {
  training: ['wake', 'breakfast', 'lunch', 'preload', 'pre', 'post', 'dinner', 'winddown'],
  match: ['wake', 'breakfast', 'prematch', 'final', 'post', 'dinner', 'winddown'],
  rest: ['wake', 'breakfast', 'lunch', 'dinner', 'winddown']
};

export interface PlanEntry {
  kind: 'stack' | 'dash';
  /** Ingredient id for stack items, "dash:<key>" for dashboard items: the key ticks are saved under. */
  id: string;
  name: string;
  dose: string;
  doseG?: number;
  why: string;
  grade?: string;
  /** Dashboard items: where the item stands against v08. */
  tag?: string;
  optional?: boolean;
  /** Caffeine closer to bed than the sleep studies' rule: flagged (1.10.0-alpha.40). */
  flag?: boolean;
}

export interface PlanWindow {
  id: SlotId;
  label: string;
  /** Minutes from midnight, or null for a window tied to an event (after the last match). */
  at: number | null;
  time: string;
  rel: string;
  activity: boolean;
  entries: PlanEntry[];
  food: string[];
  /** Your usual meal for this window: your note, else the dashboard's. */
  meal: string;
  mealFrom: 'you' | 'dashboard' | null;
  note: string;
  merged: SlotId[];
}

export interface PlanSkip {
  id: string;
  name: string;
  why: string;
}

export interface DayPlan {
  type: DayType;
  title: string;
  chips: string[];
  windows: PlanWindow[];
  skipped: PlanSkip[];
  moved: string[];
  /** Dashboard items your stack already covers (left out to avoid doubling). */
  covered: number;
  /** Where each stack item went before windows merged (its first share), or off. */
  placed: Record<string, SlotId | 'off'>;
  caffeineUntil: string | null;
}

export interface PlanInput {
  type: DayType;
  anchors: DayAnchors;
  session?: SessionTime;
  firstServe?: string;
  fast?: FastWindow;
  active: ActiveItem[];
  pack: Pick<DataPack, 'ingredients'>;
  overrides?: DayOverrides;
  dash?: DashSlot[] | null;
  meals?: Partial<Record<SlotId, string>>;
  weightKg: number | null;
  recoveryCount?: number;
}

export const toMin = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
};

const shortName = (i: Pick<Ingredient, 'name'>) => i.name.replace(/\s*\(.*\)$/, '');

interface Frame {
  id: SlotId;
  at: number | null;
  sort: number;
  rel: string;
  activity?: boolean;
  label?: string;
}

/** The day's windows before items are placed. */
function frames(p: PlanInput): { list: Frame[]; S: number; end: number } {
  const W = toMin(p.anchors.wake);
  const B = toMin(p.anchors.bed);
  const wd = B - 45;
  const f = (id: SlotId, at: number | null, rel = '', extra: Partial<Frame> = {}): Frame => ({ id, at, sort: at ?? 0, rel, ...extra });
  if (p.type === 'training') {
    const s = p.session ?? DEFAULT_SESSION;
    const S = toMin(s.time);
    const D = s.min;
    const post = S + D + 15;
    const list = [
      f('wake', W),
      f('breakfast', W + 60),
      f('lunch', 750),
      f('preload', Math.max(W, S - 150), 'S − 2.5 h'),
      f('pre', Math.max(W, S - 60), 'S − 60 min'),
      f('session', S, `${D} min`, { activity: true }),
      f('post', post, '≤ 45 min'),
      f('dinner', 1170),
      f('winddown', wd)
    ];
    // A meal that falls in the hour before or during the session moves to the recovery meal.
    for (const x of list) if ((x.id === 'breakfast' || x.id === 'lunch' || x.id === 'dinner') && x.at! >= S - 60 && x.at! < S + D) x.at = x.sort = post;
    if (post + 240 <= wd - 30) list.push(f('afternoon', post + 240, '4 h after'));
    return { list, S, end: S + D };
  }
  if (p.type === 'match') {
    const T = toMin(p.firstServe ?? '10:00');
    const breakfast = Math.max(W + 15, Math.min(W + 60, T - 240));
    const list = [
      f('wake', W),
      f('breakfast', breakfast),
      ...(750 <= T - 240 ? [f('lunch', 750)] : []),
      f('prematch', Math.max(W, T - 180), 'T − 3 h'),
      f('final', T - 60, 'T − 60 min'),
      f('warmup', T - 25, 'T − 25 min', { activity: true }),
      f('play', T, 'first serve', { activity: true }),
      { ...f('post', null, 'last match'), sort: T + 1, label: 'Post-match recovery' },
      f('dinner', Math.min(Math.max(1170, T + 180), wd - 60)),
      f('winddown', wd)
    ];
    return { list, S: T, end: T + 240 };
  }
  const fast = p.fast?.on ? p.fast : null;
  const bf = fast ? toMin(fast.breakFast) : W + 60;
  const lm = fast ? toMin(fast.lastMeal) : 1140;
  const lunch = fast ? Math.round((bf + lm) / 2 / 30) * 30 : 780;
  const list = [
    f('wake', W),
    { ...f('breakfast', bf, fast ? 'ends the fast' : ''), ...(fast ? { label: 'Break-fast' } : {}) },
    f('lunch', lunch),
    ...((p.recoveryCount ?? 0) > 0 ? [f('recovery', 900, 'any time', { activity: true })] : []),
    { ...f('dinner', lm, fast ? 'starts the fast' : ''), ...(fast ? { label: 'Last meal' } : {}) },
    f('winddown', wd)
  ];
  return { list, S: -1, end: -1 };
}

/** Where a v08 window goes on this day type, for an ingredient; "off" with a reason, or a slot. */
function mapStack(type: DayType, base: WindowId, id: string, hasLunch: boolean): SlotId | { off: string } {
  if (type === 'training') return base === 'pre' ? (id === IDS.beetroot ? 'preload' : 'pre') : base;
  if (type === 'match') {
    if (base === 'pre') return id === IDS.beetroot ? 'prematch' : 'final';
    if (base === 'lunch' && !hasLunch) return id === IDS.betaAlanine ? 'post' : 'dinner';
    return base;
  }
  if (base === 'pre') {
    if (id === IDS.caffeine) return { off: 'Timed for play: no session or match today.' };
    if (id === IDS.beetroot) return { off: 'The data pack times it 2–3 h before training; it stays off on rest days. Change that in Stack › Timing.' };
    return 'lunch';
  }
  if (base === 'post') return 'lunch';
  return base;
}

function mapDash(type: DayType, kind: DashSlotKind, has: (s: SlotId) => boolean): SlotId {
  if (type === 'training') {
    const m: Record<DashSlotKind, SlotId> = { wake: 'wake', breakfast: 'breakfast', pre: 'pre', final: 'pre', activity: 'session', post: 'post', afternoon: 'afternoon', lunch: 'lunch', dinner: 'dinner', winddown: 'winddown' };
    const s = m[kind];
    return s === 'afternoon' && !has('afternoon') ? 'lunch' : s;
  }
  if (type === 'match') {
    const m: Record<DashSlotKind, SlotId> = { wake: 'wake', breakfast: 'breakfast', pre: 'prematch', final: 'final', activity: 'play', post: 'post', afternoon: 'dinner', lunch: has('lunch') ? 'lunch' : 'dinner', dinner: 'dinner', winddown: 'winddown' };
    return m[kind];
  }
  const m: Record<DashSlotKind, SlotId> = { wake: 'wake', breakfast: 'breakfast', pre: 'lunch', final: 'lunch', activity: 'lunch', post: 'lunch', afternoon: 'lunch', lunch: 'lunch', dinner: 'dinner', winddown: 'winddown' };
  return m[kind];
}

function mergedLabel(a: Frame & { label: string }, b: Frame & { label: string }): string {
  const pair = `${a.id}+${b.id}`;
  if (pair === 'post+dinner' || pair === 'dinner+post') return 'Recovery dinner';
  if (pair === 'breakfast+prematch') return 'Breakfast, pre-match';
  if (pair === 'lunch+preload') return 'Lunch and pre-load';
  if (pair === 'preload+pre') return 'Pre-session';
  return `${a.label} and ${b.label.toLowerCase()}`;
}

export function dashTag(ing: Ingredient | undefined, gatedOut: boolean): string {
  if (!ing) return 'Dashboard · not in the data pack';
  if (gatedOut) return `Dashboard · ${ing.grade ? `grade ${ing.grade}` : 'no grade'} · held out by the NSF gate`;
  return `Dashboard · ${ing.grade ? `grade ${ing.grade}` : 'no grade'} · not in your stack`;
}

export function buildDayPlan(p: PlanInput): DayPlan {
  const { list, S, end } = frames(p);
  const B = toMin(p.anchors.bed);
  const caffeineCut = B - CAFFEINE_GAP_MIN;
  const kg = p.weightKg;
  const has = (s: SlotId) => list.some((f) => f.id === s);
  const at = (s: SlotId) => list.find((f) => f.id === s)?.at ?? null;
  const slots = new Map<SlotId, PlanEntry[]>(list.map((f) => [f.id, []]));
  const skipped: PlanSkip[] = [];
  const moved: string[] = [];
  const placed: Record<string, SlotId | 'off'> = {};
  const add = (s: SlotId, e: PlanEntry) => {
    const target = slots.has(s) ? s : 'breakfast';
    const l = slots.get(target)!;
    const same = l.find((x) => x.id === e.id);
    if (same && same.doseG !== undefined && e.doseG !== undefined) {
      same.doseG += e.doseG;
      same.dose = formatDose(same.doseG);
    } else if (!same) l.push(e);
  };
  const nearPlay = (t: number | null) => p.type !== 'rest' && t !== null && t >= S - 120 && t <= end + 120;
  const caffeineSkip = (t: number | null): string | null =>
    t !== null && t > caffeineCut ? `${fromMin(t)} is within 8 h of your ${p.anchors.bed} bedtime (the data pack: none within 8 h of bedtime; the sleep studies point to about 9 h).` : null;

  // Stack items.
  const matchLunchMoves: string[] = [];
  for (const item of p.active) {
    const id = item.ingredient.id;
    const name = shortName(item.ingredient);
    const over = p.overrides?.[id];
    for (const share of item.windows) {
      const base: SlotId | { off: string } = over === 'off' ? { off: `Off on ${p.type} days in Stack › Timing.` } : over && has(over) ? over : mapStack(p.type, share.window, id, has('lunch'));
      const doseG = item.doseG * share.share;
      if (typeof base !== 'string') {
        if (!skipped.some((s) => s.id === id)) skipped.push({ id, name: `${name} ${formatDose(item.doseG)}`, why: base.off });
        placed[id] ??= 'off';
        continue;
      }
      let slot = base;
      let why = item.ingredient.timing ?? '';
      if (id === IDS.caffeine) {
        const off = caffeineSkip(at(slot));
        if (off) {
          skipped.push({ id, name: `${name} ${formatDose(item.doseG)}`, why: off });
          placed[id] ??= 'off';
          continue;
        }
      }
      if (!over && AWAY_FROM_TRAINING.has(id) && nearPlay(at(slot))) {
        const wdAt = at('winddown')!;
        slot = wdAt > end + 120 ? 'winddown' : 'breakfast';
        why = `${item.ingredient.timing ?? 'Away from training'}: moved to ${SLOT_LABEL[slot].toLowerCase()}`;
        moved.push(`${name} moves to ${SLOT_LABEL[slot].toLowerCase()}, away from ${p.type === 'match' ? 'play' : 'the session'} (data pack timing).`);
      }
      if (p.type === 'match' && share.window === 'lunch' && !has('lunch') && !over) {
        why = `Moved from lunch${item.ingredient.timing ? `. ${item.ingredient.timing}` : ''}`;
        matchLunchMoves.push(`${name} to ${slot === 'post' ? 'post-match' : 'dinner'}`);
      }
      // Caffeine between the pack's 8 h and the sleep studies' 9 h: kept, flagged as on Today.
      const t = at(slot);
      const flag = id === IDS.caffeine && t !== null ? caffeineFlag(name, formatDose(doseG), fromMin(t), p.anchors.bed) : null;
      if (flag) why = `${flag.detail} ${CAFFEINE_ADVICE}`;
      placed[id] ??= slots.has(slot) ? slot : 'breakfast';
      add(slot, { kind: 'stack', id, name, dose: formatDose(doseG), doseG, why, ...(flag ? { flag: true } : {}), ...(item.ingredient.grade ? { grade: item.ingredient.grade } : {}) });
    }
  }
  if (matchLunchMoves.length) moved.unshift(`No lunch window before a ${p.firstServe} first serve: ${matchLunchMoves.join(', ')}.`);

  // Dashboard items your stack does not cover.
  const activeIds = new Set(p.active.map((a) => a.ingredient.id));
  const meals = new Map<SlotId, string>();
  let covered = 0;
  for (const ds of p.dash ?? []) {
    const slot = mapDash(p.type, ds.kind, has);
    // The usual meal travels only with its own slot (not, say, the afternoon meal moved to lunch).
    const natural = ds.kind === slot || (ds.kind === 'pre' && (slot === 'pre' || slot === 'prematch'));
    if (ds.meal && natural && !meals.has(slot)) meals.set(slot, ds.meal);
    if (p.type === 'training' && ds.kind === 'afternoon' && slot === 'lunch' && ds.items.some((i) => !i.ingredientId || !activeIds.has(i.ingredientId)))
      if (!moved.some((m) => m.startsWith('Dashboard afternoon'))) moved.push('Dashboard afternoon items move to lunch: 4 h after the session would fall after bedtime.');
    for (const it of ds.items) {
      if (it.ingredientId && activeIds.has(it.ingredientId)) {
        covered++;
        continue;
      }
      const ing = it.ingredientId ? p.pack.ingredients.find((i) => i.id === it.ingredientId) : undefined;
      if (it.ingredientId === IDS.caffeine && (p.type === 'rest' || caffeineSkip(at(slot)))) continue;
      if (it.ingredientId === IDS.beetroot && p.type === 'rest') continue;
      const gatedOut = !!ing && ing.stack.full && !passesGate(ing);
      add(slot, { kind: 'dash', id: `dash:${it.key}`, name: it.name, dose: it.dose, why: it.note, tag: dashTag(ing, gatedOut), ...(ing?.grade ? { grade: ing.grade } : {}), ...(it.optional ? { optional: true } : {}) });
    }
  }

  // Assemble, merge close windows, drop empty optional ones.
  const caffeineInStack = activeIds.has(IDS.caffeine) && !skipped.some((s) => s.id === IDS.caffeine);
  const caffeineUntil = p.type === 'match' && caffeineInStack ? fromMin(caffeineCut) : null;
  const foodFor = (f: Frame): string[] => {
    const prot = proteinMeal(kg);
    switch (f.id) {
      case 'breakfast':
        return [p.type === 'match' ? `Carbs first, for glycogen; ${prot.toLowerCase()}` : prot];
      case 'lunch':
        return [p.type === 'training' && f.at !== null && f.at < S ? `${prot}, plus carbs for the session` : prot];
      case 'dinner':
        return [prot];
      case 'post':
        return p.type === 'match' ? [`Within 45 min: ${prot.toLowerCase()} and fast carbs`, REHYDRATE_LINE] : [`${prot} and carbs to refill`];
      case 'preload':
        return ['A light carb snack if hungry; nothing new'];
      case 'prematch':
        return ['Light and familiar: easy carbs, some protein, nothing new'];
      case 'final':
        return ['No solid food; sip fluids'];
      case 'warmup':
        return ['Log one jump to see today’s power; weigh in before the first serve'];
      case 'session':
        return SESSION_LINES;
      case 'play':
        return playLines(kg, caffeineUntil);
      case 'recovery':
        return ['Your targets from Train › Recovery'];
      default:
        return [];
    }
  };
  // Optional windows with nothing in them go before merging, so they never pull others together.
  const optional = new Set<SlotId>(['wake', 'preload', 'pre', 'afternoon']);
  const sorted = [...list].filter((f) => !optional.has(f.id) || (slots.get(f.id) ?? []).length > 0).sort((a, b) => a.sort - b.sort);
  const windows: PlanWindow[] = [];
  for (const f of sorted) {
    const entries = slots.get(f.id) ?? [];
    const own = p.meals?.[f.id];
    const w: PlanWindow = {
      id: f.id,
      label: f.label ?? SLOT_LABEL[f.id],
      at: f.at,
      time: f.at === null ? 'After' : fromMin(f.at),
      rel: f.rel,
      activity: !!f.activity,
      entries: [...entries],
      food: foodFor(f),
      meal: own ?? meals.get(f.id) ?? '',
      mealFrom: own ? 'you' : meals.has(f.id) ? 'dashboard' : null,
      note: '',
      merged: []
    };
    const prev = windows[windows.length - 1];
    if (prev && !prev.activity && !w.activity && prev.at !== null && w.at !== null && w.at - prev.at < MERGE_MIN) {
      const label = mergedLabel({ ...(list.find((x) => x.id === prev.id) as Frame), label: prev.label }, { ...f, label: w.label });
      prev.note = prev.merged.length ? prev.note : `${prev.label} and ${w.label.toLowerCase()} merged: they fall within ${MERGE_MIN} min`;
      prev.label = label;
      prev.merged.push(w.id);
      for (const e of w.entries) if (!prev.entries.some((x) => x.id === e.id)) prev.entries.push(e);
      const lines = [...prev.food, ...w.food];
      const hasRich = lines.some((l) => l.startsWith('Protein') && l !== proteinMeal(kg));
      prev.food = [...new Set(lines)].filter((l) => !(hasRich && l === proteinMeal(kg)));
      if (!prev.meal && w.meal) {
        prev.meal = w.meal;
        prev.mealFrom = w.mealFrom;
      }
      continue;
    }
    windows.push(w);
  }

  const T = p.firstServe ?? '';
  const sess = p.session ?? DEFAULT_SESSION;
  const chips =
    p.type === 'training'
      ? [`Session ${sess.time} · ${sess.min} min`, `Bed ${p.anchors.bed}`, proteinDay(kg)]
      : p.type === 'match'
        ? [`First serve ${T}`, ...(caffeineUntil ? [`Caffeine until ${caffeineUntil}`] : []), proteinDay(kg)]
        : [p.fast?.on ? `Eating ${p.fast.breakFast}–${p.fast.lastMeal}` : `Wake ${p.anchors.wake}`, `Bed ${p.anchors.bed}`, proteinDay(kg)];
  const title = p.type === 'training' ? `Built around your ${sess.time} session` : p.type === 'match' ? `Timed from your ${T} first serve` : p.fast?.on ? `Meals inside your ${p.fast.breakFast}–${p.fast.lastMeal} window` : 'Meals and recovery, no session';
  return { type: p.type, title, chips, windows, skipped, moved, covered, placed, caffeineUntil };
}

/** The next window with something left to do at or after now (minutes), else the first unfinished one. */
export function nextWindow(plan: DayPlan, nowMin: number, isDone: (w: PlanWindow) => boolean): PlanWindow | undefined {
  const open = plan.windows.filter((w) => !w.activity && w.entries.length > 0 && !isDone(w));
  return open.find((w) => w.at === null || w.at >= nowMin - 30) ?? open[0];
}

/** The next clock-tied window or activity at or after now, for the Today hero line on a match day. */
export function nextTimed(plan: DayPlan, nowMin: number): PlanWindow | undefined {
  return plan.windows.find((w) => w.at !== null && w.at >= nowMin - 5);
}
