import { useEffect, useState } from 'preact/hooks';
import { hasLifestyle, playbookDue } from '../lifestyle/has';
import { updateWaiting } from '../app/sw-register';
import { persistState } from '../data/storage';
import { backupDue, BACKUP_KEY } from '../data/backup';
import { pack, packState } from '../data/pack-state';
import { personalDb } from '../data/personal';
import { dataVersion, getSetting, stackChoice } from '../data/settings';
import { fetchVersion, type VersionInfo } from '../data/version';
import { useDietNutrients, useMarkerRows, useSessions } from '../markers/data';
import { formatDay } from '../markers/dates';
import { INPUT_SOURCES, sourceState } from '../markers/inputs';
import { activeStack, limitFlags } from '../stack/active';
import { buildAlerts, type Alert, type AlertInput } from '../today/alerts';
import { loadScience } from '../content/science';
import { liveRows } from '../import/pipeline';
import { ageOn, profile } from '../markers/profile';
import { defaultReviewMonday } from '../today/review-day';
import { useReview } from '../today/review-store';
import { weekdayOf } from '../train/plan';
import { localDay } from '../ui/day';
import { useStackRows } from './Stack';
import { quiet, readLit, writeLit } from '../app/prefs';
import { bellOf, type Bell } from '../today/inbox';
import { useMinute } from './evening-hook';

let versionOnce: Promise<VersionInfo | null> | null = null;

/** Values to Watch for the bell (1.10.0-alpha.40): worked out in a chunk of its own, after Today is on screen. */
function useHealth(rows: ReturnType<typeof useMarkerRows>): AlertInput['health'] {
  const [h, setH] = useState<AlertInput['health']>(null);
  useEffect(() => {
    if (!rows) return;
    const today = localDay();
    const age = ageOn(profile.value, today);
    // Nothing stored and over 18 (the quarterly height line is for under-18s): nothing to watch, nothing to load.
    if (!rows.length && !(age !== null && age >= 0 && age < 18)) { setH(null); return; }
    let live = true;
    // After the first paint: the list and the science pack stay out of start-up.
    const go = () => {
      // the same test as watch.ts needsRanges, kept here so the list stays out of this chunk (SpO₂: 1.10.0-alpha.57)
      const labs = rows.some((r) => r.tier === 'R' || r.tier === 'S' || r.metric === 'spo2');
      void Promise.all([import('../today/watch'), labs ? loadScience() : Promise.resolve(null)]).then(([w, s]) => {
        if (!live) return;
        const r = w.watchList({ rows: liveRows(rows), ranges: s?.ranges ?? [], today, age, ...(profile.value.sex ? { sex: profile.value.sex } : {}), lang: navigator.language });
        setH({ n: r.items.length, now: r.items.some((x) => x.level === 'now'), labels: r.items.map((x) => x.label) });
      });
    };
    const idle = (window as { requestIdleCallback?: (f: () => void, o?: { timeout: number }) => number }).requestIdleCallback;
    const id = idle ? idle(go, { timeout: 2000 }) : window.setTimeout(go, 800);
    return () => {
      live = false;
      const cancel = (window as { cancelIdleCallback?: (n: number) => void }).cancelIdleCallback;
      if (idle && cancel) cancel(id); else window.clearTimeout(id);
    };
  }, [rows, profile.value]);
  return h;
}

/** Every warning and notification that applies now: the bell, the Settings tab's count and its card. */
export function useAlerts(): Alert[] {
  const p = pack.value;
  const stack = useStackRows();
  const diet = useDietNutrients();
  const rows = useMarkerRows();
  const sessions = useSessions();
  const health = useHealth(rows);
  const [backup, setBackup] = useState<{ last: string | null; due: boolean }>({ last: null, due: false });
  const [version, setVersion] = useState<VersionInfo | null>(null);
  const [answers, setAnswers] = useState<{ key: string; date: string }[]>([]);
  useEffect(() => {
    if (hasLifestyle()) void personalDb().lifestyleAnswers.toArray().then(setAnswers);
  }, [dataVersion.value]);
  useEffect(() => {
    void Promise.all([getSetting<string | null>(BACKUP_KEY, null), personalDb().markerLogs.count(), personalDb().checkIns.count()]).then(([last, a, b]) => setBackup({ last, due: backupDue(last, a + b) }));
  }, [dataVersion.value]);
  useEffect(() => {
    versionOnce ??= fetchVersion();
    void versionOnce.then(setVersion);
  }, []);
  const today = localDay();
  const { rec, ready } = useReview(defaultReviewMonday(today));
  const wd = weekdayOf(today);
  const ps = packState.value;
  return buildAlerts({
    limits: p ? limitFlags(p, activeStack(p, stackChoice.value, stack, today), diet).filter((f) => f.ratio > 1).map((f) => f.limit.label) : null,
    backupDue: backup.due,
    lastBackup: backup.last ? formatDay(backup.last) : null,
    inputsDue: rows
      ? INPUT_SOURCES.filter((s) => {
          const st = sourceState(s, rows, sessions, stack, today).status;
          return st === 'due' || st === 'overdue';
        }).map((s) => s.name.split(' · ')[0]!)
      : [],
    persist: persistState.value,
    updateWaiting: updateWaiting.value,
    newerPack: version?.pack && ps.status === 'ready' && version.pack !== ps.pack ? version.pack : null,
    review: ready && !rec && (wd === 'sun' || wd === 'mon') ? wd : null,
    health,
    playbook: hasLifestyle() ? playbookDue(answers, today) : null
  });
}


/**
 * The bell (navigation build 4, 1.10.0-alpha.44; board 100): every warning lights it; reminders light it for at most two
 * a day and never in quiet hours. `all` is every row Inbox lists.
 */
export function useBell(): Bell & { all: Alert[] } {
  const all = useAlerts();
  const now = useMinute();
  const day = localDay();
  const b = bellOf(all, quiet.value, now, readLit(day));
  const key = b.litToday.join(',');
  useEffect(() => {
    if (readLit(day).join(',') !== key) writeLit(day, b.litToday);
  }, [key, day]);
  return { ...b, all };
}
