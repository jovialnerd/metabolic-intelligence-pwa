/**
 * The old dashboard's 20 cell systems, grouped by what can measure them (design board
 * "Cell systems"). The dashboard's 0–100 scores are not carried over: 15 of 20 sat at the
 * cap and the points came from supplements, not measurements. What is shown instead is
 * the measured signal, where one exists, and the specialty test named in data pack v08.
 */
export interface SystemDef {
  id: string;
  name: string;
  /** Metric ids that give a measured signal (first one with a value is shown). */
  markers?: string[];
  /** What would measure it, from the v08 marker categories (category id). */
  test?: string;
}

export const MEASURABLE: SystemDef[] = [
  { id: 'ampk', name: 'AMPK sensitivity', markers: ['glucose', 'insulin'] },
  { id: 'pi3k', name: 'PI3K/AKT signalling', markers: ['hba1c'] },
  { id: 'hormones', name: 'Hormonal balance', markers: ['testosterone', 'free_testosterone'] },
  { id: 'hif', name: 'HIF / O₂ sensing', markers: ['hemoglobin', 'bp_systolic'] },
  { id: 'mito', name: 'Mitochondrial QC', markers: ['vo2max_fitness_test'] },
  { id: 'nfkb', name: 'NF-κB / inflammation', markers: ['crp'] },
  { id: 'mtor', name: 'mTOR regulation', markers: ['dexa_alm', 'muscle_mass'], test: 'strength test (Train, v0.5)' },
  { id: 'calcium', name: 'Calcium signalling', markers: ['cmj_height'] }
];

export const SPECIALTY: SystemDef[] = [
  { id: 'nad', name: 'NAD⁺ metabolism', test: 'whole-blood NAD⁺ (cat. 9)' },
  { id: 'nrf2', name: 'Nrf2 antioxidant response', test: 'GSH/GSSG (cat. 30)' },
  { id: 'redox', name: 'Redox homeostasis', test: 'F2-isoprostanes, GSH/GSSG (cat. 30)' },
  { id: 'epigenome', name: 'Epigenetic integrity', test: 'DNA-methylation pace (cat. 19)' },
  { id: 'telomeres', name: 'Telomere maintenance', test: 'telomere length (cat. 19)' },
  { id: 'p53', name: 'p53 / DNA repair', test: 'urinary 8-OHdG (cat. 30)' },
  { id: 'mapk', name: 'MAPK/ERK signalling', test: 'no v08 marker' }
];

export const UNMEASURED: SystemDef[] = [
  { id: 'sirtuins', name: 'Sirtuins' },
  { id: 'foxo', name: 'FOXO stress resistance' },
  { id: 'autophagy', name: 'Autophagy' },
  { id: 'ups', name: 'Proteasome (UPS)' },
  { id: 'upr', name: 'UPR / ER stress' }
];

/** A cell system's name without its bracketed aside: "Proteasome" for "Proteasome (UPS)". */
export function systemName(id: string): string {
  return ([...MEASURABLE, ...SPECIALTY, ...UNMEASURED].find((x) => x.id === id)?.name ?? id).replace(/\s*\(.*\)$/, '');
}
