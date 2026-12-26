import type { Goal, Setup, Sport } from './rules';

/**
 * Sports by Polar Flow's sport profiles (support.polar.com/ca-en/polar-flow-sport-profiles; design board 73,
 * 1.10.0-alpha.31): its 18 named groups, one choice each, and the 81 profiles it lists with no group. Each has a
 * kind, which picks the quick test and the capacity your map starts at. Sports the app has its own plans for keep
 * the app's sport id, so match days, Train and the day plan work as before.
 */

export type Kind = 'power' | 'strength' | 'endurance' | 'balance' | 'everyday';
export interface PolarSport {
  id: string;
  label: string;
  kind: Kind;
  set: 'group' | 'single';
  /** The app's own sport, where it has plans for it; any other counts as Other. */
  sport: Sport;
}

type Row = [string, string, Kind, 'group' | 'single', Sport?];
const ROWS: Row[] = [
  ['cycling', "Cycling", 'endurance', 'group', 'cycling'],
  ['dancing', "Dancing", 'balance', 'group'],
  ['downhill-skiing', "Downhill skiing", 'power', 'group'],
  ['duathlon', "Duathlon", 'endurance', 'group'],
  ['group-exercise', "Group exercise", 'endurance', 'group'],
  ['martial-arts', "Martial arts", 'power', 'group'],
  ['motorsports', "Motorsports", 'balance', 'group'],
  ['orienteering', "Orienteering", 'endurance', 'group'],
  ['rowing', "Rowing", 'endurance', 'group'],
  ['running', "Running", 'endurance', 'group', 'running'],
  ['skating', "Skating", 'balance', 'group'],
  ['skiing', "Skiing", 'endurance', 'group'],
  ['swimming', "Swimming", 'endurance', 'group'],
  ['triathlon', "Triathlon", 'endurance', 'group'],
  ['walking', "Walking", 'everyday', 'group', 'walking'],
  ['watersports', "Watersports", 'endurance', 'group'],
  ['windsurfing', "Windsurfing", 'balance', 'group'],
  ['yoga', "Yoga", 'balance', 'group'],
  ['adaptive-water-skiing', "Adaptive water skiing", 'balance', 'single'],
  ['badminton', "Badminton", 'power', 'single'],
  ['baseball', "Baseball", 'power', 'single'],
  ['basketball', "Basketball", 'power', 'single', 'basketball'],
  ['beach-tennis', "Beach tennis", 'power', 'single', 'tennis'],
  ['beach-volley', "Beach volley", 'power', 'single', 'beach'],
  ['bootcamp', "Bootcamp", 'power', 'single', 'gym'],
  ['boxing', "Boxing", 'power', 'single'],
  ['calisthenics', "Calisthenics", 'strength', 'single', 'gym'],
  ['canoeing', "Canoeing", 'endurance', 'single'],
  ['circuit-training', "Circuit training", 'power', 'single', 'gym'],
  ['climbing-indoor', "Climbing (indoor)", 'strength', 'single'],
  ['climbing-outdoor', "Climbing (outdoor)", 'strength', 'single'],
  ['cricket', "Cricket", 'power', 'single'],
  ['cross-trainer', "Cross-trainer", 'endurance', 'single'],
  ['curling', "Curling", 'balance', 'single'],
  ['disc-golf', "Disc golf", 'balance', 'single'],
  ['dog-agility', "Dog agility", 'balance', 'single'],
  ['esports', "Esports", 'balance', 'single'],
  ['field-hockey', "Field hockey", 'power', 'single'],
  ['finnish-baseball', "Finnish baseball", 'power', 'single'],
  ['fitness-boxing', "Fitness boxing", 'power', 'single'],
  ['fitness-racing', "Fitness racing", 'power', 'single'],
  ['floorball', "Floorball", 'power', 'single'],
  ['football', "Football", 'power', 'single', 'football'],
  ['functional-training', "Functional training", 'power', 'single', 'gym'],
  ['futsal', "Futsal", 'power', 'single', 'football'],
  ['golf', "Golf", 'balance', 'single'],
  ['gymnastics', "Gymnastics", 'strength', 'single'],
  ['handball', "Handball", 'power', 'single'],
  ['handcycling', "Handcycling", 'endurance', 'single'],
  ['high-intensity-interval-training', "High-intensity interval training", 'power', 'single', 'hiit'],
  ['ice-hockey', "Ice hockey", 'power', 'single'],
  ['judo', "Judo", 'power', 'single'],
  ['kayaking', "Kayaking", 'endurance', 'single'],
  ['kettlebell', "Kettlebell", 'strength', 'single', 'gym'],
  ['kickboxing', "Kickboxing", 'power', 'single'],
  ['kitesurfing', "Kitesurfing", 'balance', 'single'],
  ['les-mills-barre', "LES MILLS BARRE", 'balance', 'single'],
  ['les-mills-bodyattack', "LES MILLS BODYATTACK", 'power', 'single'],
  ['les-mills-bodybalance', "LES MILLS BODYBALANCE", 'balance', 'single'],
  ['les-mills-bodycombat', "LES MILLS BODYCOMBAT", 'power', 'single'],
  ['les-mills-bodyjam', "LES MILLS BODYJAM", 'everyday', 'single'],
  ['les-mills-bodypump', "LES MILLS BODYPUMP", 'strength', 'single', 'gym'],
  ['les-mills-bodystep', "LES MILLS BODYSTEP", 'endurance', 'single'],
  ['les-mills-core', "LES MILLS CORE", 'strength', 'single'],
  ['les-mills-grit-athletic', "LES MILLS GRIT Athletic", 'power', 'single'],
  ['les-mills-grit-cardio', "LES MILLS GRIT Cardio", 'power', 'single'],
  ['les-mills-grit-strength', "LES MILLS GRIT Strength", 'strength', 'single', 'gym'],
  ['les-mills-rpm', "LES MILLS RPM", 'endurance', 'single'],
  ['les-mills-sh-bam', "LES MILLS SH'BAM", 'everyday', 'single'],
  ['les-mills-sprint', "LES MILLS SPRINT", 'power', 'single'],
  ['les-mills-the-trip', "LES MILLS THE TRIP", 'endurance', 'single'],
  ['les-mills-tone', "LES MILLS TONE", 'strength', 'single'],
  ['obstacle-course-racing', "Obstacle course racing", 'power', 'single'],
  ['other-indoor', "Other indoor", 'everyday', 'single'],
  ['other-outdoor', "Other outdoor", 'everyday', 'single'],
  ['padel', "Padel", 'power', 'single', 'padel'],
  ['pickleball', "Pickleball", 'power', 'single', 'pickleball'],
  ['riding', "Riding", 'balance', 'single'],
  ['ringette', "Ringette", 'power', 'single'],
  ['rope-skipping', "Rope skipping", 'power', 'single'],
  ['rugby', "Rugby", 'power', 'single'],
  ['sailing', "Sailing", 'balance', 'single'],
  ['shooting-indoor', "Shooting (indoor)", 'balance', 'single'],
  ['shooting-outdoor', "Shooting (outdoor)", 'balance', 'single'],
  ['skateboarding', "Skateboarding", 'balance', 'single'],
  ['sled-hockey', "Sled hockey", 'power', 'single'],
  ['snowboarding', "Snowboarding", 'power', 'single'],
  ['soccer', "Soccer", 'power', 'single', 'football'],
  ['squash', "Squash", 'power', 'single'],
  ['strength-training', "Strength training", 'strength', 'single', 'gym'],
  ['surfing', "Surfing", 'balance', 'single'],
  ['table-tennis', "Table tennis", 'power', 'single', 'tabletennis'],
  ['tennis', "Tennis", 'power', 'single', 'tennis'],
  ['trotting', "Trotting", 'balance', 'single'],
  ['ultimate', "Ultimate", 'power', 'single'],
  ['volleyball', "Volleyball", 'power', 'single', 'indoor'],
  ['wheelchair-basketball', "Wheelchair basketball", 'power', 'single', 'basketball'],
  ['wheelchair-racing', "Wheelchair racing", 'endurance', 'single'],
  ['wheelchair-tennis', "Wheelchair tennis", 'power', 'single', 'tennis']
];

export const POLAR: readonly PolarSport[] = ROWS.map(([id, label, kind, set, sport]) => ({ id, label, kind, set, sport: sport ?? 'other' }));
const BY_ID = new Map(POLAR.map((p) => [p.id, p]));
export const polarSport = (id: string): PolarSport | undefined => BY_ID.get(id);

/** The Polar profile that stands for one of the app's sports, for a setup saved before 1.10.0-alpha.31. */
const FROM_SPORT: Partial<Record<Sport, string>> = {
  beach: 'beach-volley', indoor: 'volleyball', tennis: 'tennis', tabletennis: 'table-tennis', pickleball: 'pickleball', padel: 'padel',
  basketball: 'basketball', football: 'soccer', running: 'running', cycling: 'cycling', hiking: 'walking', walking: 'walking',
  hiit: 'high-intensity-interval-training', gym: 'strength-training'
};

/** Up to three Polar profiles: the setup's own, else its sports read as Polar profiles. */
export function polarOf(s: Pick<Setup, 'sports' | 'polar'> | null): string[] {
  if (!s) return [];
  if (s.polar?.length) return s.polar.filter((id) => BY_ID.has(id)).slice(0, 3);
  const out: string[] = [];
  for (const sp of s.sports) {
    const id = FROM_SPORT[sp];
    if (id && !out.includes(id)) out.push(id);
  }
  return out.slice(0, 3);
}

/** The app's sports for three Polar profiles, in order and without repeats (Other at most once). */
export function sportsOf(ids: readonly string[]): Sport[] {
  const out: Sport[] = [];
  for (const id of ids) {
    const sp = BY_ID.get(id)?.sport;
    if (sp && !out.includes(sp)) out.push(sp);
  }
  return out;
}

export interface QuickTest {
  id: 'jump' | 'rhr' | 'sls' | 'sts';
  title: string;
  /** In a sentence: "a quick jump test". */
  short: string;
  when: string;
  text: string;
  fields: string[];
  /** The unit shown beside the boxes. */
  unit: string;
  /** The unit typed, as the metric registry knows it (a jump typed in cm is stored in metres). */
  typed: string;
  /** The metric it saves. */
  metric: string;
  /** The metric the average of the tries is saved to (1.10.0-alpha.36), for tests with several tries. */
  avg?: string;
  /** Several tries; the best one is kept (and, with `avg`, their average too). */
  best: boolean;
  /** Highest is best (the resting pulse: lowest). */
  higher: boolean;
}

export const TESTS: Record<QuickTest['id'], QuickTest> = {
  jump: { id: 'jump', title: 'Quick Jump Test', short: 'a quick jump test', when: 'Daily in week one, then Mon and Thu · 1 min', text: 'Three countermovement jumps, hands on hips. The average counts: it shows tiredness better than the best try, which is kept too. Same surface and shoes each time, so days compare.', fields: ['Jump 1', 'Jump 2', 'Jump 3'], unit: 'cm', typed: 'cm', metric: 'cmj_height', avg: 'cmj_height_avg', best: true, higher: true },
  rhr: { id: 'rhr', title: 'Resting Heart Rate', short: 'your resting pulse', when: 'Each morning · 1 min', text: 'Before you get up: count your pulse for 30 seconds and double it, or let your watch fill it in.', fields: ['Pulse'], unit: 'bpm', typed: 'bpm', metric: 'hr_supine', best: false, higher: false },
  sls: { id: 'sls', title: 'Balance Check', short: 'a one-minute balance check', when: 'Daily in week one, then Mon and Thu · 1 min', text: 'Stand on one leg, eyes closed, arms crossed. Three tries; the average counts, and the best is kept too.', fields: ['Try 1', 'Try 2', 'Try 3'], unit: 's', typed: 's', metric: 'single_leg_stance_ec', avg: 'single_leg_stance_ec_avg', best: true, higher: true },
  sts: { id: 'sts', title: 'Chair Stands', short: 'a 30-second chair test', when: 'Once a week · 1 min', text: 'Stand up and sit down as often as you can in 30 seconds, arms crossed, from a chair without arms.', fields: ['Stands'], unit: 'in 30 s', typed: 'stands', metric: 'sts_30s', best: false, higher: true }
};

/** What a kind sets: its quick test, the capacity the map starts at, and the reference its first bars use. */
interface KindRule {
  test: QuickTest['id'];
  /** A capacity id (health/capacities.ts). */
  cap: string;
  /** A science reference id with values by age. */
  ref: string;
  /** "today’s …" in the athlete headline. */
  word: string;
}

export const KINDS: Record<Kind | 'longevity', KindRule> = {
  power: { test: 'jump', cap: 'power', ref: 'sts30', word: 'explosive power' },
  strength: { test: 'jump', cap: 'strength', ref: 'sts30', word: 'strength' },
  endurance: { test: 'rhr', cap: 'aerobic', ref: 'hrsupine', word: 'endurance' },
  balance: { test: 'sls', cap: 'injury', ref: 'sls', word: 'balance and control' },
  everyday: { test: 'sts', cap: 'recovery', ref: 'sts30', word: 'energy' },
  longevity: { test: 'sts', cap: 'metabolic', ref: 'sts30', word: 'energy' }
};

/** With no sport picked, the main goal decides. */
const GOAL_KIND: Record<Goal, Kind | 'longevity'> = { athlete: 'power', longevity: 'longevity', everyday: 'everyday', coach: 'power' };

export type DataHave = 'watch' | 'scale' | 'labs';

export interface Plan {
  main: Goal;
  /** The main sport's kind, else the main goal's. */
  kind: Kind | 'longevity';
  rule: KindRule;
  test: QuickTest;
  /** The reference behind the first three bars: labs → fasting glucose, a watch → HRV, else the kind's. */
  bars: string;
  /** The main sport's name, when there is one. */
  sport: string | null;
}

/** Everything the blueprint, My Focus's first days, the map and the check-in read from the three steps. */
export function planOf(s: Pick<Setup, 'picks' | 'sports' | 'polar' | 'has'> | null): Plan {
  const main: Goal = s?.picks[0] ?? 'everyday';
  const first = polarOf(s ?? null)[0];
  const p = first ? BY_ID.get(first) : undefined;
  const kind = p ? p.kind : GOAL_KIND[main];
  const rule = KINDS[kind];
  const has = s?.has ?? [];
  const bars = has.includes('labs') ? 'glucose' : has.includes('watch') ? 'rmssd' : rule.ref;
  return { main, kind, rule, test: TESTS[rule.test], bars, sport: p?.label ?? null };
}
