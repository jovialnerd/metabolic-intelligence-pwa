import { signal } from '@preact/signals';
import { getSetting, setSetting, touch } from '../data/settings';

/** The cards My Focus can show, in the picker's words. */
export const FOCUS_CARDS = {
  actions: ['Three for Today', 'Your three actions; the morning’s guardrail shows in it'],
  motion: ['Today in Motion', 'Today’s dial; swipe for yesterday and the days before'],
  readiness: ['Your Numbers', 'HRV, resting pulse, sleep and load against your usual'],
  plan: ['Today’s Plan', 'Next dose window, doses taken'],
  signals: ['Night Signals', 'HRV, night heart rate, sleep'],
  feel: ['How You Feel', 'Soreness, joints, energy'],
  bioage: ['Biological Age', 'PhenoAge, KDM, DEXA and vascular age'],
  week: ['This Week', 'Sessions and momentum'],
  workout: ['Latest Workout', 'Sport, duration, heart rate, calories'],
  cardio: ['Cardio Load', 'Today so far, today’s range, strain and tolerance'],
  // Health Score is Capabilities since 1.10.0-alpha.70, as its tile on Home (Nova, 24 December)
  health: ['Capabilities', 'Your eight performance capacities, dashboard estimate'],
  metabolism: ['Metabolism', 'The marker categories that come first for your goal'],
  body: ['Body Composition', 'Weight with five more readings from the scale, each with its history'],
  // the Health card (Phase 13, 1.10.0-alpha.71); 'health' stays Capabilities' id, so saved lists keep their meaning
  healthsum: ['Health', 'Blood pressure, arterial stiffness, lipids, glucose and inflammation, a row each'],
  line: ['Daily Line', 'One line for the day type'],
  flags: ['Stack Check', 'Upper-limit flags'],
  explore: ['Explore the Framework', 'Library, the playbooks and the day-type plans'],
  pairs: ['Yesterday → Today', 'Last night and yesterday beside this morning; the pattern after 14 mornings'],
  next: ['Do Next', 'Your next best reading: the one that tells your capacity the most'],
  priorities: ['Today’s Priorities', 'Three from your Playbook that fit today’s plan'],
  // the Glycation Map's card (Phase 14, 1.10.0-alpha.73): staging only, with the lifestyle layer
  glycation: ['Glycation Map', 'Blood sugar and AGE exposure, and where to look first'],
  // cooking and buying (Phase 15, 1.10.0-alpha.74)
  buying: ['Buying your stack', 'Your items with a high sourcing priority, and how to buy each'],
  cooking: ['Cooking', 'Where the method changes AGEs most'],
  organic: ['Organic or not', 'Where organic is worth it, and where batch tests matter more'],
  // the skin AGE reading (Phase 16, 1.10.0-alpha.75), in Home › Body beside the Skin check
  skinage: ['Skin AGE Reading', 'Your AGE Reader reading against the usual for your age']
} as const;

/** With Show the science off, the jargon leaves the picker's subtitles (1.10.0-alpha.21). */
export const PLAIN_SUB: Partial<Record<keyof typeof FOCUS_CARDS, string>> = { bioage: 'Several age models, from labs and scans' };

/**
 * The insight cards (src/insights/rulepack.ts) that can be picked into My Focus, and the feed itself ('insights').
 * Ids only, so the start-up bundle stays small; their words load with the picker. 'bioage' is the card above;
 * vascular age is a tile inside it, not a card of its own.
 */
export const FOCUS_INSIGHTS = ['recovery', 'feeldata', 'sleeptime', 'sleepreg', 'ortho', 'fitness', 'trainweek', 'matches', 'jump', 'matchday', 'muscle', 'visceral', 'glucose', 'lipids', 'crp', 'bp', 'pwv'] as const;

export type InsightFocus = (typeof FOCUS_INSIGHTS)[number];
export type FocusCard = keyof typeof FOCUS_CARDS | 'insights' | InsightFocus;

// Labs and scans live in their groups on Home (Health, Body) since 1.10.0-alpha.70, so a new list leaves them out;
// lists people already saved stay as they are (Nova, 24 December).
export const FOCUS_DEFAULT: FocusCard[] = ['actions', 'insights', 'pairs', 'motion', 'next', 'readiness', 'plan', 'signals', 'workout', 'cardio', 'feel', 'week'];

/**
 * Opening Today, Option A (board 157; Nova, 23 December; 1.10.0-alpha.64): Three for Today and Today in Motion are
 * cards like the others, so a person can put them anywhere. Three for Today cannot be left out: the morning's
 * guardrail shows in it, and the guardrail always comes first.
 */
export const FOCUS_KEEP: readonly FocusCard[] = ['actions'];
/** A list of the framework alone (a coach with no personal data) has no Three for Today. */
export const coachList = (v: readonly FocusCard[]) => v.length > 0 && v.every((x) => x === 'explore');
/** Your Top Three (board 157): the first three cards Today shows, in your order. */
export const TOP_COUNT = 3;

/** Three for Today and Today in Motion into a list made before them: Three for Today first, Motion after the third. */
export function withDayCards(v: readonly FocusCard[]): FocusCard[] {
  if (coachList(v)) return [...v];
  let out = v.includes('actions') ? [...v] : ['actions' as FocusCard, ...v];
  if (!out.includes('motion')) out = [...out.slice(0, TOP_COUNT), 'motion', ...out.slice(TOP_COUNT)];
  return out;
}

/**
 * The cards Today shows split into Your Top Three and the rest. On a day with a guardrail, Three for Today comes
 * first, since the guardrail always does.
 */
export function topAndRest(shown: readonly FocusCard[], guardToday: boolean): { top: FocusCard[]; rest: FocusCard[] } {
  const v = guardToday && shown.includes('actions') ? ['actions' as FocusCard, ...shown.filter((x) => x !== 'actions')] : [...shown];
  return { top: v.slice(0, TOP_COUNT), rest: v.slice(TOP_COUNT) };
}

/**
 * The daily-score cards that Calm mode leaves off Today (1.10.0-alpha.44, board 100): Your Numbers, Night Signals and
 * Cardio Load. Nova, 22 December 2026: Cardio Load stays on the list, since it shows a load, a range and a score.
 */
/** 1.10.0-alpha.61 (decision 6): Calm mode hides Today’s Priorities too. */
export const CALM_HIDES: readonly FocusCard[] = ['readiness', 'signals', 'cardio', 'priorities'];

/**
 * Your chosen cards split into those Today shows and those Calm mode keeps off it, both in your order
 * (1.10.0-alpha.58: the editor and Today's note name the hidden ones instead of leaving a ticked card unexplained).
 */
export function visibleCards(chosen: readonly FocusCard[], calmOn: boolean): { shown: FocusCard[]; hidden: FocusCard[] } {
  if (!calmOn) return { shown: [...chosen], hidden: [] };
  return { shown: chosen.filter((id) => !CALM_HIDES.includes(id)), hidden: chosen.filter((id) => CALM_HIDES.includes(id)) };
}

/** A card's name as the picker shows it, for the cards that have one here (the Calm mode cards do). */
export const cardName = (id: FocusCard): string => (id in FOCUS_CARDS ? FOCUS_CARDS[id as keyof typeof FOCUS_CARDS][0] : id);

/** "A", "A and B", "A, B and C". */
export function andList(names: readonly string[]): string {
  return names.length < 2 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

/** Today's line while Calm mode is on, naming the chosen cards it hides (none: just that it is on). */
export function calmNote(hidden: readonly FocusCard[]): string {
  if (!hidden.length) return 'Calm mode is on.';
  return `Calm mode is on: ${andList(hidden.map(cardName))} ${hidden.length === 1 ? 'is' : 'are'} hidden.`;
}

export const FOCUS_KEY = 'today.focus';
/** Set once the feed has been added to a list saved before 1.10, so removing it later sticks. */
export const FOCUS_FEED_KEY = 'today.focus.feed';
/** The same for Latest workout (1.10), placed after Night signals. */
export const FOCUS_WORKOUT_KEY = 'today.focus.workout';
/** The same for Metabolism (1.10.0-alpha.29, board 66), placed first, after the insight feed. */
export const FOCUS_METABOLISM_KEY = 'today.focus.metabolism';
/** The same for Cardio Load (1.10.0-alpha.35), placed after Latest workout. */
export const FOCUS_CARDIO_KEY = 'today.focus.cardio';
/** The same for Yesterday → Today (1.10.0-alpha.47, board 79), placed first, after the insight feed. */
export const FOCUS_PAIRS_KEY = 'today.focus.pairs';
/** The same for Do Next (1.10.0-alpha.49, board 93), placed after Yesterday → Today. */
export const FOCUS_NEXT_KEY = 'today.focus.next';
/** The same for Three for Today and Today in Motion as cards (1.10.0-alpha.64, board 157). */
export const FOCUS_DAY_KEY = 'today.focus.daycards';

export const isInsightFocus = (x: string): x is InsightFocus => (FOCUS_INSIGHTS as readonly string[]).includes(x);
const isCard = (x: unknown): x is FocusCard => typeof x === 'string' && (x in FOCUS_CARDS || x === 'insights' || isInsightFocus(x));

/** A stored list, cleaned: known cards only, each once, Three for Today kept; anything else gives the default. */
export function cleanFocus(v: unknown): FocusCard[] {
  if (!Array.isArray(v)) return FOCUS_DEFAULT.slice();
  const out = [...new Set(v.filter(isCard))];
  return coachList(out) || out.includes('actions') ? out : ['actions', ...out];
}

/**
 * A copy on this device (localStorage) lets My Focus draw its cards with the first frame, so nothing below
 * them jumps; the settings table is read right after and always wins.
 */
const CACHE = `mi-${import.meta.env.MODE}-focus`;

function cached(): FocusCard[] {
  try {
    const raw = localStorage.getItem(CACHE);
    return raw === null ? FOCUS_DEFAULT.slice() : cleanFocus(JSON.parse(raw));
  } catch {
    return FOCUS_DEFAULT.slice();
  }
}

function keep(v: FocusCard[]): void {
  try {
    localStorage.setItem(CACHE, JSON.stringify(v));
  } catch {
    /* not kept: the next start reads the settings table */
  }
}

/** The chosen cards in their order, shared by My Focus and the picker. */
export const focusCards = signal<FocusCard[]>(cached());

export async function loadFocus(): Promise<FocusCard[]> {
  const stored = await getSetting<unknown>(FOCUS_KEY, null);
  // A list saved before 1.10.0-alpha.64 has no Three for Today: the older steps below place their cards as before,
  // and Three for Today goes first at the end.
  const hadActions = Array.isArray(stored) && (stored as unknown[]).includes('actions');
  let v = Array.isArray(stored) && !hadActions ? cleanFocus(stored).filter((x) => x !== 'actions') : cleanFocus(stored);
  // A list saved before 1.10 gets the insight feed at the top, once; after that your choice stands.
  if (!(await getSetting<boolean>(FOCUS_FEED_KEY, false))) {
    if (Array.isArray(stored) && !v.includes('insights')) {
      v = ['insights', ...v];
      await setSetting(FOCUS_KEY, v);
    }
    await setSetting(FOCUS_FEED_KEY, true);
  }
  if (!(await getSetting<boolean>(FOCUS_WORKOUT_KEY, false))) {
    if (Array.isArray(stored) && !v.includes('workout')) {
      const at = v.indexOf('signals');
      v = at < 0 ? [...v, 'workout'] : [...v.slice(0, at + 1), 'workout', ...v.slice(at + 1)];
      await setSetting(FOCUS_KEY, v);
    }
    await setSetting(FOCUS_WORKOUT_KEY, true);
  }
  if (!(await getSetting<boolean>(FOCUS_METABOLISM_KEY, false))) {
    if (Array.isArray(stored) && !v.includes('metabolism')) {
      const at = v[0] === 'insights' ? 1 : 0;
      v = [...v.slice(0, at), 'metabolism', ...v.slice(at)];
      await setSetting(FOCUS_KEY, v);
    }
    await setSetting(FOCUS_METABOLISM_KEY, true);
  }
  if (!(await getSetting<boolean>(FOCUS_CARDIO_KEY, false))) {
    if (Array.isArray(stored) && !v.includes('cardio')) {
      const at = v.indexOf('workout');
      v = at < 0 ? [...v, 'cardio'] : [...v.slice(0, at + 1), 'cardio', ...v.slice(at + 1)];
      await setSetting(FOCUS_KEY, v);
    }
    await setSetting(FOCUS_CARDIO_KEY, true);
  }
  if (!(await getSetting<boolean>(FOCUS_PAIRS_KEY, false))) {
    // not for a coach-only list: Explore holds nothing personal
    if (Array.isArray(stored) && !v.includes('pairs') && !(v.length === 1 && v[0] === 'explore')) {
      const at = v[0] === 'insights' ? 1 : 0;
      v = [...v.slice(0, at), 'pairs', ...v.slice(at)];
      await setSetting(FOCUS_KEY, v);
    }
    await setSetting(FOCUS_PAIRS_KEY, true);
  }
  if (!(await getSetting<boolean>(FOCUS_NEXT_KEY, false))) {
    // not for a coach-only list, which has no capacity of its own
    if (Array.isArray(stored) && !v.includes('next') && !(v.length === 1 && v[0] === 'explore')) {
      const p = v.indexOf('pairs');
      const at = p >= 0 ? p + 1 : v[0] === 'insights' ? 1 : 0;
      v = [...v.slice(0, at), 'next', ...v.slice(at)];
      await setSetting(FOCUS_KEY, v);
    }
    await setSetting(FOCUS_NEXT_KEY, true);
  }
  // Three for Today was always on Today, under the briefing: in a list saved without it, it leads Your Top Three
  if (Array.isArray(stored) && !hadActions && !coachList(v)) {
    v = ['actions', ...v];
    await setSetting(FOCUS_KEY, v);
  }
  if (!(await getSetting<boolean>(FOCUS_DAY_KEY, false))) {
    // ... and Today in Motion, always on Today too, follows Your Top Three, once (1.10.0-alpha.64)
    if (Array.isArray(stored) && !(stored as unknown[]).includes('motion')) {
      const next = withDayCards(v);
      if (next.join() !== v.join()) {
        v = next;
        await setSetting(FOCUS_KEY, v);
      }
    }
    await setSetting(FOCUS_DAY_KEY, true);
  }
  if (v.join() !== focusCards.peek().join()) focusCards.value = v;
  keep(v);
  return v;
}

/** Kept in the settings table, so a backup carries it. */
export async function saveFocus(cards: FocusCard[]): Promise<void> {
  const v = cleanFocus(cards);
  await setSetting(FOCUS_KEY, v);
  // A list chosen now (Edit, onboarding) already knows the Metabolism and Cardio Load cards: they are added only to lists saved before them.
  await setSetting(FOCUS_METABOLISM_KEY, true);
  await setSetting(FOCUS_CARDIO_KEY, true);
  await setSetting(FOCUS_PAIRS_KEY, true);
  await setSetting(FOCUS_NEXT_KEY, true);
  await setSetting(FOCUS_DAY_KEY, true);
  focusCards.value = v;
  keep(v);
  touch();
}

/**
 * Today's switch (navigation blueprint, Phase 5 build 2, 1.10.0-alpha.42): Today | Week | Month, one tab and one
 * switch (boards 93 and 103). The seven tiles it replaced keep their addresses as screens one level down: the
 * briefing's Why (board 104), the guardrail (board 112), and Health Score, Body and Bio-age until Map takes them.
 */
export const TODAY_TABS = [
  { id: '', label: 'Today' },
  { id: 'week', label: 'Week' },
  { id: 'month', label: 'Month' }
] as const;

/**
 * Screens one level below Today. Health Score, Body and Bio-age moved to Map in navigation build 3
 * (1.10.0-alpha.43); their old addresses lead there (src/app/nav.ts). By Sport (board 120) since 1.10.0-alpha.51.
 */
export const TODAY_SUBS = ['readiness', 'guardrail', 'sport', 'share', 'cardio'] as const;

export type TodayTab = (typeof TODAY_TABS)[number]['id'] | (typeof TODAY_SUBS)[number];

export function todayTab(sub: string): TodayTab | null {
  if ((TODAY_SUBS as readonly string[]).includes(sub)) return sub as TodayTab;
  return (TODAY_TABS.find((t) => t.id === sub)?.id ?? null) as TodayTab | null;
}
