
/**
 * What each onboarding pick sets (design boards 54–58, "What each pick sets"). A pick only sets where the app
 * starts: the cards in My Focus, the order of the insight feed, the first things it asks and whether Show the
 * science starts on. Everything stays changeable in My Focus › Edit and in Settings.
 */

export type Goal = 'athlete' | 'longevity' | 'everyday' | 'coach';


export type Sport =
  | 'beach' | 'indoor' | 'tennis' | 'tabletennis' | 'pickleball' | 'padel' | 'basketball' | 'football'
  | 'running' | 'cycling' | 'hiking' | 'walking' | 'hiit' | 'gym' | 'other';
/** In the order onboarding offers them: court and field sports, then endurance, then training; Other last. */
export const SPORTS: readonly [Sport, string][] = [
  ['beach', 'Beach volleyball'],
  ['indoor', 'Indoor volleyball'],
  ['tennis', 'Tennis'],
  ['tabletennis', 'Table tennis'],
  ['pickleball', 'Pickleball'],
  ['padel', 'Padel'],
  ['basketball', 'Basketball'],
  ['football', 'Football (soccer)'],
  ['running', 'Running'],
  ['cycling', 'Cycling'],
  ['hiking', 'Hiking'],
  ['walking', 'Walking'],
  ['hiit', 'HIIT'],
  ['gym', 'Gym'],
  ['other', 'Other']
];
/** Sports with a match-day plan of their own; any other gets the general court-and-field plan, labelled as such. */
export const PLANNED_SPORTS: readonly Sport[] = ['beach', 'indoor'];
/** Raced rather than played: a race day takes the general plan, labelled for a race (1.10.0-alpha.25). */
export const RACE_SPORTS: readonly Sport[] = ['running', 'cycling'];
/** Training, with no matches or races: never the sport of a match day (1.10.0-alpha.25). */
export const TRAINING_ONLY: readonly Sport[] = ['hiking', 'walking', 'hiit', 'gym'];
export const hasMatches = (s: Sport): boolean => !TRAINING_ONLY.includes(s);
export const sportName = (s: Sport): string => SPORTS.find((x) => x[0] === s)?.[1] ?? 'Other';

/** Things the app asks for first, in the order they are offered at the end of onboarding. */
export type Ask = 'watch' | 'labs' | 'scan' | 'supplements';

export type DayKind = 'training' | 'match' | 'rest';

/** What onboarding keeps (setting "setup"; a backup carries it). */
export interface Setup {
  v: 1;
  /** One to three picks (two before 1.10.0-alpha.33); the first is main. Empty: "Not sure yet? Keep it simple". */
  picks: Goal[];
  tags: Partial<Record<Goal, string[]>>;
  /** Up to three; the first is the main sport. */
  sports: Sport[];
  /** Up to three Polar Flow sport profiles, the first is main (1.10.0-alpha.31; setup/polar.ts). `sports` follows from them. */
  polar?: string[];
  /** What the person already has (Step 3, 1.10.0-alpha.31): it picks the first three bars. */
  has?: ('watch' | 'scale' | 'labs')[];
  /** The sport of each match day, by weekday index 0 (Monday) to 6. */
  matchSport: Partial<Record<number, Sport>>;
  science: boolean;
  /** When onboarding finished (ISO date). */
  at: string;
  /** A phone that already had data when onboarding arrived: it keeps its setup and never saw onboarding. */
  kept?: boolean;
  /** "Want to tailor this?" was answered (Not sure, after a week). */
  tailorAnswered?: boolean;
  /** The "Set up for…" line in My Focus was dismissed. */
  lineHidden?: boolean;
}

export const KEPT: Setup = { v: 1, picks: [], tags: {}, sports: [], matchSport: {}, science: true, at: '', kept: true };

const SHORT: Record<Goal, string> = { athlete: 'athlete', longevity: 'longevity', everyday: 'energy and fitness', coach: 'coaching' };

/** "Set up for: athlete (main), with longevity." With a third: "…, with longevity, plus energy and fitness." */
export function setupLine(s: Setup): string {
  if (!s.picks.length) return 'Set up to keep it simple.';
  const [a, b, c] = s.picks;
  if (!b) return `Set up for: ${SHORT[a!]}.`;
  return c ? `Set up for: ${SHORT[a!]} (main), with ${SHORT[b]}, plus ${SHORT[c]}.` : `Set up for: ${SHORT[a!]} (main), with ${SHORT[b]}.`;
}

/**
 * The sport of a match day on a weekday: its own, else the first of your sports that has matches or races (HIIT, gym,
 * walking and hiking have none).
 */
export function sportOn(s: Setup | null, weekday: number): Sport | null {
  if (!s || s.kept) return null;
  const own = s.matchSport[weekday];
  if (own && s.sports.includes(own) && hasMatches(own)) return own;
  return s.sports.find(hasMatches) ?? null;
}

/** Days since onboarding finished, for "Want to tailor this?" after a week. */
/** Days after setup that My Focus shows the blueprint and the quick test (design board 76, 1.10.0-alpha.31). */
export const DAY_ONE_DAYS = 7;

/** "Day 3": the day of the first week since setup, or null once it has passed (or for a phone that kept its setup). */
export function setupDay(s: Setup | null, today: string): number | null {
  if (!s || s.kept || !s.at) return null;
  const ms = Date.parse(`${today}T12:00:00Z`) - Date.parse(`${s.at.slice(0, 10)}T12:00:00Z`);
  if (!Number.isFinite(ms) || ms < 0) return null;
  const d = Math.round(ms / 86_400_000) + 1;
  return d <= DAY_ONE_DAYS ? d : null;
}

export function tailorDue(s: Setup | null, today: string): boolean {
  if (!s || s.kept || s.picks.length || s.tailorAnswered || !s.at) return false;
  return Date.parse(`${today}T12:00:00Z`) - Date.parse(`${s.at.slice(0, 10)}T12:00:00Z`) >= 7 * 86_400_000;
}
