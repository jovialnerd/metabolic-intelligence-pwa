import type { PersistState } from '../data/storage';

/**
 * Warnings and notifications (v1.8): one list, shown as one card in Inbox (the bell; Today › Settings before 1.10.0-alpha.30), counted on the bell
 * at the top of Today and on the Settings tab. Each row says what needs you and leads where it is fixed.
 * Warnings that explain what is on a screen stay there (deload advice, notices in the day plan, the staging banner).
 * Since 1.10.0-alpha.40 values outside their range are here too, first, until they are back in range (Values to Watch).
 */
export type AlertId = 'health' | 'limits' | 'backup' | 'inputs' | 'persist' | 'update' | 'pack' | 'review' | 'playbook';

export interface Alert {
  id: AlertId;
  tone: 'act' | 'watch' | 'info';
  title: string;
  sub: string;
  /** Where the row leads; the new-version row has an Update button instead. */
  href?: string;
}

export interface AlertInput {
  /** Nutrients of the active stack over their upper limit; null until the data pack is loaded. */
  limits: string[] | null;
  backupDue: boolean;
  lastBackup: string | null;
  /** Input sources due or overdue (Inputs hub). */
  inputsDue: string[];
  persist: PersistState;
  updateWaiting: boolean;
  newerPack: string | null;
  /** Sunday or Monday with the week not yet reviewed. */
  review: 'sun' | 'mon' | null;
  /** Values to Watch: how many, whether one asks for a doctor today, and their names; null until worked out. */
  health?: { n: number; now: boolean; labels: string[] } | null;
  /** The Playbook's monthly questions (staging builds; 1.10.0-alpha.61): due once the safety check is done. */
  playbook?: { habits: boolean; checkin: boolean } | null;
}

const list = (xs: string[]) => (xs.length > 1 ? `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}` : (xs[0] ?? ''));

/** The rows to show, most urgent first: what to act on, then what to check, then news. */
export function buildAlerts(i: AlertInput): Alert[] {
  const out: Alert[] = [];
  if (i.health?.n) {
    const n = i.health.n;
    out.push({ id: 'health', tone: 'act', title: i.health.now ? 'Talk to your doctor today' : `${n} value${n > 1 ? 's' : ''} to talk to your staff about`, sub: list(i.health.labels), href: '#/today/watch' });
  }
  if (i.limits?.length) {
    const n = i.limits.length;
    out.push({ id: 'limits', tone: 'act', title: `Stack: ${n} nutrient${n > 1 ? 's' : ''} over ${n > 1 ? 'their' : 'its'} upper limit`, sub: list(i.limits), href: '#/stack/builder' });
  }
  if (i.backupDue) out.push({ id: 'backup', tone: 'watch', title: 'Backup due', sub: i.lastBackup ? `Last backup ${i.lastBackup}` : 'No backup yet: export a file and keep it off the phone', href: '#/today/data' });
  if (i.inputsDue.length) {
    const n = i.inputsDue.length;
    out.push({ id: 'inputs', tone: 'watch', title: `${n} input${n > 1 ? 's' : ''} due`, sub: list(i.inputsDue), href: '#/markers/inputs' });
  }
  if (i.persist === 'not-persisted') out.push({ id: 'persist', tone: 'watch', title: 'The phone may clear your data', sub: 'Install the app and keep a backup', href: '#/today/data' });
  if (i.updateWaiting) out.push({ id: 'update', tone: 'info', title: 'A new version is ready', sub: 'Update now; your data stays on this phone' });
  if (i.newerPack) out.push({ id: 'pack', tone: 'info', title: 'A newer data pack is online', sub: `${i.newerPack}: load it in Data & backup`, href: '#/today/data' });
  if (i.playbook && (i.playbook.habits || i.playbook.checkin)) {
    const both = i.playbook.habits && i.playbook.checkin;
    out.push({
      id: 'playbook',
      tone: 'info',
      title: both ? 'Your monthly Playbook questions' : i.playbook.habits ? 'Your monthly habits check' : 'Your monthly check-in',
      sub: both ? 'Habits check (7 questions) and check-in (5)' : i.playbook.habits ? '7 questions, about 2 minutes' : '5 questions, about a minute',
      href: i.playbook.habits ? '#/inbox/habits' : '#/inbox/checkin'
    });
  }
  if (i.review) out.push({ id: 'review', tone: 'info', title: i.review === 'sun' ? 'Your Sunday review is ready' : 'Last week’s review is waiting', sub: 'About 10 minutes', href: '#/insights' });
  return out;
}
