/**
 * Dose windows on Today (mockup 1). Times are defaults the user can change later.
 * Each stack ingredient gets one or more windows; a split dose lists a share per window.
 * The assignment follows the v08 timing column (e.g. "with the largest fat-containing meal"
 * → dinner; "2–3 h before training" → pre-training) and is overridden by a dated dose change.
 */
export const WINDOWS = [
  { id: 'breakfast', label: 'Breakfast', time: '08:00' },
  { id: 'lunch', label: 'Lunch', time: '12:30' },
  { id: 'pre', label: 'Pre-training', time: '14:00' },
  { id: 'post', label: 'Post-training', time: '18:30' },
  { id: 'dinner', label: 'Dinner', time: '19:30' },
  { id: 'winddown', label: 'Wind-down', time: '21:30' }
] as const;

export type WindowId = (typeof WINDOWS)[number]['id'];

export interface WindowShare {
  window: WindowId;
  share: number;
}

const one = (window: WindowId): WindowShare[] => [{ window, share: 1 }];

/** Default windows by v08 ingredient id, from each ingredient's timing text. */
export const DEFAULT_WINDOWS: Record<string, WindowShare[]> = {
  I01: one('breakfast'), // Creatine: daily, any time; with a meal is fine
  I02: [
    { window: 'breakfast', share: 0.5 },
    { window: 'lunch', share: 0.5 }
  ], // Beta-alanine: split doses with meals to limit tingling
  I03: one('pre'), // Citrulline malate: about 60 min before training
  I05: one('post'), // Whey: after training
  I06: one('dinner'), // Omega-3: with the largest fat-containing meal
  I07: one('winddown'), // Magnesium glycinate: evening
  I08: one('breakfast'), // Vitamin C: with an iron-containing meal, not around training
  I10: one('pre'), // Beetroot: 2–3 h before training
  I11: one('dinner'), // D3 + K2: with a fat-containing meal
  I12: one('lunch'), // Zinc: with food, apart from iron and calcium (breakfast algae)
  I17: one('lunch'), // Curcumin: with meals
  I18: one('winddown'), // Ashwagandha: evening or split
  I20: one('lunch'), // ALA: before a meal, away from training
  I21: one('dinner'), // NAC: away from training
  I22: one('breakfast'), // TMG: with meals
  I23: one('lunch'), // Fenugreek: with meals
  I24: one('breakfast'), // Spirulina: any
  I25: one('breakfast'), // Chlorella: any
  I28: one('dinner'), // Astaxanthin: with a fat-containing meal
  I32: one('lunch'), // Cinnamon: with meals
  I33: one('dinner'), // Ubiquinol: with a fat-containing meal
  I37: one('winddown'), // L-Theanine: evening
  I40: one('breakfast'), // Probiotic: with or just before a meal
  I45: one('breakfast'), // Pomegranate: with a meal
  I69: one('pre') // Caffeine: 30–60 min before play
};

export function windowsFor(ingredientId: string, override?: WindowId): WindowShare[] {
  if (override) return one(override);
  return DEFAULT_WINDOWS[ingredientId] ?? one('breakfast');
}

export function windowLabel(id: WindowId): string {
  return WINDOWS.find((w) => w.id === id)?.label ?? id;
}
