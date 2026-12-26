/**
 * The weekly health check (Phase 6, build A, 1.10.0-alpha.36): four questions about the past 7 days, after the
 * OSTRC-H2 health-problem questionnaire (Clarsen B et al., Br J Sports Med 2020;54:390–396,
 * https://doi.org/10.1136/bjsports-2019-101337). The app asks them in plain words, so a total here is close to, but not
 * the same as, a published OSTRC-H2 score.
 *
 * Scoring as the paper gives it: each answer 0, 8, 17 or 25 points, total 0–100. "Fully, no problems" ends the check
 * with 0; "Not at all" skips the next three questions and counts 100. A problem counts as substantial when it cut
 * training or performance moderately or more, or stopped participation.
 */

export const WEEKLY_SOURCE = 'weekly';
export const POINTS = [0, 8, 17, 25] as const;

export type WeeklyKind = 'injury' | 'illness' | 'other';

export interface WeeklyAnswers {
  /** Answer index (0–3) for each of the four questions; null where not answered or skipped. */
  q: (number | null)[];
  kind?: WeeklyKind;
  /** Where, for an injury: as typed ("left knee"). */
  where?: string;
}

export interface WeeklyRecord extends WeeklyAnswers {
  score: number;
}

export interface Question {
  text: string;
  options: string[];
}

/** The four questions; `sport` words them for training and matches, otherwise for your usual exercise. */
export function questions(sport: boolean): Question[] {
  return [
    { text: sport ? 'Could you take part fully in training and matches?' : 'Could you do your usual exercise fully?', options: ['Fully, no problems', 'Fully, with a problem', 'Less than usual, because of a problem', 'Not at all, because of a problem'] },
    { text: sport ? 'How much did a problem cut your training?' : 'How much did a problem cut your exercise?', options: ['Not at all', 'A little', 'Some', 'A lot'] },
    { text: sport ? 'How much did it affect how you performed?' : 'How much did it affect what you could do?', options: ['Not at all', 'A little', 'Some', 'A lot'] },
    { text: 'How much pain or other symptoms?', options: ['None', 'Mild', 'Moderate', 'Severe'] }
  ];
}

export const KINDS: { id: WeeklyKind; label: string }[] = [
  { id: 'injury', label: 'An injury or pain' },
  { id: 'illness', label: 'An illness' },
  { id: 'other', label: 'Something else' }
];

/** Which questions are asked, from the first answer: none after "no problems", only the first after "not at all". */
export function asked(q1: number | null): number[] {
  if (q1 === null || q1 === 0 || q1 === 3) return [0];
  return [0, 1, 2, 3];
}

/** The total, 0–100; null until every asked question has an answer. */
export function scoreOf(q: readonly (number | null)[]): number | null {
  const q1 = q[0] ?? null;
  if (q1 === null) return null;
  if (q1 === 0) return 0;
  if (q1 === 3) return 100;
  const xs = [0, 1, 2, 3].map((i) => q[i]);
  if (xs.some((x) => x === null || x === undefined || x < 0 || x > 3)) return null;
  return xs.reduce<number>((a, x) => a + POINTS[x!]!, 0);
}

/** Substantial: training or performance cut moderately or more ("Some", "A lot"), or no participation at all. */
export function substantial(q: readonly (number | null)[]): boolean {
  return q[0] === 3 || (q[0] !== 0 && ((q[1] ?? 0) >= 2 || (q[2] ?? 0) >= 2));
}

export function levelText(r: WeeklyAnswers & { score: number }): string {
  return r.score === 0 ? 'No problem' : substantial(r.q) ? 'Substantial' : 'Minor';
}

/** Monday of the week of `day` (YYYY-MM-DD). */
export function weekStart(day: string): string {
  const t = new Date(`${day}T12:00:00Z`);
  const back = (t.getUTCDay() + 6) % 7;
  t.setUTCDate(t.getUTCDate() - back);
  return t.toISOString().slice(0, 10);
}

const norm = (s: string | undefined) => (s ?? '').trim().toLowerCase().replace(/\s+/g, ' ');

/**
 * The same place on 3 weekly checks in a row (3 weeks running, each with an injury there): the "have it checked"
 * screen opens. `entries` are any weekly checks; the latest of each week counts.
 */
export function sameWhere3(entries: readonly { date: string; weekly: WeeklyRecord; id?: number }[]): string | null {
  const byWeek = new Map<string, { date: string; weekly: WeeklyRecord; id?: number }>();
  for (const e of entries) {
    const w = weekStart(e.date.slice(0, 10));
    const old = byWeek.get(w);
    if (!old || e.date > old.date || (e.date === old.date && (e.id ?? 0) > (old.id ?? 0))) byWeek.set(w, e);
  }
  const weeks = [...byWeek.keys()].sort().reverse().slice(0, 3);
  if (weeks.length < 3) return null;
  for (let i = 1; i < 3; i++) {
    const gap = (Date.parse(`${weeks[i - 1]}T12:00:00Z`) - Date.parse(`${weeks[i]}T12:00:00Z`)) / 86_400_000;
    if (gap !== 7) return null;
  }
  const xs = weeks.map((w) => byWeek.get(w)!.weekly);
  const place = norm(xs[0]!.where);
  if (!place || !xs.every((x) => x.kind === 'injury' && x.score > 0 && norm(x.where) === place)) return null;
  return xs[0]!.where!.trim();
}
