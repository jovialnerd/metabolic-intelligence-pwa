import { signal } from '@preact/signals';

export const TABS = ['today', 'train', 'stack', 'markers', 'library'] as const;
export type Tab = (typeof TABS)[number];

function parts(): string[] {
  return window.location.hash.replace(/^#\/?/, '').split('/');
}

/** Insights is a screen of its own: a sixth nav item on wide screens, reached from Today on a phone. */
export type Route = Tab | 'insights';

function readTab(): Route {
  const name = parts()[0] ?? '';
  return (TABS as readonly string[]).includes(name) || name === 'insights' ? (name as Route) : 'today';
}

/** Hash routing (#/today, #/markers/import…) so any static server works without rewrite rules. */
export const route = signal<Route>(readTab());

/** The page inside a tab, e.g. "import" for #/markers/import; empty on the tab's main page. */
export const subroute = signal<string>(parts()[1] ?? '');

/** A third segment, e.g. the ingredient id in #/stack/change/I07. */
export const subparam = signal<string>(decodeURIComponent(parts()[2] ?? ''));

export function startRouter(): void {
  window.addEventListener('hashchange', () => {
    route.value = readTab();
    subroute.value = parts()[1] ?? '';
    subparam.value = decodeURIComponent(parts()[2] ?? '');
    window.scrollTo(0, 0);
  });
}
