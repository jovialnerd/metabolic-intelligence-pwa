import { withDayCards, type FocusCard, type InsightFocus } from '../today/focus';
import type { Ask, Goal, Setup } from './rules';

/**
 * What each onboarding pick sets (design board 58), kept out of the start-up bundle: onboarding, the card picker
 * and the insight feed load it.
 */

export const GOAL_IDS: readonly Goal[] = ['athlete', 'longevity', 'everyday', 'coach'];

interface TagRule {
  label: string;
  /** Moves these cards to the front of the pick's cards, in this order: "first" wins over "up". */
  cards?: FocusCard[];
  rank?: 'first' | 'up';
  /** Puts this insight first among the pick's insight cards in My Focus. */
  insight?: InsightFocus;
  /** Puts this ask first. */
  ask?: Ask;
}

export interface GoalRule {
  /** The card title, in the first person (board 54's "Plain outcomes"). */
  title: string;
  /** The category name it stands for. */
  category: string;
  sub: string;
  /** What the app does for it, in one line (design board 72, 1.10.0-alpha.31). */
  tagline: string;
  /** In one line, what the goal depends on (the science thread: shown when the card is picked). */
  dependsOn: string;
  /** My Focus starts with these, in order. */
  cards: FocusCard[];
  /** Insight cards placed in My Focus after the cards. */
  pinned: InsightFocus[];
  /** Insights that lead the feed. */
  insights: InsightFocus[];
  asks: Ask[];
  science: boolean;
  tags: Record<string, TagRule>;
}

export const GOALS: Record<Goal, GoalRule> = {
  athlete: {
    title: 'I train or compete in a sport',
    category: 'Competitive & court/field athlete',
    sub: 'Matches, races or training blocks: performance now, recovery between sessions, and staying in the game for years.',
    tagline: 'Yesterday’s sleep and fuel, lined up with today’s performance.',
    dependsOn: 'Depends on power, recovery between matches, and sleep.',
    cards: ['plan', 'readiness', 'workout', 'cardio', 'week', 'signals'],
    pinned: ['matchday', 'jump'],
    insights: ['matchday', 'matches', 'jump', 'recovery'],
    asks: ['watch'],
    science: false,
    tags: {
      sport: { label: 'Court / beach / field sport' },
      power: { label: 'Power & speed', insight: 'jump' },
      mix: { label: 'Power + endurance', insight: 'recovery' }
    }
  },
  longevity: {
    title: 'I track my biomarkers and aging',
    category: 'Longevity & biomarker tracker',
    sub: 'Focused on biological age, lab panels, cellular pathways and long-term healthspan.',
    tagline: 'How your biomarkers connect to how you age.',
    dependsOn: 'Depends on blood sugar, inflammation, blood vessels and muscle.',
    // Biological Age lives in Home › Health since 1.10.0-alpha.70 (labs and scans leave the new lists)
    cards: ['insights', 'body', 'signals', 'flags'],
    pinned: [],
    insights: ['glucose', 'lipids', 'crp', 'bp', 'pwv', 'visceral', 'muscle'],
    asks: ['labs', 'scan', 'supplements'],
    science: true,
    tags: {
      labs: { label: 'Blood & lab panels', ask: 'labs' },
      dexa: { label: 'DEXA / body composition', cards: ['body'], rank: 'first', ask: 'scan' },
      ages: { label: 'Biological age models' },
      timing: { label: 'Supplement & habit timing', cards: ['plan', 'flags'], rank: 'up' }
    }
  },
  everyday: {
    title: 'I want more energy and fitness',
    category: 'Everyday energy, fitness & resilience',
    sub: 'Practical daily routines for steadier energy, sleep, strength and healthy aging.',
    tagline: 'Your watch, scale and labs, beside published reference values.',
    dependsOn: 'Depends on sleep, regular activity and fitness.',
    cards: ['readiness', 'line', 'signals', 'week'],
    pinned: [],
    insights: ['sleeptime', 'sleepreg', 'recovery', 'fitness'],
    asks: ['watch'],
    science: false,
    tags: {
      strength: { label: 'Strength & conditioning', cards: ['week'], rank: 'up' },
      sleep: { label: 'Better sleep & recovery', cards: ['signals'], rank: 'first' },
      food: { label: 'Nutrition & meal habits', cards: ['plan'], rank: 'up' },
      span: { label: 'General healthspan' }
    }
  },
  coach: {
    title: 'I coach or advise others',
    category: 'Coach, trainer or practitioner',
    sub: 'Explore the playbooks and the science behind them. Tools for working with clients come later.',
    tagline: 'The map, and the study behind every number.',
    dependsOn: 'The playbooks, the day-type plans and the science behind them.',
    cards: ['explore'],
    pinned: [],
    insights: [],
    asks: [],
    science: true,
    tags: {
      sc: { label: 'Strength & conditioning coach' },
      health: { label: 'Sport / health coach' },
      explore: { label: 'Exploring the framework' }
    }
  }
};

/** Goals a setup can pick (1.10.0-alpha.33: three, was two); the first is main. */
export const MAX_PICKS = 3;

/** Focus tags a pick can have (1.10.0-alpha.32: three, was two); every goal has three or four. */
export const MAX_TAGS = 3;

/** Not sure yet: the Everyday set. */
const effective = (picks: Goal[]): Goal[] => (picks.length ? picks : ['everyday']);

const moveFront = <T>(list: T[], x: T): T[] => [x, ...list.filter((y) => y !== x)];

/** A pick's cards with its focus tags applied: "up" moves first, then "first", so "first" ends on top. */
export function cardsFor(pick: Goal, tags: string[] = []): FocusCard[] {
  const rule = GOALS[pick];
  let cards = rule.cards.slice();
  const chosen = tags.map((t) => rule.tags[t]).filter((t): t is TagRule => !!t?.cards);
  for (const rank of ['up', 'first'] as const) {
    for (const t of chosen.filter((x) => x.rank === rank)) for (const c of t.cards!.slice().reverse()) cards = moveFront(cards, c);
  }
  return cards;
}

/** A pick's insight cards for My Focus, with its tags applied (the tag's insight first, added if not there). */
export function pinnedFor(pick: Goal, tags: string[] = []): InsightFocus[] {
  let list = GOALS[pick].pinned.slice();
  for (const t of tags) {
    const ins = GOALS[pick].tags[t]?.insight;
    if (ins) list = moveFront(list, ins);
  }
  return list;
}

/**
 * The cards My Focus starts with: the main pick's cards, then each other pick's first two not already there (in the
 * order picked), then the insight cards of all of them. With Coach and other picks, they set the cards and Coach adds
 * its shortcuts card at the end. Up to three picks (1.10.0-alpha.33; two before).
 */
export function focusFor(s: Pick<Setup, 'picks' | 'tags'>): FocusCard[] {
  const picks = effective(s.picks);
  const coach = picks.includes('coach');
  const personal = picks.filter((p) => p !== 'coach');
  if (!personal.length) return ['explore'];
  const [main, ...others] = personal as [Goal, ...Goal[]];
  // Yesterday → Today leads every personal list (board 79, 1.10.0-alpha.47), then Do Next (board 93, 1.10.0-alpha.49)
  const out: FocusCard[] = ['pairs', 'next', ...cardsFor(main, s.tags[main]).filter((c) => c !== 'pairs' && c !== 'next')];
  for (const other of others) for (const c of cardsFor(other, s.tags[other]).filter((c) => !out.includes(c)).slice(0, 2)) out.push(c);
  for (const p of personal) for (const i of pinnedFor(p, s.tags[p])) if (!out.includes(i)) out.push(i);
  if (coach && !out.includes('explore')) out.push('explore');
  // Three for Today leads, Today in Motion follows Your Top Three (board 157, 1.10.0-alpha.64)
  return withDayCards(out);
}

/** The insights that lead the feed: the main pick's, then the others' in the order picked. */
export function feedPrefs(s: Setup | null): InsightFocus[] {
  if (!s || s.kept) return [];
  const out: InsightFocus[] = [];
  for (const p of effective(s.picks)) for (const i of GOALS[p].insights) if (!out.includes(i)) out.push(i);
  return out;
}

/** Show the science starts on if any pick has it on; off for "Not sure". */
export function scienceDefault(picks: Goal[]): boolean {
  return picks.some((p) => GOALS[p].science);
}

/** The first things to ask for: main pick's first, nothing twice; a tag's ask leads. */
export function asksFor(s: Pick<Setup, 'picks' | 'tags'>): Ask[] {
  const out: Ask[] = [];
  const lead: Ask[] = [];
  for (const p of effective(s.picks)) {
    for (const t of s.tags[p] ?? []) {
      const a = GOALS[p].tags[t]?.ask;
      if (a && !lead.includes(a)) lead.push(a);
    }
    for (const a of GOALS[p].asks) if (!out.includes(a)) out.push(a);
  }
  return [...lead, ...out.filter((a) => !lead.includes(a))];
}

/** What step 2 asks, from the picks. Coach alone asks nothing personal. */
export function questionsFor(picks: Goal[]): { person: boolean; sports: boolean; week: 'full' | 'training' | null; times: boolean } {
  const eff = effective(picks);
  const person = eff.some((p) => p !== 'coach');
  const athlete = eff.includes('athlete');
  const everyday = eff.includes('everyday');
  return { person, sports: athlete, week: athlete ? 'full' : everyday ? 'training' : null, times: everyday };
}

