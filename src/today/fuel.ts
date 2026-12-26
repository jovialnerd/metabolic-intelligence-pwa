import type { DayType } from '../train/plan';
import type { Briefing } from './status';

/**
 * Fuel by the day's work (Phase 6, build C, 1.10.0-alpha.38; board 108). Carbohydrate follows the day's work in the
 * bands of the ACSM/AND/DC 2016 joint position (Thomas, Erdman & Burke, Med Sci Sports Exerc 48:543; light 3–5,
 * moderate 5–7, high 6–10 g per kg a day), shown as portions at each meal; the portion counts are the design's simple
 * guide, not a prescription. The briefing can move a day down (Recover, feeling unwell, two hard days, no rest day):
 * fuel steps down with it, never below the light band, and nothing here plans a low-carbohydrate day or lowers fuel to
 * hit a weight.
 */

export type Band = 'light' | 'moderate' | 'high';
export const BAND_G: Record<Band, [number, number]> = { light: [3, 5], moderate: [5, 7], high: [6, 10] };
/** Portions at breakfast, lunch, 1–4 h before the session, and dinner. */
export const PORTIONS: Record<'sport' | 'health', Record<Band, [number, number, number, number]>> = {
  sport: { light: [1, 1, 0, 1], moderate: [1, 2, 1, 2], high: [2, 2, 1, 2] },
  health: { light: [1, 1, 0, 1], moderate: [1, 2, 0, 1], high: [1, 2, 0, 2] }
};

/** The day's band, and whether the briefing moved it down. */
export function bandOf(b: Briefing, type: DayType, sessionMin: number | null): { band: Band; stepped: boolean } {
  const easy = b.status === 'recover' || b.guards.some((g) => g.id === 'unwell' || g.id === 'hard2' || g.id === 'norest');
  const planned: Band = type === 'match' ? 'high' : type === 'training' ? (b.status === 'primed' || (sessionMin ?? 0) > 90 ? 'high' : 'moderate') : 'light';
  return easy ? { band: 'light', stepped: planned !== 'light' } : { band: planned, stepped: false };
}

export const BAND_LINE: Record<Band, string> = {
  light: 'A light day sits in the lowest band.',
  moderate: 'About an hour of training sits in the middle band.',
  high: 'A hard day sits in the top band.'
};

/** Portions at breakfast, lunch, before the session and dinner, for a sport user or a health user. */
export function portionsFor(band: Band, sport: boolean): [number, number, number, number] {
  return PORTIONS[sport ? 'sport' : 'health'][band];
}
