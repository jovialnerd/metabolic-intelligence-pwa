import { signal } from '@preact/signals';
import { personalDb } from './personal';
import { DEFAULT_CHOICE, type StackChoice, type StackKeep } from '../stack/active';

/** Small app settings kept in the personal database's settings table. */
export async function getSetting<T>(key: string, fallback: T): Promise<T> {
  const r = await personalDb().settings.get(key);
  return r === undefined ? fallback : (r.value as T);
}

export async function setSetting(key: string, value: unknown): Promise<void> {
  await personalDb().settings.put({ key, value });
}

/** The Stack builder's choice, shared by Stack, Today and Change a dose. */
export const stackChoice = signal<StackChoice>(DEFAULT_CHOICE);

export async function loadStackChoice(): Promise<void> {
  const [c, keep] = await Promise.all([getSetting<StackChoice>('stack.choice', DEFAULT_CHOICE), getSetting<StackKeep | null>(KEEP_KEY, null)]);
  stackChoice.value = { mode: c.mode, gate: c.gate, keep };
}

/** Saves the mode and gate; the kept-from-the-previous-pack record has its own setting (src/stack/keep.ts). */
export async function saveStackChoice(c: StackChoice): Promise<void> {
  stackChoice.value = { ...c, keep: stackChoice.value.keep ?? null };
  await setSetting('stack.choice', { mode: c.mode, gate: c.gate });
}

export const KEEP_KEY = 'stack.keep';

/** Bumped after any change to personal data, so screens reload what they show. */
export const dataVersion = signal(0);
export const touch = () => {
  dataVersion.value++;
};

const reads = new Map<string, { v: number; p: Promise<unknown> }>();
/**
 * One read per key and data version: screens that show the same rows (Today has several) share one
 * IndexedDB query instead of each running its own after every save.
 */
export function shared<T>(key: string, load: () => Promise<T>): Promise<T> {
  const v = dataVersion.peek();
  const hit = reads.get(key);
  if (hit && hit.v === v) return hit.p as Promise<T>;
  const p = load();
  reads.set(key, { v, p });
  return p;
}

