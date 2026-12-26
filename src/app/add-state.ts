import { signal } from '@preact/signals';

/**
 * Add's open state (1.10.0-alpha.30), in the start-up bundle: the sheet itself and its styles load on first use.
 * One history entry while it is open, so the phone's Back closes the sheet instead of leaving the screen.
 */
export const addOpen = signal(false);

let pushed = false;

export function openAdd(): void {
  if (addOpen.value) return;
  addOpen.value = true;
  // one history entry, so the phone's Back closes the sheet instead of leaving the screen
  history.pushState({ miAdd: true }, '');
  pushed = true;
}

export function closeAdd(): void {
  if (!addOpen.value) return;
  addOpen.value = false;
  if (pushed) {
    pushed = false;
    history.back();
  }
}

/** A tile takes the sheet's place in history, so Back from that screen returns to where Add was opened. */
export function leaveTo(href: string): void {
  addOpen.value = false;
  pushed = false;
  location.replace(href);
}

if (typeof window !== 'undefined') {
  window.addEventListener('popstate', () => {
    pushed = false;
    addOpen.value = false;
  });
  // any change of screen closes it (a tile replaces the sheet's entry first, see leaveTo)
  window.addEventListener('hashchange', () => {
    pushed = false;
    addOpen.value = false;
  });
}

