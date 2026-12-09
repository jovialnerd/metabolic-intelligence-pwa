import { signal } from '@preact/signals';

export const TABS = ['today', 'train', 'stack', 'markers', 'library'] as const;
export type Tab = (typeof TABS)[number];

function parts(): string[] {
  return window.location.hash.replace(/^#\/?/, '').split('/');
}

function readTab(): Tab {
  const name = parts()[0] ?? '';
  return (TABS as readonly string[]).includes(name) ? (name as Tab) : 'today';
}

/** Hash routing (#/today, #/markers/import…) so any static server works without rewrite rules. */
export const route = signal<Tab>(readTab());

/** The page inside a tab, e.g. "import" for #/markers/import; empty on the tab's main page. */
export const subroute = signal<string>(parts()[1] ?? '');

export function startRouter(): void {
  window.addEventListener('hashchange', () => {
    route.value = readTab();
    subroute.value = parts()[1] ?? '';
    window.scrollTo(0, 0);
  });
}
