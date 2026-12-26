/**
 * Travel across time zones (1.10.0-alpha.40; the Phase 6 guardrail, a design default): typed in the morning check-in,
 * kept as a setting, one entry a day. From 3 zones, the guardrail holds about a day per zone eastward and half a day
 * westward (Janse van Rensburg 2021).
 */
export const TRAVEL_KEY = 'today.travel';
export const TRAVEL_MIN_ZONES = 3;

export interface Travel {
  day: string;
  zones: number;
  east: boolean;
}
export type TravelLog = Record<string, Travel>;

const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86_400_000);

/** Days to adjust: one a zone eastward, half a day westward (rounded up). */
export const adjustDays = (t: Pick<Travel, 'zones' | 'east'>) => (t.east ? t.zones : Math.ceil(t.zones / 2));

/** The latest trip of 3 zones or more that still holds on `day`, and the days left. */
export function travelOn(travel: readonly Travel[], day: string): { t: Travel; left: number } | null {
  const t = [...travel].filter((x) => x.day <= day && x.zones >= TRAVEL_MIN_ZONES).sort((a, b) => (a.day < b.day ? 1 : -1))[0];
  if (!t) return null;
  const left = adjustDays(t) - daysBetween(t.day, day);
  return left > 0 ? { t, left } : null;
}
