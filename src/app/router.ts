import { signal } from '@preact/signals';
import { movedTo, ROUTES, type Route } from './nav';

export { BAR, barItemFor, movedTo, TABS, type BarItem, type Route, type Tab } from './nav';

function parts(): string[] {
  return window.location.hash.replace(/^#\/?/, '').split('/');
}

function readTab(): Route {
  const name = parts()[0] ?? '';
  return ROUTES.includes(name) ? (name as Route) : 'today';
}

/** Replaces a moved address in place, so Back does not return to it. */
function redirect(): void {
  const to = movedTo(window.location.hash);
  if (to) history.replaceState(history.state, '', to);
}

redirect();

/** Hash routing (#/today, #/markers/import…) so any static server works without rewrite rules. */
export const route = signal<Route>(readTab());

/** The page inside a tab, e.g. "import" for #/markers/import; empty on the tab's main page. */
export const subroute = signal<string>(parts()[1] ?? '');

/** A third segment, e.g. the ingredient id in #/stack/change/I07. */
export const subparam = signal<string>(decodeURIComponent(parts()[2] ?? ''));

export function startRouter(): void {
  window.addEventListener('hashchange', () => {
    redirect();
    route.value = readTab();
    subroute.value = parts()[1] ?? '';
    subparam.value = decodeURIComponent(parts()[2] ?? '');
    window.scrollTo(0, 0);
  });
}
