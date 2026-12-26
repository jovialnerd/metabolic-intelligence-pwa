/**
 * Caffeine and sleep, one rule for every screen (1.10.0-alpha.40): about 9 hours before bed (Gardiner 2023). From
 * 1.10.0-alpha.62 there is one rule for every dose (Nova, 23 December: "use only 9 h"); until then 200 mg or more
 * asked for 13 hours. Plan › Day still leaves caffeine out within 8 hours of bed, as the data pack says; between that
 * and this rule it stays in the plan, flagged with the same words as Today's guardrail. Never "take more".
 */
export const CAFFEINE_HOURS = 9;
export const needHours = (_mg?: number) => CAFFEINE_HOURS;
const toMin = (t: string) => { const [h, m] = t.split(':').map(Number); return (h ?? 0) * 60 + (m ?? 0); };

/** The last time caffeine fits before `bed`. */
export function caffeineCut(bed: string, mg: number): string {
  const t = (toMin(bed) - needHours(mg) * 60 + 1440) % 1440;
  return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;
}

/** Milligrams from a dose such as "200 mg" or "0.2 g"; 100 mg when it cannot be read. */
export function mgOf(dose: string): number {
  const mg = /(\d+(?:\.\d+)?)\s*mg/.exec(dose);
  if (mg) return Number(mg[1]);
  const g = /(\d+(?:\.\d+)?)\s*g\b/.exec(dose);
  return g ? Number(g[1]) * 1000 : 100;
}

/** The flag for a dose at `time`, or null when it leaves enough time before bed. */
export function caffeineFlag(name: string, dose: string, time: string, bed: string): { detail: string; hoursShort: number } | null {
  const mg = mgOf(dose);
  const gap = (toMin(bed) - toMin(time) + 1440) % 1440;
  const need = needHours(mg) * 60;
  if (gap >= need) return null;
  const h = Math.floor(gap / 60), m = gap % 60;
  return { detail: `${name} at ${time} leaves ${h} h${m ? ` ${m}` : ''} before your ${bed} bedtime; the sleep studies point to about ${CAFFEINE_HOURS} h.`, hoursShort: (need - gap) / 60 };
}

export const CAFFEINE_ADVICE = 'Take it earlier, skip it, or ask your staff.';
