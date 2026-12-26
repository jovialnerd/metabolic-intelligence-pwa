import { useEffect, useState } from 'preact/hooks';
import type { SkinCheck, SkinSession } from '../data/db';
import { personalDb } from '../data/personal';
import { dataVersion, getSetting, shared } from '../data/settings';
import { SIGN_RULES } from './signs';
import { SKIN_PROFILE_KEY, type SkinProfile } from './state';
import { latestSession, listChecks } from './store';

/** Skin shows on Bio-age, in My Focus and among the insight cards in staging builds only, until Phase 3 passes. */
export const SKIN_ON = import.meta.env.MODE === 'staging';

export interface SkinData { checks: SkinCheck[]; session: SkinSession | null; profile: SkinProfile }

/** Checks, the newest noise session under the current rules, and the routine profile: one read per data change. */
export function loadSkin(): Promise<SkinData> {
  return shared('skin', async () => {
    const db = personalDb();
    const [checks, session, profile] = await Promise.all([listChecks(db), latestSession(db, SIGN_RULES), getSetting<SkinProfile>(SKIN_PROFILE_KEY, {})]);
    return { checks, session, profile };
  });
}

export function useSkin(): SkinData | null {
  const [d, setD] = useState<SkinData | null>(null);
  useEffect(() => {
    void loadSkin().then(setD);
  }, [dataVersion.value]);
  return d;
}
