/**
 * Timing and cycling rules (mockup 16). "v08" rules come from the workbook's timing and
 * interaction columns; "v08 adds" are v08 rules the dashboard did not have; "dashboard"
 * rules came from the old dashboard and are shown but never block a dose; "unsupported"
 * marks dashboard claims that v08 does not support.
 */
export type RuleStatus = 'v08' | 'v08 adds' | 'dashboard' | 'unsupported';

export interface Rule {
  title: string;
  note: string;
  status: RuleStatus;
  /** v08 ingredient ids the rule is about, so a rule can show only when the item is in the stack. */
  ingredients: string[];
}

export const SPACING: Rule[] = [
  { title: 'Zinc apart from iron and calcium', note: 'Lunch, away from breakfast algae (spirulina, chlorella)', status: 'v08', ingredients: ['I12'] },
  { title: 'Curcumin with a fatty meal', note: 'Meriva or BCM-95 form', status: 'v08', ingredients: ['I17'] },
  { title: 'Magnesium 2 h from some drugs', note: 'Antibiotics, bisphosphonates, thyroxine', status: 'v08 adds', ingredients: ['I07'] },
  { title: 'No mouthwash with beetroot', note: 'Oral bacteria make the nitrite', status: 'v08 adds', ingredients: ['I10'] },
  { title: 'No caffeine 8 h before bed', note: 'Count coffee, tea and gum', status: 'v08 adds', ingredients: ['I69'] },
  { title: 'NAC 11 h from iron', note: 'Fenton reasoning, not in the data pack', status: 'dashboard', ingredients: ['I21'] },
  { title: 'ALA 10 h from minerals', note: 'Chelation reasoning, not in the data pack', status: 'dashboard', ingredients: ['I20'] },
  { title: 'Arginine NO stack', note: 'L-arginine lacks 2024–26 evidence', status: 'unsupported', ingredients: ['I44'] },
  { title: 'NMN → resveratrol timing', note: 'Neither has enough v08 evidence', status: 'unsupported', ingredients: ['I19', 'I47'] }
];

export const CYCLING: Rule[] = [
  { title: 'Ashwagandha 8–12 weeks, then a break', note: 'Liver enzymes and TSH near week 8', status: 'v08', ingredients: ['I18'] },
  { title: 'Creatine: continuous', note: 'Use a cystatin C eGFR, not creatinine', status: 'v08', ingredients: ['I01'] },
  { title: 'Zinc: check plasma zinc and copper', note: 'Dashboard rule: off 4 of 16 weeks if copper < 70', status: 'v08', ingredients: ['I12'] },
  { title: 'Berberine cycling', note: 'Not in the v08 stack: 1 qualifying source', status: 'unsupported', ingredients: ['I16'] },
  { title: 'Zinc as aromatase inhibitor', note: 'Not a v08 role; v08 grades immunity', status: 'unsupported', ingredients: ['I12'] },
  { title: 'Fenugreek lowers SHBG', note: 'Testosterone data: extracts, insufficient', status: 'unsupported', ingredients: ['I23', 'I75'] },
  { title: 'Vitamin C to raise iron uptake', note: 'Not a v08 role; check ferritin first', status: 'dashboard', ingredients: ['I08'] }
];
