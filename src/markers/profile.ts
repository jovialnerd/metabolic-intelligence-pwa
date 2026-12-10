import { signal } from '@preact/signals';
import { getSetting, setSetting, touch } from '../data/settings';
import { daysBetween } from './dates';

/** What bio-age methods need about the person. Stored on this device only. */
export interface Profile {
  /** What to call the person in the Today greeting (optional, first name or nickname). */
  name?: string;
  /** A small square photo for the Today greeting (JPEG data URL, about 160 px), kept on this phone only. */
  photo?: string;
  /** YYYY-MM-DD; a day of 01 is fine when only the month is known. */
  birthDate?: string;
  sex?: 'male' | 'female';
  /** Age as entered in the old dashboard, and the day it was imported (used until a birth date is entered). */
  ageAt?: { age: number; on: string };
}

export const PROFILE_KEY = 'profile';
export const profile = signal<Profile>({});

export async function loadProfile(): Promise<Profile> {
  profile.value = await getSetting<Profile>(PROFILE_KEY, {});
  return profile.value;
}

export async function saveProfile(p: Profile): Promise<void> {
  await setSetting(PROFILE_KEY, p);
  profile.value = p;
  touch();
}

/** Age in years (with decimals) on a day; null when neither a birth date nor an imported age is known. */
export function ageOn(p: Profile, day: string): number | null {
  if (p.birthDate) return daysBetween(p.birthDate, day) / 365.25;
  if (p.ageAt) return p.ageAt.age + daysBetween(p.ageAt.on, day) / 365.25;
  return null;
}
