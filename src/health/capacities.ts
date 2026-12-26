import type { MarkerLog } from '../data/db';

/**
 * The 8 performance capacities (the BioAge dashboard's Performance Impact tab), as this app measures them
 * (1.10.0-alpha.19). Each shows the user's own latest reading beside the published value at 25 and at their
 * own age, where a source has one. The dashboard's "% of maximum at 33 and 65" and its supplement-point
 * scores are not used. One list for Today › Health Score and Train › RFD, so both say the same.
 */
export interface CapacityDef {
  id: string;
  name: string;
  /** What measures it, best first: the first one with a reading is shown. */
  metrics: string[];
  how: string;
  /** The app's system ids the dashboard ties to it (its PERFORMANCE_DATA[].systems). */
  systems: string[];
  /** A goal path that explains it, where one exists. */
  goal?: string;
}

export const CAPACITIES: CapacityDef[] = [
  { id: 'aerobic', name: 'Aerobic Capacity (VO₂max)', metrics: ['vo2max_fitness_test'], how: 'VO₂max: Polar fitness test, or a lab test with gas analysis (cat. 23)', systems: ['mito', 'nad', 'hif', 'redox', 'calcium', 'ampk'] },
  // 1.10.0-alpha.26: each capacity starts with a measure that has published values by age; the measure it had before
  // stays as a fallback, so a reading already entered still counts. Grip is the consensus measure of muscle strength.
  { id: 'strength', name: 'Maximal Strength', metrics: ['grip_strength', 'isometric_pull'], how: 'grip strength, best of 3 with the stronger hand (cat. 22), or an isometric pull (cat. 27)', systems: ['hormones', 'mtor', 'calcium', 'mapk', 'pi3k', 'nfkb'] },
  { id: 'power', name: 'Athletic Drive', metrics: ['sts_30s', 'sts_power_rel', 'cmj_height'], how: '30-second chair stands (cat. 22), or jump height', systems: ['calcium', 'hormones', 'mito', 'mapk', 'mtor'], goal: '#/train/goal' },
  { id: 'recovery', name: 'Recovery Capacity', metrics: ['rmssd_supine', 'hrv_rmssd_night', 'hrr_1min'], how: 'HRV lying down or overnight, heart-rate recovery (cat. 25)', systems: ['autophagy', 'sirtuins', 'nrf2', 'foxo', 'hormones', 'nad', 'nfkb'] },
  { id: 'protein', name: 'Muscle Protein Synthesis', metrics: ['dexa_alm'], how: 'DXA lean mass (cat. 27)', systems: ['mtor', 'pi3k', 'hormones', 'ampk', 'upr'] },
  { id: 'metabolic', name: 'Metabolic Flexibility', metrics: ['insulin', 'lactate_threshold_hr'], how: 'HOMA-IR from a fasting insulin and glucose drawn the same morning (cat. 1), or lactate threshold (cat. 23)', systems: ['ampk', 'mito', 'sirtuins', 'pi3k', 'foxo'] },
  { id: 'injury', name: 'Injury Resistance', metrics: ['single_leg_stance_ec', 'joints'], how: 'single-leg balance with eyes closed (cat. 24), or knees, shoulders and Achilles in the morning check-in', systems: ['foxo', 'nrf2', 'telomeres', 'p53', 'nfkb', 'epigenome'] },
  { id: 'neuromuscular', name: 'Neuromuscular Function', metrics: ['gait_speed_max'], how: 'fastest walk over 10 m (cat. 22)', systems: ['calcium', 'telomeres', 'mito', 'redox', 'p53'] }
];

/** The reading that stands for a capacity: the first measured one, a device estimate only when nothing else is there. */
export function capacityReading(c: CapacityDef, latest: Map<string, MarkerLog>): MarkerLog | undefined {
  const rows = c.metrics.map((id) => latest.get(id));
  return rows.find((r) => r && !r.estimate) ?? rows.find(Boolean);
}
