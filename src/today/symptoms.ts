/**
 * "Feeling unwell?" in the morning check-in (Phase 6, build A, 1.10.0-alpha.36). Each symptom has a level, and the
 * highest one sets what the app says: it repeats what you reported, names who to talk to, and never names a cause.
 *
 * - now: chest pain or pressure, breathlessness at rest, dizziness or fainting, a racing or uneven heartbeat. Stop
 *   training and talk to your doctor or medical staff now; emergency services if it is happening now or severe
 *   (AHA/ACC screening history, Maron 2015; ESC sports cardiology, Pelliccia 2021).
 * - head: a head knock. If in doubt, sit it out; checked within 24 hours; emergency signs listed (Amsterdam
 *   consensus, Patricios 2023; UK grassroots guidance, SRA 2024). Under 18: tell a parent or guardian and the coach.
 * - check: pain at rest or at night. Have it checked before loading it (AAP; IOC youth consensus, Bergeron 2015).
 * - staff: fever. Skip training today and talk to your doctor or medical staff (IOC illness consensus, Schwellnus 2022).
 * - easy: a sore throat or cold, or unwell with nothing ticked: an easy day only (Schwellnus 2022).
 */

export type SymptomLevel = 'now' | 'head' | 'check' | 'staff' | 'easy';

/** The day "I’ve spoken to someone" was tapped; Today’s card stays away for the rest of that day. */
export const TALK_DONE_KEY = 'today.talk.done';

export const SYMPTOMS = [
  { id: 'fever', label: 'Fever', level: 'staff' },
  { id: 'cold', label: 'Sore throat or cold', level: 'easy' },
  { id: 'chest', label: 'Chest pain or pressure', level: 'now' },
  { id: 'breath', label: 'Breathless at rest', level: 'now' },
  { id: 'faint', label: 'Dizzy or fainted', level: 'now' },
  { id: 'heart', label: 'Racing or uneven heartbeat', level: 'now' },
  { id: 'head', label: 'Head knock', level: 'head' },
  { id: 'pain', label: 'Pain at rest or at night', level: 'check' }
] as const satisfies readonly { id: string; label: string; level: SymptomLevel }[];

export type SymptomId = (typeof SYMPTOMS)[number]['id'];

/**
 * Joint pain of 4 or more of 5 on the check-in (1.10.0-alpha.40; the Phase 6 red flag, a design default) counts as
 * "have it checked before loading it", like pain at rest. It is not in the list you tick: it comes from the joints item.
 */
export const JOINT_FLAG = 4;
const JOINTS = { id: 'joints', label: 'Joint pain of 4 or more', level: 'check' } as const;
export const withJoints = (symptoms: readonly string[] = [], joints?: number): string[] => (joints !== undefined && joints >= JOINT_FLAG ? [...symptoms, JOINTS.id] : [...symptoms]);

const ORDER: SymptomLevel[] = ['now', 'head', 'check', 'staff', 'easy'];
const byId = new Map<string, { id: string; label: string; level: SymptomLevel }>([...SYMPTOMS, JOINTS].map((s) => [s.id, s]));

export const isSymptom = (x: unknown): x is SymptomId => typeof x === 'string' && byId.has(x) && x !== JOINTS.id;

/** The highest level among what was ticked; 'easy' when unwell with nothing ticked; null when not unwell. */
export function levelOf(unwell: boolean | undefined, symptoms: readonly string[] = []): SymptomLevel | null {
  if (!unwell && !symptoms.length) return null;
  const levels = symptoms.map((s) => byId.get(s)?.level).filter((l): l is SymptomLevel => !!l);
  return ORDER.find((l) => levels.includes(l)) ?? 'easy';
}

/** The levels that open the "Talk to someone now" screen. */
export const TALK_LEVELS: readonly SymptomLevel[] = ['now', 'head', 'check'];

/** "chest pain or pressure and a head knock", in the order of the list. */
export function noted(symptoms: readonly string[], level?: SymptomLevel): string {
  const xs = [...SYMPTOMS, JOINTS].filter((s) => symptoms.includes(s.id) && (!level || s.level === level)).map((s) => s.label.toLowerCase());
  const named = xs.map((x) => (x === 'head knock' ? 'a head knock' : x === 'fever' ? 'a fever' : x));
  return named.length < 2 ? (named[0] ?? '') : `${named.slice(0, -1).join(', ')} and ${named[named.length - 1]}`;
}

/** What the app says, by level, with nothing about cause. */
export function adviceFor(level: SymptomLevel, opts: { under18?: boolean } = {}): string {
  switch (level) {
    case 'now':
      return 'Please stop training and talk to your doctor or medical staff now. If it’s happening now or is severe, call emergency services.';
    case 'head':
      return `If in doubt, sit it out. Get checked within 24 hours. Call emergency services for a severe or worsening headache, repeated vomiting, neck pain, growing confusion or a seizure.${opts.under18 ? ' Tell your parent or guardian and your coach.' : ''}`;
    case 'check':
      return 'Please have this checked before loading it. Training that loads that area waits until then.';
    case 'staff':
      return 'Please skip training today and talk to your doctor or medical staff.';
    case 'easy':
      return 'An easy day only today.';
  }
}

/** The local emergency number from the phone's language region; 112 where it is not known (it works on most mobiles). */
export function emergencyNumber(lang: string = typeof navigator !== 'undefined' ? navigator.language : 'en'): string {
  const region = (lang.split('-')[1] ?? '').toUpperCase();
  const map: Record<string, string> = { US: '911', CA: '911', MX: '911', GB: '999', AU: '000', NZ: '111' };
  return map[region] ?? '112';
}

/** Levels of "Feeling unwell?" that leave today without a Cardio Load range (rest); 'easy' keeps a very low one. */
export const REST_RANGE: readonly SymptomLevel[] = ['now', 'head', 'staff'];
