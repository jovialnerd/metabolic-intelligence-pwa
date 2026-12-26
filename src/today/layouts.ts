import { signal } from '@preact/signals';
import { getSetting, setSetting, touch } from '../data/settings';
import type { Setup } from '../setup/rules';
import type { FocusCard } from './focus';

/**
 * Opening Today, Option B (board 160; Nova, 23 December; 1.10.0-alpha.65): layouts by profile. A layout fixes the top
 * of Today; your other cards follow in your own order, and you can hide them or move them down. Picked from the
 * answers at the start until you choose one in You › Today's Layout or Edit Today. The morning card, and anything to
 * do with safety (feeling unwell, values to watch, this morning's guardrail), always come first.
 */
export type LayoutId = 'athlete' | 'longevity' | 'busy' | 'coach';

export interface Layout {
  name: string;
  sub: string;
  /** The cards at the top, in order, under the morning card. */
  top: FocusCard[];
  /** Whether your other cards follow ('yours') or none do (the coach layout: no personal scores). */
  rest: 'yours' | 'none';
}

export const LAYOUT_IDS: readonly LayoutId[] = ['athlete', 'longevity', 'busy', 'coach'];

export const LAYOUTS: Record<LayoutId, Layout> = {
  athlete: { name: 'Athlete', sub: 'Readiness and load first', top: ['actions', 'cardio', 'signals'], rest: 'yours' },
  // Biological Age left the top in 1.10.0-alpha.70: labs and scans live in Home › Health (Nova, 24 December)
  longevity: { name: 'Healthy long life', sub: 'The long view first', top: ['priorities', 'next', 'signals'], rest: 'yours' },
  busy: { name: 'Busy mornings', sub: 'The check-in and three actions, nothing else above the fold', top: ['actions'], rest: 'yours' },
  coach: { name: 'Coach', sub: 'The framework, no personal scores', top: ['explore'], rest: 'none' }
};

export const isLayout = (v: unknown): v is LayoutId => typeof v === 'string' && (LAYOUT_IDS as readonly string[]).includes(v);

/** The layout the start-up answers give: the main goal; a setup kept simple, or none, gets Busy mornings. */
export function layoutFor(st: Setup | null): LayoutId {
  const main = st?.picks[0];
  return main === 'athlete' ? 'athlete' : main === 'longevity' ? 'longevity' : main === 'coach' ? 'coach' : 'busy';
}

/** A layout's top in this build: Today's Priorities comes from the Playbook, which only staging builds carry. */
export function layoutTop(id: LayoutId, lifestyle: boolean): FocusCard[] {
  return LAYOUTS[id].top.filter((c) => lifestyle || c !== 'priorities');
}

/**
 * Today's cards under a layout: its top, then your cards that are not in it, in your order. On a day this morning's
 * guardrail shows, Three for Today comes first, above the layout's top, wherever it was (safety first).
 * `shown` is your list after Calm mode; `calmHidden` says which cards Calm mode leaves off, the top's included.
 */
export function layoutCards(id: LayoutId, shown: readonly FocusCard[], o: { guardToday: boolean; lifestyle: boolean; calmHidden?: readonly FocusCard[] }): { top: FocusCard[]; rest: FocusCard[] } {
  const hide = new Set(o.calmHidden ?? []);
  let top = layoutTop(id, o.lifestyle).filter((c) => !hide.has(c));
  let rest = LAYOUTS[id].rest === 'none' ? [] : shown.filter((c) => !top.includes(c));
  if (o.guardToday && LAYOUTS[id].rest !== 'none' && !top.includes('actions')) {
    top = ['actions', ...top];
    rest = rest.filter((c) => c !== 'actions');
  } else if (o.guardToday && top.includes('actions') && top[0] !== 'actions') {
    top = ['actions', ...top.filter((c) => c !== 'actions')];
  }
  return { top, rest };
}

/**
 * Your list after Edit Today changed the cards below a layout's top: the top's cards keep their places in your list
 * (another layout may put them lower), the others take the new order; added cards go at the end.
 */
export function mergeRest(list: readonly FocusCard[], top: readonly FocusCard[], rest: readonly FocusCard[]): FocusCard[] {
  const next = [...rest];
  const out: FocusCard[] = [];
  for (const c of list) {
    if (top.includes(c)) out.push(c);
    else if (next.length) out.push(next.shift()!);
  }
  return [...out, ...next];
}

export const LAYOUT_KEY = 'today.layout';

/** The layout you chose; null until you choose one, and then the answers at the start decide. */
export const chosenLayout = signal<LayoutId | null>(null);

export async function loadLayout(): Promise<LayoutId | null> {
  const v = await getSetting<unknown>(LAYOUT_KEY, null);
  chosenLayout.value = isLayout(v) ? v : null;
  return chosenLayout.value;
}

export async function saveLayout(id: LayoutId): Promise<void> {
  await setSetting(LAYOUT_KEY, id);
  chosenLayout.value = id;
  touch();
}

/** The layout Today uses now. */
export const layoutNow = (st: Setup | null): LayoutId => chosenLayout.value ?? layoutFor(st);
