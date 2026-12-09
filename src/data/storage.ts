import { signal } from '@preact/signals';

export type PersistState = 'unknown' | 'persisted' | 'not-persisted' | 'unsupported';

export const persistState = signal<PersistState>('unknown');
export const storageEstimate = signal<{ usageMb: number; quotaMb: number } | null>(null);

/**
 * Asks the browser to keep this app's data from being cleared under storage
 * pressure. Browsers decide by heuristics (on iPhone, being installed to the
 * Home Screen matters), so the result is shown to the user, not assumed.
 */
export async function requestPersistence(): Promise<PersistState> {
  const s = navigator.storage;
  if (!s || !s.persist || !s.persisted) {
    persistState.value = 'unsupported';
    return persistState.value;
  }
  const already = await s.persisted();
  const granted = already || (await s.persist());
  persistState.value = granted ? 'persisted' : 'not-persisted';
  if (s.estimate) {
    const e = await s.estimate();
    storageEstimate.value = {
      usageMb: Math.round(((e.usage ?? 0) / 1e6) * 10) / 10,
      quotaMb: Math.round((e.quota ?? 0) / 1e6)
    };
  }
  return persistState.value;
}
