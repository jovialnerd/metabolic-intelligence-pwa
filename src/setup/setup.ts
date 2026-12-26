import { signal } from '@preact/signals';
import { personalDb } from '../data/personal';
import { getSetting, setSetting, touch } from '../data/settings';
import { KEPT, type Setup } from './rules';

/**
 * Onboarding's state on this phone (1.10.0-alpha.21). The setup itself lives in the settings table, so a backup
 * carries it; a mark on this device (localStorage) lets the app decide on the first frame that onboarding is done.
 * Onboarding shows only on a fresh install: a phone that already has data keeps its setup and never sees it.
 */

export const SETUP_KEY = 'setup';
export const SCIENCE_KEY = 'display.science';
const MODE = import.meta.env.MODE;
/** "done" once onboarding finished, or once this phone was found to have data already. */
export const SETUP_MARK = `mi-${MODE}-setup`;
const SCIENCE_CACHE = `mi-${MODE}-science`;

function readLocal(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeLocal(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* not kept: the next start checks the database again */
  }
}

/** The setup, once read: null before onboarding ran (or before it is read). */
export const setup = signal<Setup | null>(null);

/**
 * Show the science: terms like RFD, mTOR or PhenoAge beside the plain words.
 * A free display setting. A phone set up before onboarding keeps it on, so nothing it shows changes.
 */
export const scienceOn = signal<boolean>(readLocal(SCIENCE_CACHE) !== 'off');

export async function loadSetup(): Promise<Setup | null> {
  const [s, sci] = await Promise.all([getSetting<Setup | null>(SETUP_KEY, null), getSetting<boolean | null>(SCIENCE_KEY, null)]);
  setup.value = s;
  const on = sci ?? true;
  if (on !== scienceOn.peek()) scienceOn.value = on;
  writeLocal(SCIENCE_CACHE, on ? 'on' : 'off');
  return s;
}

export async function saveSetup(s: Setup): Promise<void> {
  await setSetting(SETUP_KEY, s);
  setup.value = s;
  writeLocal(SETUP_MARK, 'done');
  touch();
}

export async function setScience(on: boolean): Promise<void> {
  await setSetting(SCIENCE_KEY, on);
  scienceOn.value = on;
  writeLocal(SCIENCE_CACHE, on ? 'on' : 'off');
  touch();
}

/** True once this device knows onboarding is done (no database read needed). */
export const setupMarked = (): boolean => readLocal(SETUP_MARK) === 'done';

/** Whether this phone holds anything a person entered or imported. */
export async function hasData(): Promise<boolean> {
  const db = personalDb();
  const tables = [db.markerLogs, db.sessions, db.checkIns, db.doseLog, db.stackConfig, db.imports] as const;
  for (const t of tables) if ((await t.count()) > 0) return true;
  const profile = await getSetting<Record<string, unknown> | null>('profile', null);
  if (profile && Object.keys(profile).length) return true;
  const week = await getSetting<Record<string, unknown> | null>('train.week', null);
  return !!week && Object.keys(week).length > 0;
}

/** The route onboarding runs at; Change in My Focus and Settings opens it again. */
export const SETUP_ROUTE = '#/today/setup';

/**
 * At start: reads the setup, and opens onboarding only on a fresh install that opened on Today. A phone with
 * data is marked as having kept its setup, so it is never asked.
 */
let settled: Promise<void> | null = null;

/** Resolves once the start-up check has run (the Android app's first sync waits for it). */
export const setupSettled = (): Promise<void> => settled ?? Promise.resolve();

/** A fresh install whose onboarding has not finished: nothing is brought in until it has. */
export const onboardingPending = (): boolean => !setupMarked() && !setup.peek();

export function startSetup(): Promise<void> {
  settled = check();
  return settled;
}

async function check(): Promise<void> {
  const s = await loadSetup();
  if (setupMarked()) return;
  if (s) return writeLocal(SETUP_MARK, 'done');
  // Staging only (alpha.23): a first install brings in the staging baseline, if the server has one, and then keeps
  // its setup like any phone with data. The production build has no such branch.
  if (import.meta.env.MODE === 'staging' && !(await hasData())) {
    const { applySeed, SEED_FILE } = await import('./seed');
    await applySeed(`${import.meta.env.BASE_URL}${SEED_FILE}`);
  }
  if (await hasData()) {
    await setSetting(SETUP_KEY, KEPT);
    setup.value = KEPT;
    return writeLocal(SETUP_MARK, 'done');
  }
  const h = location.hash.replace(/^#\/?/, '');
  if (h === '' || h === 'today') location.replace(SETUP_ROUTE);
}
