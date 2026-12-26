/** The app's places and the bar, without the browser: the router uses this, and the unit tests read it directly. */
/** Every screen the hash can name (#/today, #/markers/import…). Train, Stack and Markers keep their addresses inside Plan and Map. */
export const TABS = ['today', 'train', 'stack', 'markers', 'library'] as const;
export type Tab = (typeof TABS)[number];

/**
 * 1.10.0-alpha.30, navigation build 1: four places in the bar (Today, Plan, Map, Library) and an Add button beside it.
 * Plan holds the day plan, Train and Stack; Map is Markers; You (the avatar) holds settings; Inbox (the bell) the warnings.
 * Insights is a screen of its own: a sixth item on wide screens, reached from Today on a phone.
 */
export type Route = Tab | 'insights' | 'plan' | 'you' | 'inbox' | 'search';
export const ROUTES: readonly string[] = [...TABS, 'insights', 'plan', 'you', 'inbox', 'search'];

/** The four places in the bar, and the screens each one covers. */
export const BAR = [
  // Home (Phase 13, 1.10.0-alpha.70): Today's feed under its new name, with the group tiles; the Stack is Home ›
  // Nutrition's, and the Playbook (still at #/plan/playbook) Home › Playbook's, so both light Home
  { id: 'today', label: 'Home', href: '#/today', covers: ['today', 'insights', 'you', 'inbox', 'stack'] },
  { id: 'plan', label: 'Plan', href: '#/plan', covers: ['plan', 'train'] },
  { id: 'map', label: 'Map', href: '#/markers', covers: ['markers'] },
  // Search and ask (navigation build 4) sits with the Library, as on board 98
  { id: 'library', label: 'Library', href: '#/library', covers: ['library', 'search'] }
] as const satisfies readonly { id: string; label: string; href: string; covers: readonly Route[] }[];
export type BarItem = (typeof BAR)[number]['id'];

export function barItemFor(r: Route, sub = ''): BarItem {
  if (r === 'plan' && (sub === 'playbook' || sub === 'action')) return 'today';
  return BAR.find((b) => (b.covers as readonly Route[]).includes(r))?.id ?? 'today';
}

/** Old addresses that moved in navigation builds 1 and 3. Bookmarks, shortcuts and old links all keep working. */
const MOVED: Record<string, string> = {
  'today/settings': '#/you',
  'today/plan': '#/plan',
  // navigation build 3 (1.10.0-alpha.43): Health Score, Body and Bio-age in Map; Metabolism's list is Map › Categories
  'today/health': '#/markers/caps',
  'today/body': '#/markers/body',
  'today/bioage': '#/markers/bioage',
  'markers/metabolism': '#/markers/cats/all'
};

/** The same, where the old address carried a third part: a capacity's place in the list, a category's number. */
const MOVED_ITEM: Record<string, string> = {
  'today/health': '#/markers/cap/',
  'markers/metabolism': '#/markers/cat/'
};

export function movedTo(hash: string): string | null {
  const parts = hash.replace(/^#\/?/, '').split('/');
  const key = parts.slice(0, 2).join('/');
  const item = parts[2];
  if (item && MOVED_ITEM[key]) return MOVED_ITEM[key] + item;
  return MOVED[key] ?? null;
}

