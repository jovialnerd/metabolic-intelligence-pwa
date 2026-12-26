/**
 * The Playbook (lifestyle phase 2, boards 139–145; 1.10.0-alpha.61): what the screens show of the engine's ranking.
 * Pure: the engine result, the adapter's inputs and the data pack in, rows out. Rank and grade only, never the
 * leverage number (decision 2); every text passes appText (no alcohol, Nova 23 December); a reason that comes from
 * one of your safety answers is never shown, only that the safety check led to it (board 141).
 */
import type { DataPack, Ingredient } from '../data/pack-types';
import { packRole, verdictWord } from '../content/verdicts';
import { SAFETY_KEYS, type AdapterResult } from './inputs';
import type { ActionResult, LifestyleAction, LifestylePack, LifestyleResult } from './types';
import { appText, targetText } from './view';
import { SAFETY_ANSWERS } from './has';

export const SAFETY_ORDER = SAFETY_ANSWERS;
export const SAFETY_QUESTION: Record<(typeof SAFETY_ORDER)[number], string> = {
  pregnant: 'Are you pregnant or breastfeeding?',
  eatingDisorder: 'Have you had an eating disorder, now or in the past?',
  heart: 'Do you have known heart disease, chest pain, fainting or new breathlessness?',
  kidney: 'Do you have known kidney disease?',
  anticoagulant: 'Do you take a blood thinner (an anticoagulant)?',
  insulin: 'Is your diabetes treated with insulin or a sulfonylurea?'
};

/** The ten goals of board 142, in the workbook's order ("No goal set" is the second goal left empty). */
export const GOALS = [
  'Healthy long life',
  'Muscle and strength',
  'Heart and blood pressure',
  'Blood sugar and weight',
  'Endurance',
  'Speed, power and agility',
  'Brain, mood and focus',
  'Sleep and recovery',
  'Gut and immunity',
  'Bones and joints'
] as const;
export const GOALS_KEY = 'lifestyle.goals';

export { GRADES_NOTICE, GRADES_NOTICE_SHORT } from './notice';
export const RATINGS_KEY = 'lifestyle.ratings';
export interface Rating {
  stars: number;
  note?: string;
  date: string;
}

export interface PlayRow {
  id: string;
  rank: number;
  name: string;
  grade: string | null;
  sources: number | null;
  role: string;
  /** The workbook's habit word: On target, Below target, Far from target, No data, Your choice. */
  status: string;
  /** Your number for this action, from your data (the inputs it is scored on). */
  you: string;
  adapted: boolean;
  clinician: boolean;
  /** How it is adapted, when the reason is age or a measurement; null when it came from your safety answers. */
  adaptText: string | null;
  target: string;
  helps: { category: string; status: string }[];
  track: string;
  care: string;
  domain: string;
  /** Workout-type actions (scored on aerobic, vigorous or strength sessions, or a session in themselves): they wait on a rest day, a Recover morning and a match day. */
  session: boolean;
  /** How it fits a day (boards 151 and 155): a workout, an action around a planned session, or any day. */
  fit: DayFitKind;
  /** The reason for "ask a clinician first" when it comes from age or a measurement; null when it came from your safety answers. */
  clinicianText: string | null;
}

export type DayFitKind = 'workout' | 'session' | 'any';

export interface Playbook {
  week: string;
  goals: [string, string];
  dataCount: string;
  top: PlayRow[];
  /** The ranked actions the Playbook lists (the workbook's top 15). */
  all: PlayRow[];
  /** Every ranked action, in rank order (the Playbook lists the first 15; Today, Plan, Train and Map may use any). */
  ranked: PlayRow[];
  /** Actions left out for now, by id, with the reason as shown. */
  blocked: Record<string, string>;
  aims: Record<string, string[]>;
  /** Per category id, the workbook's three lifestyle lines ("Name [B+ M] (adapted)"), hidden actions taken out. */
  categoryTop: Record<string, string[]>;
  notNow: { name: string; why: string }[];
  clinicianFirst: string[];
}

const fmt = (v: number) => (Math.abs(v) >= 100 ? String(Math.round(v)) : String(Number(v.toFixed(Math.abs(v) >= 10 ? 1 : 2))));

/** Whether any of the action's gates of this effect was set off by an answered safety question. */
function fromAnswers(pack: LifestylePack, inputs: AdapterResult, actionId: string, effect: string): boolean {
  const answered = new Set(Object.values(SAFETY_KEYS).filter((label) => inputs.inputs.flags[label] === 'Yes'));
  return pack.gates.some((g) => g.action === actionId && g.effect === effect && answered.has(g.situation));
}

/** "Strength sessions: 0 days a week (last 28 days)" for each input the action is scored on, or what is missing. */
export function yourNumber(pack: LifestylePack, a: LifestyleAction, inputs: AdapterResult): string {
  if (a.choice || !a.habit.length) return 'Your choice: no number to compare';
  const parts = a.habit.map((id) => {
    const inp = pack.inputs.find((x) => x.id === id);
    const label = inp?.label ?? id;
    const v = inputs.inputs.values[id];
    if (v === undefined) return `No data yet: ${label.charAt(0).toLowerCase()}${label.slice(1)}`;
    const p = inputs.provenance[id];
    return `${label}: ${fmt(v)} ${inp?.unit ?? ''}`.trim() + (p?.window ? ` (${p.window})` : '');
  });
  return appText(parts.join('; ')) || 'No data yet';
}

const SESSION_INPUTS = new Set(['mvpa', 'vig', 'str']);
/** Sessions in themselves with no session input: playing a sport, fasted easy aerobic sessions (lifestyle phase 4). */
const WORKOUT_IDS = new Set(['P9', 'M6']);
/** Actions that go with a planned session: fuel around hard training, the time of day you train. */
const AROUND_SESSION_IDS = new Set(['M5', 'C3']);
/** Target texts the workbook sets from a safety answer (pregnancy, kidney disease, an eating disorder): they name it. */
const ANSWER_SWITCHES = new Set(['pregnant', 'kidney', 'kidneyOld', 'kidneyOrPotassium', 'eatingDisorder']);

function rowOf(pack: LifestylePack, r: ActionResult, inputs: AdapterResult): PlayRow | null {
  const a = pack.actions.find((x) => x.id === r.id);
  if (!a || typeof r.rank !== 'number') return null;
  const adaptPrivate = r.adapt > 0 && fromAnswers(pack, inputs, a.id, 'Adapt');
  const adaptText = r.adapt > 0 && !adaptPrivate && r.clinician === 0 ? appText(r.care.replace(/^Adapt\.\s*/, '')) || null : null;
  const clinicianText = r.clinician > 0 && !fromAnswers(pack, inputs, a.id, 'See clinician first') ? appText(r.care.replace(/^Ask a clinician first\.\s*/, '')) || null : null;
  const session = a.habit.some((h) => SESSION_INPUTS.has(h)) || WORKOUT_IDS.has(a.id);
  return {
    id: a.id,
    rank: r.rank,
    name: a.name,
    grade: a.grade,
    sources: a.sources,
    role: a.role,
    status: r.status,
    you: yourNumber(pack, a, inputs),
    adapted: r.adapt > 0,
    clinician: r.clinician > 0,
    adaptText,
    target: a.targetRules.some((t) => ANSWER_SWITCHES.has(t.when) && t.text === r.target) ? 'Agree a target with your clinician: your safety check calls for it.' : targetText(r.target),
    helps: r.helps
      .split('\n')
      .filter(Boolean)
      .map((l) => {
        const i = l.lastIndexOf(': ');
        return { category: l.slice(0, i), status: l.slice(i + 2) };
      }),
    track: appText(a.track),
    care: appText(a.safety),
    domain: a.domain,
    session,
    fit: session ? 'workout' : AROUND_SESSION_IDS.has(a.id) ? 'session' : 'any',
    clinicianText
  };
}

/** Monday of the week of `day` (YYYY-MM-DD). */
export function weekOf(day: string): string {
  const d = new Date(`${day}T00:00:00Z`);
  const back = (d.getUTCDay() + 6) % 7;
  return new Date(d.getTime() - back * 86_400_000).toISOString().slice(0, 10);
}

export function playbook(pack: LifestylePack, r: LifestyleResult, inputs: AdapterResult, today: string): Playbook {
  const byId = new Map(r.actions.map((x) => [x.id, x]));
  const all = r.top.map((id) => byId.get(id)).filter((x): x is ActionResult => !!x).map((x) => rowOf(pack, x, inputs)).filter((x): x is PlayRow => !!x);
  const ranked = r.actions
    .filter((x) => typeof x.rank === 'number')
    .sort((a, b) => (a.rank as number) - (b.rank as number))
    .map((x) => rowOf(pack, x, inputs))
    .filter((x): x is PlayRow => !!x);
  const blockedOf = (x: ActionResult) => (fromAnswers(pack, inputs, x.id, 'Block') ? 'Left out after your safety check.' : appText(x.care.replace(/^Not now\.\s*/, '')) || 'Left out for now.');
  const notNow = r.actions.filter((x) => x.blocks > 0).map((x) => ({ name: x.name, why: blockedOf(x) }));
  const blocked = Object.fromEntries(r.actions.filter((x) => x.blocks > 0).map((x) => [x.id, blockedOf(x)]));
  return {
    week: weekOf(today),
    goals: inputs.inputs.goals,
    dataCount: r.dataCount,
    top: all.slice(0, 6),
    all,
    ranked,
    blocked,
    aims: Object.fromEntries(Object.entries(r.aims).map(([k, v]) => [k, v.filter((l) => l !== '—')])),
    categoryTop: Object.fromEntries(Object.entries(r.categoryTop).map(([k, v]) => [k, v.filter((l) => l !== '—')])),
    notNow,
    clinicianFirst: r.clinician
  };
}

/** What the day holds, for the fit (boards 151 and 155). `recover`: this morning's status is Recover. */
export interface DayFit {
  type: 'training' | 'rest' | 'match' | null;
  recover: boolean;
}

/**
 * Whether an action fits today (lifestyle phase 4, boards 151 and 155; Nova agreed the rules on 23 December):
 * - rest day: the workout-type actions wait (resistance training, intervals, zone 2 and the like);
 * - Recover morning: only easy actions, so no workout and nothing around a hard session;
 * - match day: the match comes first, so no extra workout; the rest fits around Plan's timings;
 * - an action that says "ask a clinician first" never fills a slot.
 * With no day type known yet, nothing waits.
 */
export function fitsDay(r: PlayRow, d: DayFit): boolean {
  if (r.clinician) return false;
  if (d.type === null) return true;
  if (r.fit === 'workout') return d.type === 'training' && !d.recover;
  if (r.fit === 'session') return (d.type === 'training' || d.type === 'match') && !d.recover;
  return true;
}

/** Today's Priorities (boards 145 and 155): the Playbook's first three that fit today. A guardrail shows first instead. */
export function priorities(p: Playbook, d: DayFit): PlayRow[] {
  return p.all.filter((x) => fitsDay(x, d)).slice(0, 3);
}

export interface PairingView {
  id: string;
  item: string;
  ingredientId: string;
  type: string;
  todo: string;
  grade: string;
  who: string;
  verdict: string;
}

/**
 * The workbook's food and supplement rules for an action (Lifestyle x Food & Supps). Nova, 23 December: recommended
 * items only, so a rule shows when its item is in the data pack and is recommended (Keep, Keep, fix dose, Recommended
 * food), in the workbook's stacks, or in your own stack.
 */
export function pairingsFor(dp: DataPack, actionId: string, yourStack: ReadonlySet<string>): PairingView[] {
  const byId = new Map(dp.ingredients.map((i) => [i.id, i]));
  const recommended = (i: Ingredient) => i.verdict === 'Keep' || i.verdict === 'Keep, fix dose' || i.verdict === 'Recommended food' || packRole(i) !== 'None' || yourStack.has(i.id);
  return (dp.pairings ?? [])
    .filter((x) => x.actionIds.includes(actionId) && x.ingredientId && byId.has(x.ingredientId) && recommended(byId.get(x.ingredientId)!))
    .map((x) => ({
      id: x.id,
      item: x.item,
      ingredientId: x.ingredientId!,
      type: x.type,
      todo: appText(x.todo),
      grade: x.grade,
      who: appText(x.who),
      verdict: verdictWord(byId.get(x.ingredientId!)!.verdict)
    }))
    .filter((x) => x.todo);
}

export { MONTH_DAYS, sinceAnswered } from './has';
