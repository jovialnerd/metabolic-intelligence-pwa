import type { MarkerLog, Session } from '../data/db';
import type { RecoveryProtocol } from '../train/store';
import { addDays, baseline, mondayOf } from '../train/plan';

/**
 * Today's "This week" card (design board 29): counts out of a target instead of streaks,
 * and at most one win, only when the data shows one.
 */
export interface WeekSummary {
  /** Recovery sessions logged since Monday, against the weekly targets you set in Train. */
  recovery: { done: number; target: number };
  /** Mornings with an HRV reading among the last 7 days, today included. */
  mornings: { done: number; of: 7 };
  win: { title: string; detail: string; cheer?: string } | null;
}

const day = (s: string) => s.slice(0, 10);

export function weekSummary(today: string, rows: MarkerLog[], sessions: Session[], recovery: RecoveryProtocol[]): WeekSummary {
  const mon = mondayOf(today);
  const kinds = new Set(recovery.map((p) => p.id));
  const done = sessions.filter((s) => s.source === 'self' && kinds.has(s.kind) && day(s.start) >= mon && day(s.start) <= today).length;
  const target = recovery.reduce((a, p) => a + p.perWeek, 0);
  const from = addDays(today, -6);
  const mornings = new Set(rows.filter((r) => r.metric === 'hrv_rmssd_night' && day(r.date) >= from && day(r.date) <= today).map((r) => day(r.date))).size;

  let win: WeekSummary['win'] = null;
  const jumps = rows.filter((r) => r.metric === 'cmj_height').sort((a, b) => (a.date < b.date ? -1 : 1));
  const last = jumps[jumps.length - 1];
  if (jumps.length >= 4 && last && day(last.date) >= from) {
    const before = Math.max(...jumps.slice(0, -1).map((r) => r.value));
    const b = baseline(jumps.map((r) => ({ date: r.date, value: r.value })));
    if (last.value > before && b.base !== null && b.change !== null && b.change > 0) {
      win = { title: `Personal best: ${cm(last.value)} cm jump`, detail: `${Math.round(b.change * 100)}% above your baseline of ${cm(b.base)} cm.`, cheer: 'That’s your training showing.' };
    }
  }
  if (!win && target > 0 && done >= target) win = { title: 'Recovery target met', detail: `${done} of ${target} sessions this week.`, cheer: 'Consistency like this is what pays off.' };
  if (!win && mornings === 7) win = { title: 'Every morning logged this week', detail: 'Seven nights of HRV: your band is up to date.' };
  return { recovery: { done, target }, mornings: { done: mornings, of: 7 }, win };
}

/** Jump heights are stored in metres. */
const cm = (m: number) => String(Number((m * 100).toFixed(1)));
