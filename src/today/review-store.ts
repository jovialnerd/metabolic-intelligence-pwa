import { useEffect, useState } from 'preact/hooks';
import { personalDb } from '../data/personal';
import { dataVersion, getSetting, setSetting, touch } from '../data/settings';
import type { ReviewRecord } from './review';
import { reviewKey } from './review-day';

/** Reviews live in the personal database's settings table, so Export backup carries them. */
export const loadReview = (mon: string) => getSetting<ReviewRecord | null>(reviewKey(mon), null);

export async function saveReview(mon: string, rec: ReviewRecord | null): Promise<void> {
  if (rec) await setSetting(reviewKey(mon), rec);
  else await personalDb().settings.delete(reviewKey(mon));
  touch();
}

export function useReview(mon: string): { rec: ReviewRecord | null; ready: boolean } {
  const [s, setS] = useState<{ mon: string; rec: ReviewRecord | null } | null>(null);
  useEffect(() => {
    let live = true;
    void loadReview(mon).then((rec) => { if (live) setS({ mon, rec }); });
    return () => { live = false; };
  }, [mon, dataVersion.value]);
  return s && s.mon === mon ? { rec: s.rec, ready: true } : { rec: null, ready: false };
}
