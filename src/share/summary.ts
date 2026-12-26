import type { CheckIn, DoseTaken, MarkerLog, NutritionDay } from '../data/db';
import { liveRows } from '../import/pipeline';
import { formatDay } from '../markers/dates';
import type { ActionLog } from '../today/action-log';
import { shift } from '../today/baseline';
import { STATUS_WORD, hm, type Briefing, type DayStatus } from '../today/status';
import { noted } from '../today/symptoms';
import { levelText, type WeeklyRecord } from '../today/weekly';
import type { PdfBlock } from './pdf';

/**
 * A shared summary (Phase 6, build D, 1.10.0-alpha.39; board 114): the member's choice each time, for a coach or for
 * medical staff, over 7, 14 or 28 days, with anything personal only when ticked. Made on the phone; the share sheet
 * sends it. It says it is a member-generated wellness summary, shared for support and not for selection.
 */

export type ShareWho = 'coach' | 'medical';
export type SharePeriod = 7 | 14 | 28;

export interface ShareOpts {
  who: ShareWho;
  days: SharePeriod;
  food: boolean;
  body: boolean;
  stress: boolean;
  weekly: boolean;
  notes: boolean;
}

export const defaultOpts = (who: ShareWho): ShareOpts => ({ who, days: 14, food: false, body: false, stress: false, weekly: who === 'medical', notes: false });

export const FOOT = 'Member-generated wellness summary, not a medical record. Shared for the member’s support, not for selection.';

export interface ShareData {
  today: string;
  name?: string;
  /** The briefing of each morning in the period (with the check-ins). */
  brief: (day: string) => Briefing;
  log: ActionLog;
  checkIns: readonly CheckIn[];
  rows: readonly MarkerLog[];
  efforts: readonly { day: string; rpe: number; load?: number }[];
  sessions: readonly { start: string; durationMin?: number }[];
  doses: readonly DoseTaken[];
  nutrition: readonly NutritionDay[];
}

const GUARD_WORDS: Record<string, string> = {
  unwell: 'Feeling unwell (an easy day only)',
  norest: 'No rest day in 7',
  hard2: 'Two hard days running',
  load: 'This week’s load over last week’s by more than 10%',
  long: 'A session longer than usual',
  sleep: '7-day sleep under the member’s range',
  hr2: 'Night heart rate up two nights running',
  caffeine: 'Caffeine close to bedtime',
  travel: 'Time zones crossed (3 or more)'
};

const d2 = (d: string) => formatDay(d).split(' ').slice(0, 2).join(' ');
const r0 = (v: number) => String(Math.round(v));

/** "4–17 Dec", or "28 Nov – 11 Dec" across months. */
export function spanText(from: string, to: string): string {
  const [da, ma] = d2(from).split(' '), [db, mb] = d2(to).split(' ');
  return ma === mb ? `${da}–${db} ${mb}` : `${d2(from)} – ${d2(to)}`;
}

/** Consecutive days as "15–17 Dec", single days as "15 Dec". */
export function dayRuns(days: readonly string[]): string[] {
  const s = [...days].sort();
  const out: string[] = [];
  for (let i = 0; i < s.length; ) {
    let j = i;
    while (j + 1 < s.length && shift(s[j]!, 1) === s[j + 1]) j++;
    const a = d2(s[i]!), b = d2(s[j]!);
    const [da, ma] = a.split(' '), [db, mb] = b.split(' ');
    out.push(i === j ? a : ma === mb ? `${da}–${db} ${mb}` : `${a} – ${b}`);
    i = j + 1;
  }
  return out;
}

/** The summary as blocks: what the preview shows and the PDF prints, the same words in both. */
export function summaryBlocks(x: ShareData, o: ShareOpts): PdfBlock[] {
  const from = shift(x.today, -(o.days - 1));
  const days = Array.from({ length: o.days }, (_, i) => shift(from, i));
  const briefs = days.map((d) => x.brief(d));
  const out: PdfBlock[] = [];
  out.push({ kind: 'title', text: `Wellness summary · ${spanText(from, x.today)}` });
  out.push({ kind: 'sub', text: `${o.who === 'medical' ? 'For medical staff' : 'For the coach'} · made on this phone by the member${x.name ? ` (${x.name})` : ''} · ${formatDay(x.today)}` });

  // Status and availability
  out.push({ kind: 'section', text: 'Status' });
  const counts: Record<DayStatus, number> = { steady: 0, recover: 0, primed: 0 };
  for (const b of briefs) if (b.status) counts[b.status]++;
  const none = briefs.filter((b) => !b.status && !b.pause).length;
  out.push({ kind: 'row', label: 'Mornings', text: `${counts.steady} Steady · ${counts.recover} Recover · ${counts.primed} Primed${none ? ` · ${none} without a check-in` : ''}` });
  out.push({ kind: 'row', label: 'By day', text: briefs.map((b) => `${d2(b.day)} ${b.pause ? 'paused' : b.status ? STATUS_WORD[b.status] : '–'}`).join(', ') });
  const easy = briefs.filter((b) => b.unwell && !b.pause).length;
  const paused = briefs.filter((b) => b.pause).length;
  out.push({ kind: 'row', label: 'Availability', text: easy || paused ? `Easy days only: ${easy}${paused ? `; talked to someone instead of training: ${paused}` : ''} (from the member’s check-ins).` : `No easy-only days from check-ins.` });

  // Load
  const weeks = new Map<string, number>();
  for (const e of x.efforts) if (e.day >= from && e.day <= x.today && e.load) {
    const t = new Date(`${e.day}T12:00:00Z`);
    const mon = shift(e.day, -((t.getUTCDay() + 6) % 7));
    weeks.set(mon, (weeks.get(mon) ?? 0) + e.load);
  }
  const sessions = x.sessions.filter((s) => s.start.slice(0, 10) >= from && s.start.slice(0, 10) <= x.today);
  out.push({ kind: 'section', text: 'Load' });
  out.push({ kind: 'row', label: 'Workouts', text: `${sessions.length} recorded, ${Math.round(sessions.reduce((a, s) => a + (s.durationMin ?? 0), 0) / 6) / 10} h in all.` });
  if (weeks.size) out.push({ kind: 'row', label: 'Effort × minutes', text: [...weeks].sort().map(([w, v]) => `wk of ${d2(w)}: ${v.toLocaleString('en-CA')}`).join(' · ') });

  // Flags and suggested actions
  out.push({ kind: 'section', text: 'Flags and actions' });
  const flags: string[] = [];
  const byGuard = new Map<string, string[]>();
  for (const d of days) { const g = x.log[d]?.guard; if (g) byGuard.set(g, [...(byGuard.get(g) ?? []), d]); }
  for (const [g, ds] of byGuard) flags.push(`${GUARD_WORDS[g] ?? g} (${dayRuns(ds).join(', ')})`);
  const low = briefs.filter((b) => b.hrv.worse).map((b) => b.day);
  const last = briefs[briefs.length - 1]!;
  if (low.length) flags.push(`7-day HRV under the member’s own range${last.hrv.range ? ` ${r0(last.hrv.range.lo)}–${r0(last.hrv.range.hi)} ms` : ''} (${dayRuns(low).join(', ')})`);
  out.push({ kind: 'row', label: 'Flags', text: flags.length ? flags.join(' · ') : 'None.' });
  const logged = days.map((d) => x.log[d]).filter((e) => !!e);
  const shown = logged.reduce((a, e) => a + e!.acts.length, 0);
  const done = logged.reduce((a, e) => a + e!.done.length, 0);
  const not = logged.reduce((a, e) => a + e!.not.length, 0);
  const suggested = logged.filter((e) => e!.status === 'recover' || e!.guard).map((e) => {
    const a = e!.acts[0];
    return a ? `${d2(e!.day)}: ${a.title} (${e!.done.includes(a.id) ? 'done' : e!.not.includes(a.id) ? 'not today' : 'not marked'})` : null;
  }).filter((s): s is string => !!s);
  out.push({ kind: 'row', label: 'Suggested', text: suggested.length ? suggested.join(' · ') : 'No recovery or guardrail days.' });
  out.push({ kind: 'row', label: 'Actions', text: shown ? `${done} of ${shown} done${not ? `, ${not} “not today”` : ''}.` : 'No actions logged in this period.' });

  // Medical staff: symptoms and trends
  if (o.who === 'medical') {
    out.push({ kind: 'section', text: 'Health' });
    const sym = days.flatMap((d) => {
      const c = liveRows([...x.checkIns]).filter((c) => c.date === d && c.source !== 'weekly' && c.unwell).sort((a, b) => (b.id ?? 0) - (a.id ?? 0))[0];
      return c ? [`${d2(d)}: ${noted(c.symptoms ?? []) || 'feeling unwell'}`] : [];
    });
    out.push({ kind: 'row', label: 'Symptoms noted', text: sym.length ? sym.join(' · ') : 'None noted.' });
    const first = briefs.find((b) => b.hrv.v7 !== undefined);
    const trend = (label: string, a: number | undefined, b: number | undefined, unit: string, range?: { lo: number; hi: number }, fmt: (v: number) => string = r0) =>
      a !== undefined && b !== undefined ? `${label} ${fmt(a)} -> ${fmt(b)}${unit}${range ? ` (own range ${fmt(range.lo)}–${fmt(range.hi)}${unit})` : ''}` : null;
    const t = [
      trend('7-day HRV', first?.hrv.v7, last.hrv.v7, ' ms', last.hrv.range),
      trend('resting pulse', briefs.find((b) => b.pulse.v7 !== undefined)?.pulse.v7, last.pulse.v7, '', last.pulse.range),
      trend('7-day sleep', briefs.find((b) => b.sleep.v7 !== undefined)?.sleep.v7, last.sleep.v7, '', undefined, hm)
    ].filter((s): s is string => !!s);
    out.push({ kind: 'row', label: 'Trends', text: t.length ? `${t.join('; ')}.` : 'No watch trends in this period.' });
  }

  // Only if ticked
  const ticked: PdfBlock[] = [];
  if (o.weekly) {
    const wk = liveRows([...x.checkIns]).filter((c) => c.source === 'weekly' && c.weekly && c.date >= from && c.date <= x.today).sort((a, b) => (a.date < b.date ? -1 : 1));
    ticked.push({ kind: 'row', label: 'Weekly health check', text: wk.length ? wk.map((c) => { const r = c.weekly as WeeklyRecord; return `${d2(c.date)}: ${levelText(r).toLowerCase()}${r.score ? `${r.kind ? `, ${r.kind}` : ''}${r.where ? `, ${r.where}` : ''}` : ''}`; }).join(' · ') : 'Not done in this period.' });
  }
  if (o.stress) {
    const s = liveRows([...x.rows]).filter((r) => r.metric === 'stress' && r.source === 'self' && r.date.slice(0, 10) >= from && r.date.slice(0, 10) <= x.today).map((r) => r.value);
    ticked.push({ kind: 'row', label: 'Stress (1–5)', text: s.length ? `${(s.reduce((a, b) => a + b, 0) / s.length).toFixed(1)} on average (${Math.min(...s)}–${Math.max(...s)}), ${s.length} mornings.` : 'Not logged.' });
  }
  if (o.body) {
    const w = liveRows([...x.rows]).filter((r) => r.metric === 'weight' && r.date.slice(0, 10) <= x.today).sort((a, b) => (a.date < b.date ? -1 : 1));
    const inP = w.filter((r) => r.date.slice(0, 10) >= from);
    ticked.push({ kind: 'row', label: 'Body measures', text: inP.length ? `Weight ${inP[inP.length - 1]!.value.toFixed(1)} kg on ${d2(inP[inP.length - 1]!.date.slice(0, 10))}${inP.length > 1 ? ` (${inP[0]!.value.toFixed(1)} kg on ${d2(inP[0]!.date.slice(0, 10))})` : ''}.` : 'None measured in this period.' });
  }
  if (o.food) {
    const doseDays = new Set(liveRows([...x.doses]).filter((d) => d.taken && d.date >= from && d.date <= x.today).map((d) => d.date)).size;
    const foodDays = new Set(liveRows([...x.nutrition]).filter((n) => n.date >= from && n.date <= x.today).map((n) => n.date)).size;
    ticked.push({ kind: 'row', label: 'Food and stack', text: `Stack doses ticked on ${doseDays} of ${o.days} days; food logged on ${foodDays}.` });
  }
  if (o.notes) {
    const n = days.flatMap((d) => {
      const c = liveRows([...x.checkIns]).filter((c) => c.date === d && c.source !== 'weekly' && c.note?.trim()).sort((a, b) => (b.id ?? 0) - (a.id ?? 0))[0];
      return c ? [`${d2(d)}: ${c.note!.trim()}`] : [];
    });
    ticked.push({ kind: 'row', label: 'Notes', text: n.length ? n.join(' · ') : 'No notes.' });
  }
  if (ticked.length) out.push({ kind: 'section', text: 'Shared because the member ticked it' }, ...ticked);
  return out;
}

export const fileName = (today: string, who: ShareWho) => `wellness-summary-${who}-${today}.pdf`;
