import { useEffect, useState } from 'preact/hooks';
import { useSessions } from '../markers/data';
import { eveningOf, type Evening } from '../today/evening';
import type { Session } from '../data/db';
import { localDay } from '../ui/day';

/** The time, again each minute, so the top card turns at 18:00 or when a workout ends without a reload. */
export function useMinute(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(t);
  }, []);
  return now;
}

/** Today So Far or the morning briefing (1.10.0-alpha.41): null in the morning. */
export function useEvening(): Evening<Session> | null {
  const sessions = useSessions();
  const now = useMinute();
  return eveningOf(sessions, localDay(now), now);
}
