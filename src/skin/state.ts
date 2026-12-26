import type { SkinCheck, SkinDrivers, SkinSession } from '../data/db';
import { noiseBand, SIGN_FMT, SIGN_KEYS, SIGN_LABEL, SIGN_RULES, SIGN_STEP, type Band, type SignKey } from './signs';

/**
 * Skin, Phase 3: one state from your checks, your noise session and your routine. The Skin card on Bio-age, the
 * tile in My Focus, the insight card and the detail all call this one function with the same data, so every screen
 * shows the same state. No age (Phase 4), no 0–100 composite: the card names the sign that moved.
 *
 * A change is called only when a followed sign sits beyond its smallest reportable change (twice its repeat-photo
 * noise) from your baseline on the last two checks in a row, the same way both times. One check alone never moves it.
 */

/** Never a clinician state: a weekly photo is a wellness trend. Words: STATE_WORD, as on every insight card. */
export type SkinCard = 'win' | 'improve' | 'steady' | 'waiting';

/** F10, the routine profile, asked once and kept in settings under SKIN_PROFILE_KEY. */
export interface SkinProfile {
  retinoid?: boolean;
  vitaminC?: boolean;
  acids?: boolean;
  spf?: 'daily' | 'sun' | 'rarely';
  smoking?: 'no' | 'former' | 'yes';
  type?: 'dry' | 'normal' | 'oily' | 'combination';
}
export const SKIN_PROFILE_KEY = 'skin.profile';

export const SKIN_RULE = { baseline: 3, staleDays: 21, trendDays: 84, maxActions: 3 };

/** F9: fixed actions, tied to what you reported and what moved. SPF comes first on sun weeks. */
export const SKIN_ACTIONS = {
  spf: 'Put on SPF 30 or higher every day you spend time outside, before you go out.',
  spfHabit: 'Make sunscreen part of every morning: daily use slowed skin ageing in a 4.5-year trial.',
  retinoid: 'Ask a pharmacist about a retinoid for the night, started on 2 or 3 nights a week.',
  gentle: 'Go gentle for 2 weeks: no scrubs or new acids, a plain moisturiser, and sunscreen.',
  moisturise: 'Moisturise after washing, morning and night.',
  smoking: 'Stopping smoking slows skin ageing; a doctor or pharmacist can help you quit.',
  noise: 'Measure your noise in your usual place and light: 10 photos, about 5 minutes.',
  baseline: 'Take one check a week until 3 form your baseline.',
  check: 'Take this week’s check at your usual time, place and light.'
} as const;

export type SignStatus = 'steady' | 'better' | 'worse' | 'dropped' | 'waiting';
export const SIGN_STATUS_TEXT: Record<SignStatus, string> = { steady: 'Steady', better: 'Down', worse: 'Up', dropped: 'Not followed', waiting: 'Waiting' };

export interface SignTrack {
  key: SignKey;
  band: Band | null;
  baseline?: number;
  latest?: number;
  status: SignStatus;
  /** The last 12 weeks of checks. */
  series: { date: string; v: number }[];
}

export interface SkinState {
  card: SkinCard;
  headline: string;
  detail: string;
  /** The sign that moved, when one did. */
  moved?: SignKey;
  /** How far past the smallest change it is, in steps (0 to 3), to rank the Today feed. */
  gap: number;
  signs: SignTrack[];
  /** Checks read under the current rules. */
  count: number;
  /** The first baseline check and the newest check, for the side-by-side. */
  first?: SkinCheck;
  latest?: SkinCheck;
  stale: boolean;
  drivers?: SkinDrivers;
  actions: string[];
  nextCheck: string;
}

const dayOf = (iso: string) => iso.slice(0, 10);
const days = (a: string, b: string) => Math.round((Date.parse(`${dayOf(b)}T00:00:00Z`) - Date.parse(`${dayOf(a)}T00:00:00Z`)) / 86400000);
const addDays = (d: string, n: number) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;
const list = (xs: string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);

export function skinState(all: readonly SkinCheck[], session: SkinSession | null, profile: SkinProfile, today: string): SkinState {
  const cs = all.filter((c) => c.signs?.rules === SIGN_RULES).sort((a, b) => a.date.localeCompare(b.date));
  const usable = session && session.rules === SIGN_RULES ? session : null;
  const bands = usable ? (Object.fromEntries(SIGN_KEYS.map((k) => [k, noiseBand(k, usable.values.map((v) => v[k]))])) as Record<SignKey, Band>) : null;
  const B = SKIN_RULE.baseline;
  const base = cs.length >= B ? (Object.fromEntries(SIGN_KEYS.map((k) => [k, cs.slice(0, B).reduce((s, c) => s + c.signs![k], 0) / B])) as Record<SignKey, number>) : null;
  const after = cs.slice(B);
  const first = cs[0];
  const latest = cs[cs.length - 1];
  const from = addDays(today, -SKIN_RULE.trendDays);
  const lastTwo = after.slice(-2);

  const signs: SignTrack[] = SIGN_KEYS.map((key) => {
    const band = bands?.[key] ?? null;
    let status: SignStatus = 'waiting';
    if (band && base) {
      if (!band.keep) status = 'dropped';
      else if (lastTwo.length === 2) {
        const [p, q] = lastTwo.map((c) => c.signs![key] - base[key]) as [number, number];
        status = p > band.step && q > band.step ? 'worse' : p < -band.step && q < -band.step ? 'better' : 'steady';
      } else status = 'steady';
    }
    return {
      key, band, status,
      ...(base ? { baseline: base[key] } : {}),
      ...(latest ? { latest: latest.signs![key] } : {}),
      series: cs.filter((c) => dayOf(c.date) >= from).map((c) => ({ date: dayOf(c.date), v: c.signs![key] }))
    };
  });

  const stale = latest ? days(latest.date, today) > SKIN_RULE.staleDays : false;
  const drivers = latest?.drivers;
  const kept = signs.filter((t) => t.band?.keep);

  /** How far past its step a sign sits on the weaker of the last two checks, in steps. */
  const excess = (t: SignTrack) => Math.min(...lastTwo.map((c) => Math.abs(c.signs![t.key] - t.baseline!) / t.band!.step));
  const worse = signs.filter((t) => t.status === 'worse').sort((a, b) => excess(b) - excess(a));
  const better = signs.filter((t) => t.status === 'better').sort((a, b) => excess(b) - excess(a));

  let card: SkinCard = 'waiting';
  let headline: string;
  let detail: string;
  let moved: SignKey | undefined;
  let nextCheck = 'next weekly check';
  if (!latest) {
    headline = 'No check yet';
    detail = 'Take your first weekly check: the same place, time and light each week.';
  } else if (!bands) {
    headline = 'Measure your noise first';
    detail = 'Ten photos taken minutes apart show how much each sign moves on its own, which sets the smallest change worth reporting.';
    nextCheck = 'after your noise session';
  } else if (cs.length < B) {
    headline = `Baseline: ${cs.length} of ${B} checks`;
    detail = `Your first ${B} weekly checks form the baseline that later checks are compared with.`;
  } else if (!kept.length) {
    headline = 'No sign steady enough to follow';
    detail = 'Your noise session found every sign too noisy between repeat photos. Measure again in your usual place and light.';
    nextCheck = 'after your next noise session';
  } else if (stale) {
    headline = 'Last check over 3 weeks ago';
    detail = 'Take this week’s check to see where your skin stands against your baseline.';
  } else if (!after.length) {
    headline = 'Baseline set';
    detail = `From your next weekly check on, each check is compared with your baseline: ${list(kept.map((t) => SIGN_LABEL[t.key]))}.`;
  } else {
    const named = (t: SignTrack, dir: string) => {
      const [p, q] = lastTwo.map((c) => SIGN_FMT[t.key](c.signs![t.key]));
      return `${SIGN_LABEL[t.key]} read ${p} and ${q} on your last 2 checks, ${dir} your baseline of ${SIGN_FMT[t.key](t.baseline!)}; the smallest change your photos can show is ${SIGN_STEP[t.key](t.band!.step)}.`;
    };
    const top = worse[0] ?? better[0];
    if (top) {
      card = worse[0] ? 'improve' : 'win';
      moved = top.key;
      headline = `${SIGN_LABEL[top.key]} ${worse[0] ? 'up' : 'down'} on your last 2 checks`;
      detail = named(top, worse[0] ? 'above' : 'below');
    } else {
      card = 'steady';
      const weeks = Math.max(1, Math.floor(days(first!.date, latest.date) / 7));
      headline = `Steady over ${plural(weeks, 'week')}`;
      detail = `${list(kept.map((t) => SIGN_LABEL[t.key]))} within your noise of the baseline, over ${plural(after.length, 'check')} since it.`;
    }
    const dropped = signs.filter((t) => t.status === 'dropped');
    if (dropped.length) detail += ` Not followed, too noisy: ${list(dropped.map((t) => SIGN_LABEL[t.key]))}.`;
  }

  // F9: SPF first on a sun week, then what moved, what you reported, your routine; at most 3.
  const A: string[] = [];
  const add = (a: string) => { if (!A.includes(a)) A.push(a); };
  if (drivers?.sun && drivers.sun !== '0' && (drivers.spfDays ?? 0) < 7) add(SKIN_ACTIONS.spf);
  else if (profile.spf === 'rarely') add(SKIN_ACTIONS.spfHabit);
  if (!latest) add(SKIN_ACTIONS.check);
  else if (!bands) add(SKIN_ACTIONS.noise);
  else if (cs.length < B) add(SKIN_ACTIONS.baseline);
  else if (stale) add(SKIN_ACTIONS.check);
  if (card === 'improve' && moved !== 'redness' && profile.retinoid !== true) add(SKIN_ACTIONS.retinoid);
  if ((card === 'improve' && moved === 'redness') || drivers?.symptoms.includes('irritated')) add(SKIN_ACTIONS.gentle);
  if (drivers?.symptoms.includes('dry')) add(SKIN_ACTIONS.moisturise);
  if (profile.smoking === 'yes') add(SKIN_ACTIONS.smoking);

  const top = worse[0];
  return {
    card, headline, detail, ...(moved ? { moved } : {}),
    gap: card === 'improve' && top ? Math.min(3, Math.max(0, excess(top) - 1)) : 0,
    signs, count: cs.length,
    ...(first ? { first } : {}), ...(latest ? { latest } : {}),
    stale, ...(drivers ? { drivers } : {}),
    actions: A.slice(0, SKIN_RULE.maxActions), nextCheck
  };
}
