/**
 * Food targets shown in the day plan. Each number comes from a source read in full, with its
 * DOI checked against Crossref (December 2026). They are general guidance for athletes, not a
 * personal prescription: points to discuss with a dietitian or clinician.
 */
export const FOOD_SOURCES = {
  joint2016: {
    short: 'AND/DC/ACSM 2016',
    cite: 'Thomas DT, Erdman KA, Burke LM. Nutrition and athletic performance: joint position statement of the Academy of Nutrition and Dietetics, Dietitians of Canada and the American College of Sports Medicine. Med Sci Sports Exerc 2016;48(3):543–68.',
    doi: '10.1249/MSS.0000000000000852'
  },
  masters2025: {
    short: 'Franzke 2025',
    cite: 'Franzke B, et al. Protein intake, physical performance and body composition in master athletes: a short scoping review. Nutrients 2025;17(3):498.',
    doi: '10.3390/nu17030498'
  },
  heat2024: {
    short: 'McCubbin 2024',
    cite: 'McCubbin AJ, Irwin CG, Costa RJS. Nourishing physical productivity and performance on a warming planet: challenges and nutritional strategies to mitigate exertional heat stress. Curr Nutr Rep 2024;13(3):399–411.',
    doi: '10.1007/s13668-024-00554-8'
  }
} as const;

export const FOOD = {
  /**
   * Protein a meal, g/kg. Joint 2016: 0.3 g/kg after key sessions and every 3–5 h. Franzke 2025:
   * about 0.4 g/kg a meal helps older muscle's blunted response (anabolic resistance).
   */
  proteinMeal: [0.3, 0.4],
  /**
   * Protein a day, g/kg. Franzke 2025: expert groups recommend 1.4–2.0 g/kg/d for exercising
   * people; no masters-specific guideline exists yet. (Joint 2016 gives 1.2–2.0.)
   */
  proteinDay: [1.4, 2.0],
  /** Carbs during 1–2.5 h of exercise, stop-and-start sports included, g/h (joint 2016, Table 1). */
  carbsPlay: [30, 60],
  /** Carbs beyond 2.5–3 h, up to g/h (joint 2016, Table 1). */
  carbsLong: 90,
  /** Rapid refuelling when under 8 h separate two sessions: g/kg/h for the first 4 h (joint 2016, Table 1). */
  refuel: [1.0, 1.2],
  /** Fluid most people drink comfortably, L/h (McCubbin 2024). */
  fluid: [0.4, 0.8],
  /** After exercise, drink this share of the remaining fluid deficit over about 4 h, % (joint 2016; McCubbin 2024). */
  rehydrate: [125, 150]
} as const;

/**
 * Sodium: no drink concentration is set by these sources. Joint 2016: take sodium when sweat
 * sodium losses are large (sweat over 1.2 L/h, salty sweat, or exercise over 2 h). McCubbin
 * 2024: measured sodium replacement matters only once you replace more than 60–80% of fluid lost.
 */
export const SODIUM_LINE = 'Sodium in drinks if play runs past 2 h, or you sweat heavily or salty';

const range = (r: readonly [number, number], kg: number) => `${Math.round(r[0] * kg)}–${Math.round(r[1] * kg)}`;

/** "Protein 25–33 g" at 82 kg, or "Protein 0.3–0.4 g/kg" without a weight. */
export function proteinMeal(kg: number | null): string {
  return kg ? `Protein ${range(FOOD.proteinMeal, kg)} g` : `Protein ${FOOD.proteinMeal[0]}–${FOOD.proteinMeal[1]} g/kg`;
}

export function proteinDay(kg: number | null): string {
  return kg ? `Protein ≈ ${range(FOOD.proteinDay, kg)} g today` : `Protein ${FOOD.proteinDay[0]}–${FOOD.proteinDay[1].toFixed(1)} g/kg today`;
}

/** Lines for the time between matches. */
export function playLines(kg: number | null, caffeineUntil: string | null): string[] {
  const refuel = kg ? `about ${range(FOOD.refuel, kg)} g an hour` : `${FOOD.refuel[0].toFixed(1)}–${FOOD.refuel[1]} g/kg an hour`;
  return [
    `Carbs ${FOOD.carbsPlay[0]}–${FOOD.carbsPlay[1]} g per hour of play; up to ${FOOD.carbsLong} g/h past 2.5 h`,
    `Next match within 8 h: carbs ${refuel} for up to 4 h after each match`,
    SODIUM_LINE,
    `Drink to thirst; ${FOOD.fluid[0]}–${FOOD.fluid[1]} L an hour suits most`,
    ...(caffeineUntil ? [`A second caffeine dose only before ${caffeineUntil}`] : [])
  ];
}

export const SESSION_LINES = [`Drink to thirst; ${FOOD.fluid[0]}–${FOOD.fluid[1]} L an hour suits most`, SODIUM_LINE.replace('play runs', 'it runs')];

export const REHYDRATE_LINE = `Weigh again: over about 4 h, drink ${FOOD.rehydrate[0]}–${FOOD.rehydrate[1]}% of the weight lost`;
