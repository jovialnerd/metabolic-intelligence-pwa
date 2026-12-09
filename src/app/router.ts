import { signal } from '@preact/signals';

export const TABS = ['today', 'train', 'stack', 'markers', 'library'] as const;
export type Tab = (typeof TABS)[number];

function readTab(): Tab {
  const name = window.location.hash.replace(/^#\/?/, '').split('/')[0] ?? '';
  return (TABS as readonly string[]).includes(name) ? (name as Tab) : 'today';
}

/** Hash routing (#/today, #/stack…) so any static server works without rewrite rules. */
export const route = signal<Tab>(readTab());

export function startRouter(): void {
  window.addEventListener('hashchange', () => {
    route.value = readTab();
    window.scrollTo(0, 0);
  });
}
