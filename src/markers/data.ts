import { useEffect, useState } from 'preact/hooks';
import type { MarkerLog, Session } from '../data/db';
import { personalDb } from '../data/personal';
import { dataVersion, shared } from '../data/settings';
import { latestSnapshot } from '../legacy/snapshot';
import { snapshotAge } from '../legacy/values';
import { dietNutrients, usualDiet } from './diet';
import { loadProfile, type Profile } from './profile';

/** All stored values, reloaded after every save or import. */
export function useMarkerRows(): MarkerLog[] | null {
  const [rows, setRows] = useState<MarkerLog[] | null>(null);
  useEffect(() => {
    void shared('markerLogs', () => personalDb().markerLogs.toArray()).then(setRows);
  }, [dataVersion.value]);
  return rows;
}

export function useSessions(): Session[] {
  const [rows, setRows] = useState<Session[]>([]);
  useEffect(() => {
    void shared('sessions', () => personalDb().sessions.toArray()).then(setRows);
  }, [dataVersion.value]);
  return rows;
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
