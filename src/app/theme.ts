import { signal } from '@preact/signals';

/**
 * Light (Coastal) or dark (Withings-style, v1.7; it replaced Evening). "auto" follows the phone: the stylesheet switches by
 * itself with prefers-color-scheme, so nothing flashes; Light or Dark pins it with
 * data-theme on <html>. A device preference, kept in this browser only.
 */
export type ThemeChoice = 'auto' | 'light' | 'dark';

const KEY = `mi-${import.meta.env.MODE}-theme`;
const BAR: Record<'light' | 'dark', string> = { light: '#1B5FA6', dark: '#111111' };

function read(): ThemeChoice {
  try {
    const v = localStorage.getItem(KEY);
    return v === 'light' || v === 'dark' ? v : 'auto';
  } catch {
    return 'auto';
  }
}

export const themeChoice = signal<ThemeChoice>(read());

const darkQuery = () => (typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme: dark)') : null);

export function resolvedTheme(c: ThemeChoice = themeChoice.value): 'light' | 'dark' {
  return c === 'auto' ? (darkQuery()?.matches ? 'dark' : 'light') : c;
}

export function applyTheme(): void {
  const root = document.documentElement;
  const c = themeChoice.value;
  if (c === 'auto') delete root.dataset.theme;
  else root.dataset.theme = c;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', BAR[resolvedTheme(c)]);
}

export function setTheme(c: ThemeChoice): void {
  try {
    if (c === 'auto') localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, c);
  } catch {
    /* not kept: this visit still follows the choice */
  }
  themeChoice.value = c;
  applyTheme();
}

export function startTheme(): void {
  applyTheme();
  darkQuery()?.addEventListener?.('change', () => {
    if (themeChoice.value === 'auto') applyTheme();
  });
}
