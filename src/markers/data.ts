import { useEffect, useState } from 'preact/hooks';
import type { MarkerLog, Session } from '../data/db';
import { personalDb } from '../data/personal';
import { dataVersion, getSetting, shared } from '../data/settings';
import { withoutRemovals } from '../import/pipeline';
import { latestSnapshot } from '../legacy/snapshot';
import { snapshotAge } from '../legacy/values';
import { usableDate } from './dates';
import { dietNutrients, usualDiet } from './diet';
import { loadProfile, type Profile } from './profile';
import { HRCURVE_KEY, HRMAX_KEY, HRREST_KEY, resolveHr, waitingForHr, withCardio, type HrCurve, type HrSettings } from '../train/cardio';

/**
 * All stored values the screens can use, reloaded after every save or import. Values stored with a date that is not a
 * real day (taken in before 1.10.0-alpha.24 checked them) are left out; Past imports names the import to undo.
 */
export function useMarkerRows(): MarkerLog[] | null {
  const [rows, setRows] = useState<MarkerLog[] | null>(null);
  useEffect(() => {
    void shared('markerLogs', async () => withoutRemovals(await personalDb().markerLogs.toArray()).filter((r) => usableDate(r.date))).then(setRows);
  }, [dataVersion.value]);
  return rows;
}

/**
 * Every stored workout, each with its Cardio Load: Polar's own number from its export, else the same formula over
 * the workout's stored heart-rate curve (src/train/cardio.ts). Every screen reads workouts here, so all of them
 * show the same load. With the settings behind it, for the screens that show where it came from.
 */
/** Workouts with their loads, the settings behind them, and those waiting for a setting (1.10.0-alpha.41). */
export function loadSessions(): Promise<{ sessions: Session[]; hr: HrSettings; waiting: Session[] }> {
  return shared('sessions', async () => {
    const db = personalDb();
    const [raw, curves, max, rest, curve] = await Promise.all([
      db.sessions.toArray(),
      shared('workoutHr', () => db.workoutHr.toArray()),
      getSetting<number | null>(HRMAX_KEY, null),
      getSetting<number | null>(HRREST_KEY, null),
      getSetting<HrCurve | null>(HRCURVE_KEY, null)
    ]);
    const rows = withoutRemovals(raw);
    const hr = resolveHr({ max, rest, curve }, rows, localToday());
    return { sessions: withCardio(rows, curves, hr), hr, waiting: waitingForHr(rows, curves, hr) };
  });
}

/** Today as YYYY-MM-DD on this device. */
const localToday = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export function useSessions(): Session[] {
  const [rows, setRows] = useState<Session[]>([]);
  useEffect(() => {
    void loadSessions().then((x) => setRows(x.sessions));
  }, [dataVersion.value]);
  return rows;
}

/** Workouts with their loads, and the heart-rate settings behind them; null until read. */
export function useSessionsHr(): { sessions: Session[]; hr: HrSettings; waiting: Session[] } | null {
  const [v, setV] = useState<{ sessions: Session[]; hr: HrSettings; waiting: Session[] } | null>(null);
  useEffect(() => {
    void loadSessions().then(setV);
  }, [dataVersion.value]);
  return v;
}

/** The profile, with the old dashboard's age filled in until a birth date is entered. */
export function useProfile(): Profile | null {
  const [p, setP] = useState<Profile | null>(null);
  useEffect(() => {
    void (async () => {
      const saved = await loadProfile();
      if (saved.birthDate || saved.ageAt) return setP(saved);
      const snap = await latestSnapshot(personalDb(), 'bioage');
      const age = snap ? snapshotAge(snap) : null;
      setP(age && snap ? { ...saved, ageAt: { age, on: snap.importedAt.slice(0, 10) } } : saved);
    })();
  }, [dataVersion.value]);
  return p;
}

/** Usual-diet amounts by data-pack nutrient id, added to the Stack totals where the limit covers total intake. */
export function useDietNutrients(): Record<string, number> {
  const rows = useMarkerRows();
  return rows ? dietNutrients(usualDiet(rows)) : {};
}
