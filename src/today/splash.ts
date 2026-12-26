import type { DayType } from '../train/plan';
import { displayName } from './greeting';
import type { DayStatus } from './status';

/**
 * The opening splash (design reference: your_biology_decoded_splash_prototype.html). Its line, since 1.10.0-alpha.77
 * (Phase 18, board 183; Nova, 26 December): "Science, modeled for your life. Goals, built for your future."
 *
 * Timeline, in seconds from the first frame:
 *   0.00–0.80  two organic strands (cyan and gold) drift like a double helix;
 *   0.35–0.80  they morph into one crisp geometric waveform;
 *   0.80       harmonic lock: a pulse ring, a second one at 0.92, and the words sharpen in from a blur;
 *   0.80–4.20  the locked waveform breathes while the words are read (held 2 s longer than the reference's 2.2 s,
 *              the second second since alpha.77 for the two-sentence line);
 *   4.20–4.85  hand-off: the words dissolve, the waveform glides up into Today's header and the splash fades,
 *              revealing Today, which has been rendered underneath all along.
 * A tap or a key jumps straight to the hand-off.
 *
 * The words follow what the app actually knows this morning; nothing is invented for effect.
 */
export const SPLASH = { morphFrom: 0.35, lock: 0.8, tap2: 0.92, exit: 4.2, exitDur: 0.65 } as const;

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
export const easeInOutCubic = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
export const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);

export interface SplashPhase {
  /** 0 organic helix … 1 geometric waveform. */
  morph: number;
  locked: boolean;
  /** 0 until the hand-off starts, 1 when it ends. */
  exit: number;
  done: boolean;
}

export function splashPhase(t: number): SplashPhase {
  const morph = easeInOutCubic(clamp01((t - SPLASH.morphFrom) / (SPLASH.lock - SPLASH.morphFrom)));
  const exit = t < SPLASH.exit ? 0 : easeInOutCubic(clamp01((t - SPLASH.exit) / SPLASH.exitDur));
  return { morph, locked: t >= SPLASH.lock, exit, done: t >= SPLASH.exit + SPLASH.exitDur };
}

export type SplashState = 'first' | 'recover' | 'match' | 'primed' | 'rest' | 'steady' | 'review' | 'morning' | 'afternoon' | 'evening';

export interface SplashInput {
  name?: string | null;
  /** Today's status, once this morning is checked in (1.10.0-alpha.37: Primed, Steady or Recover). */
  status?: DayStatus;
  day: DayType | null;
  hour: number;
  /** No earlier visit on this device. */
  firstOpen: boolean;
  /** A weekly review waiting: 'sun' for this week on Sunday, 'mon' for last week on Monday. */
  review: 'sun' | 'mon' | null;
}

export interface SplashContext {
  id: SplashState;
  eyebrow: string;
  sub: string;
}

/** The eyebrow and the line under the title, from the morning's real state. */
export function splashContext(i: SplashInput): SplashContext {
  const n = displayName(i.name);
  const who = (lead: string) => (n ? `${lead}, ${n}` : lead).toUpperCase();
  // A first visit, until you give a name in Profile.
  if (i.firstOpen && !n) return { id: 'first', eyebrow: 'WELCOME', sub: 'Your own signals, read honestly. Start with this morning’s check-in.' };
  if (i.status === 'recover') return { id: 'recover', eyebrow: who('Recovery day'), sub: 'Two signals agree. Recovery is where training turns into fitness.' };
  if (i.day === 'match') {
    const sub = i.status === 'primed' ? 'Every signal at or above your usual. Go play your game.' : i.status === 'steady' ? 'A steady day by your numbers. Warm up well and play your game.' : 'Check in to set today’s status for the game.';
    return { id: 'match', eyebrow: who('Match day'), sub };
  }
  if (i.status === 'primed') return i.day === 'rest' ? { id: 'rest', eyebrow: who('Rest day'), sub: 'Every signal at or above your usual. Let the rest do its work.' } : { id: 'primed', eyebrow: who('Primed'), sub: 'Every signal at or above your usual.' };
  if (i.status === 'steady') return i.day === 'rest' ? { id: 'rest', eyebrow: who('Rest day'), sub: 'A steady day. Let the rest do its work.' } : { id: 'steady', eyebrow: who('Steady day'), sub: 'Train as planned.' };
  if (i.review) return { id: 'review', eyebrow: who(i.review === 'sun' ? 'Sunday review' : 'Last week’s review'), sub: 'Ten minutes to look back and set up next week.' };
  if (i.hour < 12) return { id: 'morning', eyebrow: who('Good morning'), sub: 'Check in to set today’s status: about 45 seconds.' };
  if (i.hour < 18) return { id: 'afternoon', eyebrow: who('Good afternoon'), sub: 'Small, steady sessions build the season.' };
  return { id: 'evening', eyebrow: who('Good evening'), sub: 'Tonight’s sleep feeds tomorrow’s status.' };
}

const MODE = import.meta.env.MODE;
/** Turned off in Today › Data (this device only, read before the database opens). */
export const SPLASH_OFF_KEY = `mi-${MODE}-splash`;
/** Played in this app session: a reload does not replay it; closing and reopening the app does. */
export const SPLASH_SEEN_KEY = `mi-${MODE}-splash-seen`;

/** On opening: Today only, not with reduced motion, not when turned off, once per app session. */
export function shouldPlaySplash(hash: string, reducedMotion: boolean, off: boolean, seen: boolean): boolean {
  const h = hash.replace(/^#\/?/, '');
  return !reducedMotion && !off && !seen && (h === '' || h === 'today');
}
