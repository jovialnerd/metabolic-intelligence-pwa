import { rangeText } from './baseline';
import { CAFFEINE_ADVICE, caffeineCut, caffeineFlag } from './caffeine';
import { hm, ITEM_LABEL, type Briefing, type Guard } from './status';
import type { DayType } from '../train/plan';
import type { PlayPick } from '../lifestyle/daily';

/**
 * Three for Today (Phase 6, build C, 1.10.0-alpha.38; board 103): at most three actions, each traced to a signal, its
 * why in your own numbers. Every sentence comes from this checked bank of templates, rotated by day; there is no free
 * text. The bank never starts a supplement, never plans a low-carbohydrate day, never asks for a harder session than
 * the plan holds, and never says "because" or forecasts (Bourdon 2017; Nahum-Shani 2018; Klasnja 2019).
 * Food: ACSM/AND/DC 2016 (carbohydrate by the day's work, 30–60 g an hour past 60 min; protein 0.3–0.4 g/kg a meal
 * every 3–5 h). Caffeine and sleep: about 9 h before bed, for every dose (Gardiner 2023; one rule from 1.10.0-alpha.62).
 */

export type ActionTag = 'Train' | 'Move' | 'Rest' | 'Fuel' | 'Food' | 'Sleep' | 'Stack' | 'Test';

export interface Action {
  /** Stable for the day: what Done and Not today are saved under. */
  id: string;
  tag: ActionTag;
  title: string;
  sub: string;
  why: string;
  /** The Playbook action it comes from, with its grade and rank (lifestyle phase 4, board 151). */
  from?: string;
  /** That action's id, for its Playbook page. */
  fromId?: string;
}

export interface StackPick {
  id: string;
  name: string;
  dose: string;
  /** "07:30", from today's plan. */
  time: string;
  /** "Breakfast". */
  window: string;
  /** The plan's timing note. */
  note: string;
  /** Days with a tick in the last 28. */
  taken28: number;
}

export interface ActionContext {
  b: Briefing;
  /** Sport words; everyday words otherwise (Move, Food). */
  sport: boolean;
  youth: boolean;
  /** Days since 1970: rotates the wording. */
  dayIndex: number;
  dayType: DayType;
  /** Today's planned session, from Plan settings. */
  session?: { time: string; min: number };
  firstServe?: string;
  /** "Tennis", when onboarding gave one. */
  sportName?: string | null;
  bed: string;
  weightKg: number | null;
  /** Items of your own stack in today's plan (never for under-18s). */
  stack: StackPick[];
  /** The quick test, when today is a test day and it is not done yet. */
  test?: { title: string; multi: boolean; days: number; last?: string };
  /** Ferritin from a lab, when 35–50 µg/L: a food action only (AIS iron 2022). */
  ferritin?: { v: number; date: string };
  /** The guardrail showing today, if any. */
  guard?: Guard | null;
  /** Caffeine in today's stack: the last sensible time for it. */
  caffeineCut?: string | null;
  /**
   * Today's Playbook actions, fitted to the day and in rank order (staging builds, lifestyle phase 4; src/lifestyle/
   * daily.ts). Each slot then leads with the best-ranked one; guardrails still win. Absent: the bank alone.
   */
  play?: PlayPick[] | null;
}

const rot = <T,>(xs: readonly T[], n: number): T => xs[((n % xs.length) + xs.length) % xs.length]!;
const ms = (v: number) => `${Math.round(v)} ms`;
const kgRange = (kg: number) => `${Math.round(kg * 0.3)} to ${Math.round(kg * 0.4)}`;

/** The why of the day's training action: the signals behind today's status, in your numbers. */
export function statusWhy(b: Briefing): string {
  const c = b.checkin;
  const l = c.lead;
  const feel = l ? `${ITEM_LABEL[l.id].toLowerCase()} ${l.v}${l.usual !== null ? ` against your usual ${Math.round(l.usual)}` : ''}` : '';
  const h = b.hrv;
  if (b.status === 'recover') {
    if (b.reasons[0] === 'hrv') return `7-day HRV ${ms(h.v7!)}, under your usual ${rangeText(h.range!)}, and ${feel}.`;
    if (b.reasons[0] === 'effort') return `Efforts ${b.effort.last2[1]} and ${b.effort.last2[0]} on the last two days, and ${feel}.`;
    return `You feel unwell, and night heart rate is above your usual ${rangeText(b.pulse.range!)} two nights running.`;
  }
  if (h.range && h.v7 !== undefined) {
    const where = h.state === 'under' ? 'under' : h.state === 'over' ? 'above' : b.status === 'primed' ? 'at or above the middle of' : 'inside';
    const pulse = b.pulse.range && b.pulse.v7 !== undefined && b.pulse.state === 'inside' ? `; resting pulse ${Math.round(b.pulse.v7)}, inside ${rangeText(b.pulse.range)}` : feel ? `; ${feel}` : '';
    return `7-day HRV ${ms(h.v7)}, ${where} your usual ${rangeText(h.range)}${pulse}.`;
  }
  const y = b.effort.last2[0];
  const parts = [...(l ? [`${ITEM_LABEL[l.id]} ${l.v}${l.usual !== null ? `, your usual ${Math.round(l.usual)}` : ''}`] : []), ...(y !== null ? [`yesterday’s effort ${y}`] : [])];
  return parts.length ? `${parts.join('; ')}.` : 'This morning’s check-in.';
}

function trainActions(x: ActionContext): Action[] {
  const { b, sport } = x;
  const tag: ActionTag = sport ? 'Train' : 'Move';
  const why = statusWhy(b);
  const name = x.sportName ? `${x.sportName} session` : 'session';
  const named = x.sportName ? `${x.sportName} session, ` : '';
  const s = x.session;
  const easy: Action = sport
    ? { id: 'train-easy', tag, title: `Swap today’s ${name} for 40 min easy`, sub: rot(['Effort 3 to 4 of 10, at talking pace.', 'Easy enough to talk the whole way.'], x.dayIndex), why }
    : { id: 'train-easy', tag, title: 'Keep today easy: a 20-min walk instead of the planned session', sub: rot(['Talking pace, outdoors if you can.', 'Easy enough to talk the whole way.'], x.dayIndex), why };
  const rest: Action = { id: 'train-rest', tag: 'Rest', title: 'Rest today, or 20 min easy', sub: 'Either counts as on plan.', why: x.guard?.id === 'norest' ? x.guard.detail : why };
  const restDay: Action = { id: 'train-restday', tag: 'Rest', title: 'Rest day, as planned', sub: rot(['Rest days count as on plan.', 'Nothing to change: rest is part of the week.'], x.dayIndex), why };
  if (x.guard?.id === 'norest') return [rest, easy];
  if (x.dayType === 'rest') return [restDay];
  const hold = b.status === 'recover' || x.guard?.id === 'unwell' || x.guard?.id === 'hard2';
  if (x.dayType === 'match') {
    const match: Action = { id: 'train-match', tag, title: `Match day: first serve ${x.firstServe ?? ''}`.trim(), sub: 'Warm up well; Plan has the timings.', why };
    return hold ? [{ ...match, sub: 'Warm up longer and pace the first set.' }] : [match];
  }
  const planned: Action = sport
    ? { id: 'train-planned', tag, title: s ? `Train as planned: ${named}${s.min} min at ${s.time}` : `Train as planned: your ${name}`, sub: b.status === 'steady' && !b.note ? 'Nothing to change today.' : 'Your signals allow the full session.', why }
    : { id: 'train-planned', tag, title: s ? `Your planned ${s.min}-min session at ${s.time}` : 'Your planned session', sub: rot(['Talking pace, a little out of breath.', 'At the effort you planned.'], x.dayIndex), why };
  if (hold) return [{ ...easy, why: x.guard?.id === 'hard2' ? x.guard.detail : why }, rest];
  if (b.status === 'primed') {
    const key: Action = sport
      ? { id: 'train-key', tag, title: s ? `The key session: ${named}${s.min} min at ${s.time}` : `The key session: your ${name}`, sub: 'Today suits the hardest session your week holds.', why }
      : { id: 'train-key', tag, title: s ? `A good day for your harder session: ${s.min} min` : 'A good day for your harder session', sub: 'The one your week builds around.', why };
    return [key, planned];
  }
  return [planned, easy];
}

function fuelActions(x: ActionContext): Action[] {
  const tag: ActionTag = x.sport ? 'Fuel' : 'Food';
  const kg = !x.youth && x.weightKg ? x.weightKg : null;
  const protein: Action = {
    id: 'fuel-protein',
    tag,
    title: kg ? `Protein at four meals, about ${kgRange(kg)} g each` : x.youth ? 'Protein at each meal: a palm-sized portion' : 'Protein at four meals, spread over the day',
    sub: rot(x.youth
      ? ['Eggs, yogurt, milk, chicken, fish, beans or tofu.', 'One at breakfast, lunch, after training and dinner.']
      : ['Eggs or yogurt at breakfast; meat, fish, tofu or beans at lunch, after the session and at dinner.', 'Every 3 to 5 hours: breakfast, lunch, after the session and dinner.', 'Fish, chicken, beans, eggs, dairy or tofu: one at each meal.'], x.dayIndex),
    why: kg ? `About 0.3 to 0.4 g per kg a meal at your ${Math.round(kg)} kg.` : x.b.status === 'recover' ? 'A recovery day: fuel steps down, protein stays.' : 'Spread over the day rather than one big meal.'
  };
  const s = x.session;
  const pre: Action | null = s && s.min > 60 && x.dayType === 'training'
    ? { id: 'fuel-pre', tag, title: 'A carbohydrate portion 1 to 4 h before the session', sub: x.youth ? 'A sandwich, rice or fruit after school.' : rot(['Rice, pasta, bread or fruit at lunch or mid-afternoon. Past 60 min, a drink with carbohydrate.', 'A fist of rice or pasta, or two slices of bread, 1 to 4 h before.'], x.dayIndex), why: `Plan: ${s.min} min at ${s.time}, longer than an hour.` }
    : null;
  const hard: Action | null = x.sport && s && x.dayType === 'training'
    ? { id: 'fuel-hard', tag, title: 'Carbohydrate at every meal, plus a portion before training', sub: `A hard day takes the top band.${s.min > 60 ? ' Past 60 min, 30 to 60 g an hour.' : ''}`, why: `Plan: ${s.min} min at ${s.time}.` }
    : null;
  const match: Action | null = x.dayType === 'match'
    ? { id: 'fuel-match', tag, title: 'Carbohydrate at the pre-match meal', sub: 'Past 60 min of play, 30 to 60 g an hour.', why: x.firstServe ? `First serve ${x.firstServe}.` : 'Match day.' }
    : null;
  const iron: Action | null = x.ferritin
    ? { id: 'fuel-iron', tag, title: 'Iron-rich food at two meals, with fruit or vegetables', sub: 'Red meat, lentils, beans, tofu or fortified cereal; tea and coffee away from those meals.', why: `Ferritin ${x.ferritin.v} µg/L on your ${x.ferritin.date} lab: a food action only. Anything more goes past your staff.` }
    : null;
  const easyDay = x.b.status === 'recover' || x.guard?.id === 'unwell' || x.guard?.id === 'hard2' || x.guard?.id === 'norest' || x.dayType === 'rest';
  const list: (Action | null)[] = easyDay
    ? [protein, iron]
    : x.dayType === 'match'
      ? [match, protein, iron]
      : x.b.status === 'primed'
        ? [hard ?? pre, protein, iron]
        : [pre, protein, iron];
  return list.filter((a): a is Action => !!a);
}

function thirdActions(x: ActionContext): Action[] {
  const sleepWhy = x.b.watch && x.b.sleep.v7 !== undefined
    ? `7-day sleep ${hm(x.b.sleep.v7)}${x.b.sleep.usual !== undefined ? `, your usual ${hm(x.b.sleep.usual)}` : ''}.`
    : `Your plan’s bedtime: ${x.bed}.`;
  const sleep: Action = x.youth
    ? { id: 'sleep', tag: 'Sleep', title: `In bed by ${x.bed}`, sub: 'Your range is 8 to 10 hours.', why: x.guard?.id === 'sleep' ? x.guard.detail : sleepWhy }
    : { id: 'sleep', tag: 'Sleep', title: `Lights out by ${x.bed}${x.caffeineCut ? `; last caffeine before ${x.caffeineCut}` : ''}`, sub: x.caffeineCut ? 'About 9 hours before bed, as in the caffeine and sleep studies.' : rot(['A wind-down hour before it, screens down.', 'The same time each night helps it hold.'], x.dayIndex), why: x.guard?.id === 'sleep' ? x.guard.detail : sleepWhy };
  const test: Action | null = x.test
    ? { id: 'test', tag: 'Test', title: x.test.multi ? `${x.test.title}: 3 tries, the average counts` : `${x.test.title} today`, sub: x.test.multi ? 'A test day. The average shows fatigue better than the best try.' : 'A test day: same time of day, same place.', why: x.test.days ? `${x.test.days} test day${x.test.days === 1 ? '' : 's'} so far${x.test.last ? `; the last on ${x.test.last}` : ''}.` : 'Your first test day.' }
    : null;
  const stack: Action[] = x.youth ? [] : x.stack.map((p) => ({ id: `stack-${p.id}`, tag: 'Stack', title: `${p.name} ${p.dose}, ${p.window.toLowerCase()} (${p.time})`, sub: p.note ? `From your own stack · ${p.note}` : 'From your own stack.', why: `Ticked on ${p.taken28} of your last 28 days.` }));
  const stackToday = stack.length ? [rot(stack, x.dayIndex), ...stack.filter((a) => a !== rot(stack, x.dayIndex))] : [];
  const easy = x.b.status === 'recover' || x.guard?.id === 'sleep';
  const list: (Action | null)[] = easy ? [sleep, test, ...stackToday] : x.b.status === 'primed' ? [test, sleep, ...stackToday] : [...stackToday, test, sleep];
  return list.filter((a): a is Action => !!a);
}

const asAction = (p: PlayPick, tag: ActionTag): Action => ({ id: p.id, tag, title: p.title, sub: p.sub, why: p.why, from: p.from, fromId: p.actionId });

/**
 * Three for Today with the Playbook (board 151; Nova, 23 December: "fill the three slots"). The slots stay Train,
 * Food and Sleep or Stack; each leads with the best-ranked Playbook action that fits today, and guardrails still win:
 * - Train: the plan's session (or the bank's easy or rest choice) stays first. On a training day with nothing held
 *   back it names the Playbook workout it serves; other movement actions that fit today follow as swaps.
 * - Food: the match-day meal first on a match day; otherwise the best-ranked food action, then the bank's.
 * - Sleep or Stack: the sleep guardrail's action first when it shows; otherwise the best-ranked sleep or light action,
 *   then the bank's (your stack, the quick test, the bedtime line when no Playbook action covers it).
 */
function withPlaybook(x: ActionContext, train: Action[], fuel: Action[], third: Action[]): [Action[], Action[], Action[]] {
  const play = x.play;
  if (!play?.length || x.youth) return [train, fuel, third];
  const pick = (slot: PlayPick['slot']) => play.filter((p) => p.slot === slot);
  const moves = pick('move');
  const lead = train[0];
  const serves = lead && (lead.id === 'train-planned' || lead.id === 'train-key') && x.dayType === 'training' ? moves.find((p) => p.workout) : undefined;
  const moveTag: ActionTag = x.sport ? 'Train' : 'Move';
  const train2 = [...(serves && lead ? [{ ...lead, from: serves.named, fromId: serves.actionId }, ...train.slice(1)] : train), ...moves.filter((p) => p !== serves).map((p) => asAction(p, moveTag))];

  const foods = pick('food').map((p) => asAction(p, x.sport ? 'Fuel' : 'Food'));
  const hasM5 = foods.some((a) => a.id === 'pb-M5');
  const bankFuel = fuel.filter((a) => !(hasM5 && (a.id === 'fuel-pre' || a.id === 'fuel-hard')));
  const matchMeal = bankFuel.filter((a) => a.id === 'fuel-match');
  const fuel2 = [...matchMeal, ...foods, ...bankFuel.filter((a) => a.id !== 'fuel-match')];

  const sleeps = pick('sleep').map((p) => asAction(p, 'Sleep'));
  const coversBed = sleeps.some((a) => a.id === 'pb-S1' || a.id === 'pb-C2');
  const bankThird = third.filter((a) => !(coversBed && a.id === 'sleep' && x.guard?.id !== 'sleep'));
  const third2 = x.guard?.id === 'sleep' ? [...bankThird.filter((a) => a.id === 'sleep'), ...sleeps, ...bankThird.filter((a) => a.id !== 'sleep')] : [...sleeps, ...bankThird];
  return [train2, fuel2, third2];
}

/** Each slot's actions, the first being today's choice and the rest what Swap brings, in order. */
export function actionSlots(x: ActionContext): Action[][] {
  if (x.b.pause) return [];
  const slots = withPlaybook(x, trainActions(x), fuelActions(x), thirdActions(x)).filter((s) => s.length);
  // "Sleep is today's first action" when the sleep guardrail shows.
  if (x.guard?.id === 'sleep') {
    const i = slots.findIndex((s) => s[0]?.tag === 'Sleep');
    if (i > 0) slots.unshift(...slots.splice(i, 1));
  }
  return slots.slice(0, 3);
}

/** Today's three, after the swaps you made (each swap moves a slot to its next action). */
export function todaysActions(slots: Action[][], swaps: readonly number[]): Action[] {
  return slots.map((s, i) => s[(swaps[i] ?? 0) % s.length]!);
}

export { caffeineCut };

/** Caffeine in today's stack later than its cut: the caffeine guardrail (never "take more"). The same words as Plan › Day. */
export function caffeineGuard(items: readonly { name: string; dose: string; time: string }[], bed: string): Guard | null {
  for (const it of items) {
    const f = caffeineFlag(it.name, it.dose, it.time, bed);
    if (f) return { id: 'caffeine', label: 'caffeine', text: CAFFEINE_ADVICE, detail: f.detail, value: f.hoursShort };
  }
  return null;
}
