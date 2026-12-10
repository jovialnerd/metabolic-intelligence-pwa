import type { DayType } from '../train/plan';
import type { DayStatus } from './readiness';

/**
 * Today's words (design, v0.8): warm and personal, and never claiming more than the readiness rule
 * and your own logs show.
 */

/** "Good morning, Vali!" on the first visit of the day; "Welcome back, Vali!" after that. */
export function greeting(hour: number, name?: string | null, returning = false): string {
  const part = returning ? 'Welcome back' : hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  const n = displayName(name);
  return n ? `${part}, ${n}!` : `${part}!`;
}

/** The name as typed in Profile, trimmed and capped; null when empty. */
export function displayName(name?: string | null): string | null {
  const n = (name ?? '').replace(/\s+/g, ' ').trim().slice(0, 30);
  return n || null;
}

const DAY: Record<DayType, string> = { match: 'Match day', training: 'Training day', rest: 'Rest day' };
export const dayName = (t: DayType | null | undefined) => (t ? DAY[t] : null);

/** One welcoming line under the greeting: follows the verdict, and the day when Train knows it. */
export function welcomeLine(status: DayStatus | undefined, day?: DayType | null): string {
  if (!status) return day === 'match' ? 'Match day! Log this morning’s numbers to unlock your game plan.' : 'Log this morning’s numbers to see today’s plan.';
  if (status === 'green') return day === 'match' ? 'Both recovery signals are in your range. Go play your game.' : 'Both recovery signals are in your range. A good day to train.';
  if (status === 'amber') return day === 'match' ? 'One signal is off today. Warm up longer and pace your first set.' : 'One signal is off today. A lighter session keeps the week on track.';
  return 'Your body is asking for rest today. Recovery is part of training.';
}

const LINES: Record<DayType | 'any', string[]> = {
  match: ['Trust your preparation. Play your game{name}.', 'Warm up well, serve with purpose, enjoy every rally.', 'One point at a time: reset, breathe, go again.'],
  training: ['Quality reps today, recovery tonight.', 'Small, steady sessions build the season{name}.', 'Move well first; the power follows.'],
  rest: ['Rest days are when training turns into fitness.', 'Recover today, play better tomorrow{name}.', 'An easy day keeps the next session strong.'],
  any: ['Show up, log it, and let the trend do the talking{name}.', 'Consistency beats intensity over a season.', 'Every morning logged makes the advice more yours.']
};

/** A short encouragement for the day: rotates daily, follows the day type, and turns to recovery on an Easy day. */
export function dailyLine(dayIndex: number, day: DayType | null | undefined, status: DayStatus | undefined, name?: string | null): string {
  const n = displayName(name);
  if (status === 'red') return `Listen to today’s signals${n ? `, ${n}` : ''}: an easy day now protects the next match.`;
  const set = LINES[day ?? 'any'];
  return set[((dayIndex % set.length) + set.length) % set.length]!.replace('{name}', n ? `, ${n}` : '');
}

/** Check-in scales (1–5) in words, as the check-in screen defines them: soreness and joints 1 none, 5 severe; energy 1 flat, 5 high. */
export const SCALE: Record<'soreness' | 'joints' | 'energy', string[]> = {
  soreness: ['None', 'Light', 'Moderate', 'Sore', 'Severe'],
  joints: ['None', 'Light', 'Moderate', 'Painful', 'Severe'],
  energy: ['Flat', 'Low', 'Steady', 'Good', 'High']
};
export function scaleWord(metric: keyof typeof SCALE, v: number | undefined): string {
  return v === undefined ? 'Not logged' : SCALE[metric][Math.min(Math.max(Math.round(v), 1), 5) - 1]!;
}
