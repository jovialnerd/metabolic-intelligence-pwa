import { signal } from '@preact/signals';
import { personalDb } from './personal';
import { DEFAULT_CHOICE, type StackChoice } from '../stack/active';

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
  stackChoice.value = await getSetting('stack.choice', DEFAULT_CHOICE);
}

export async function saveStackChoice(c: StackChoice): Promise<void> {
  stackChoice.value = c;
  await setSetting('stack.choice', c);
}

/** Bumped after any change to personal data, so screens reload what they show. */
export const dataVersion = signal(0);
export const touch = () => {
  dataVersion.value++;
};
