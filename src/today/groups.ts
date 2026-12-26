import type { FocusCard } from './focus';
import type { HeadFamily } from '../ui/head-icons';

/**
 * Home and its six groups (Phase 13, boards 171–172; Nova, 24 December; 1.10.0-alpha.70): the logical groups of
 * cards are tiles at the top of Home, each opening a page one level down (#/today/group/<id>) with the group's cards
 * in full. A card's details open the same page as before, so no page is copied. My Focus stays below the tiles,
 * and any card from any group can still be picked there.
 */
export type GroupId = 'readiness' | 'health' | 'body' | 'nutrition' | 'capabilities' | 'playbook';

export interface Group {
  id: GroupId;
  name: string;
  /** The head-icon family (src/ui/head-icons.tsx), or the person icon for Body. */
  icon: HeadFamily | 'person' | 'gauge';
  tone: string;
  note: string;
  /** The note where the lifestyle layer is (staging), when it adds a card. */
  lifestyleNote?: string;
  /** The group's cards, in order (My Focus cards and insight cards alike). */
  cards: FocusCard[];
  /** Screens of their own the group leads to, after its cards. */
  links?: { label: string; sub: string; href: string; testid: string }[];
  /** The Playbook belongs to the lifestyle layer, which only staging builds carry. */
  lifestyle?: boolean;
}

export const GROUPS: readonly Group[] = [
  {
    id: 'readiness', name: 'Readiness', icon: 'heart', tone: 'tone-pulse',
    note: 'Recovery, sleep, the weekly test and how you feel',
    cards: ['recovery', 'feeldata', 'sleeptime', 'sleepreg', 'ortho', 'readiness', 'signals', 'pairs', 'feel']
  },
  {
    id: 'health', name: 'Health', icon: 'blood', tone: 'tone-pink',
    note: 'Labs, blood pressure and arterial stiffness, and Biological Age',
    lifestyleNote: 'Labs, blood pressure and arterial stiffness, Biological Age, and the Glycation Map',
    // the Glycation Map's card shows only with the lifestyle layer (Phase 14, 1.10.0-alpha.73)
    cards: ['healthsum', 'glycation', 'bioage', 'glucose', 'lipids', 'crp', 'bp', 'pwv', 'metabolism']
  },
  {
    id: 'body', name: 'Body', icon: 'person', tone: 'tone-teal',
    note: 'Body composition, visceral fat, muscle and skin',
    // the skin AGE reading beside the selfie Skin check (Nova, 25 December; 1.10.0-alpha.75)
    cards: ['body', 'visceral', 'muscle', 'skin' as FocusCard, 'skinage']
  },
  {
    id: 'nutrition', name: 'Nutrition', icon: 'food', tone: 'tone-amber',
    note: 'Your stack, its dose windows and upper limits, your usual diet, and how you buy and cook',
    // buying, cooking and organic or not (Phase 15, board 176; 1.10.0-alpha.74)
    cards: ['plan', 'flags', 'buying', 'cooking', 'organic'],
    links: [
      { label: 'Your Stack', sub: 'Supplements and superfoods, doses and timing', href: '#/stack', testid: 'group-link-stack' },
      { label: 'Usual Diet', sub: 'What you eat on most days, as daily averages', href: '#/markers/profile/diet', testid: 'group-link-diet' }
    ]
  },
  {
    id: 'capabilities', name: 'Capabilities', icon: 'gauge', tone: 'tone-moon',
    note: 'Your eight capacities, aerobic fitness and jump power',
    cards: ['health', 'fitness', 'jump']
  },
  {
    id: 'playbook', name: 'Playbook', icon: 'evidence', tone: 'tone-sleep', lifestyle: true,
    note: 'What to do first for your goals, the day’s line and the framework',
    cards: ['priorities', 'line', 'explore'],
    links: [{ label: 'Your Playbook', sub: 'Every action, ranked for you', href: '#/plan/playbook', testid: 'group-link-playbook' }]
  }
];

/** The groups this build shows: the Playbook only where the lifestyle layer is. */
export function groupsFor(lifestyle: boolean): Group[] {
  return GROUPS.filter((g) => lifestyle || !g.lifestyle);
}

export function groupById(id: string, lifestyle: boolean): Group | null {
  return groupsFor(lifestyle).find((g) => g.id === id) ?? null;
}

/** Plan › Train holds the training insight cards (Nova, 24 December): Training Week, Match Exposure, Match Day. */
export const TRAIN_INSIGHTS: FocusCard[] = ['trainweek', 'matches', 'matchday'];
