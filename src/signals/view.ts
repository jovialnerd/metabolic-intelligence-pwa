/**
 * The skin AGE reading and early signals (Phase 16, boards 177–178; Nova, 25 December; 1.10.0-alpha.75). Pure
 * functions. The reading is rated as the workbook rates it (Profile Input row 124, Glycation Pathway rows 72–77):
 * usual for your age is the average line, slope × age + start, plus or minus your age band's spread; above it is
 * "Above usual", above twice the spread "Well above usual", below it "Below usual"; ages 18 to 70 only, else "Track
 * only". It never changes the Playbook's ranking. Early signals never change a verdict.
 */
import type { EarlySignal, SignalsPack, SkinBand } from './types';

export const SKIN_METRIC = 'skin_af';
export type SkinWord = 'Usual for age' | 'Above usual' | 'Well above usual' | 'Below usual' | 'Track only';

/** The band for an age (the workbook's MATCH(age, from-ages, 1)). */
export function bandFor(p: SignalsPack, age: number): SkinBand | null {
  let hit: SkinBand | null = null;
  for (const b of p.skin.bands) if (b.from <= age) hit = b;
  return hit;
}

/** Usual for this age: the average line and one band's spread either side; null outside 18 to 70 (no rating). */
export function usualFor(p: SignalsPack, age: number | null): { avg: number; lo: number; hi: number; sd: number } | null {
  if (age === null || !(age >= 18 && age <= 70)) return null;
  const sd = bandFor(p, age)?.sd;
  if (sd === null || sd === undefined) return null;
  const avg = p.skin.slope * age + p.skin.start;
  return { avg, lo: avg - sd, hi: avg + sd, sd };
}

/**
 * Usual for your age, as the workbook writes it (Glycation Pathway!B73): "1.64 to 2.36 AU (average 2.00)" from 18 to
 * 70; outside, the study's mean for orientation, with no rating.
 */
export function usualText(p: SignalsPack, age: number | null): string {
  if (age === null) return 'Enter an age';
  const u = usualFor(p, age);
  if (u) return `${u.lo.toFixed(2)} to ${u.hi.toFixed(2)} AU (average ${u.avg.toFixed(2)})`;
  const b = bandFor(p, age);
  if (b && b.mean !== null && b.sd !== null) return `No rating at this age. For orientation: the study for this age found ${b.mean.toFixed(2)} AU on average (spread ${b.sd.toFixed(2)})`;
  return 'No rating at this age.';
}

/** The workbook's word for a reading (Profile Input!G124). */
export function skinWord(p: SignalsPack, value: number, age: number | null): SkinWord {
  const u = usualFor(p, age);
  if (!u) return 'Track only';
  if (value > u.avg + 2 * u.sd) return 'Well above usual';
  if (value > u.hi) return 'Above usual';
  if (value < u.lo) return 'Below usual';
  return 'Usual for age';
}

/** What it means (Glycation Pathway!B74), for the two words that ask for something. */
export function skinMeaning(w: SkinWord): string | null {
  if (w === 'Well above usual') return 'Well above usual: repeat the reading, and have kidneys and blood sugar checked. Smoking and weak kidneys are common reasons.';
  if (w === 'Above usual') return 'Above usual: repeat it in a year. Creams, sunscreen, coffee, smoking or weak kidneys can raise it.';
  return null;
}

/** Glycation Map stage 4's word (Glycation Pathway!D20): Watch above usual, Good otherwise, Track only out of 18–70. */
export function buildUpWord(p: SignalsPack | null, value: number | null, age: number | null): 'Good' | 'Watch' | 'Track only' | 'No data' {
  if (value === null || !p) return 'No data';
  const w = skinWord(p, value, age);
  return w === 'Above usual' || w === 'Well above usual' ? 'Watch' : w === 'Track only' ? 'Track only' : 'Good';
}

/** The smallest real change (the guide's "about 0.6 AU"): a change smaller than this between two readings is noise. */
export const REAL_CHANGE = 0.6;
export function changeLine(prev: number, now: number): string {
  const d = now - prev;
  const by = `${d >= 0 ? 'Up' : 'Down'} ${Number(Math.abs(d).toFixed(2))} AU`;
  return Math.abs(d) < REAL_CHANGE ? `${by}: under the smallest real change (about 0.6 AU), so no change.` : `${by}: more than the smallest real change (about 0.6 AU).`;
}

/** The average of the readings typed (three, as the workbook asks), to two decimals as the AGE Reader shows them. */
export function averageOf(xs: number[]): number | null {
  const ok = xs.filter((x) => Number.isFinite(x));
  return ok.length ? Math.round((ok.reduce((a, b) => a + b, 0) / ok.length) * 100) / 100 : null;
}

export const earlyOf = (p: SignalsPack, id: string): EarlySignal | undefined => p.early.find((e) => e.id === id);
export const isLabelled = (e: EarlySignal): boolean => e.signal.startsWith('Early signal');
