import type { Tier } from '../data/pack-types';

/**
 * Where a marker is typed or imported (moved from Metabolism.tsx in 1.10.0-alpha.45, so the next best reading on
 * Map › your capacity sends a marker to the same form as its category page does).
 */
const FIELD_TESTS = new Set(['cmj_height', 'grip_strength', 'gait_speed_max', 'single_leg_stance_ec', 'isometric_pull', 'hrr_1min', 'lactate_threshold_hr', 'sts_30s', 'sts_power_rel', 'spo2', 'visual_acuity']);
const BODY_ENTRY = new Set(['weight', 'fat_pct', 'bone_mass', 'body_water', 'fat_free_mass', 'bmr', 'bp_systolic', 'bp_diastolic', 'pwv', 'visceral_fat']);

export function addHref(metricId: string, tier: Tier): string {
  if (metricId.startsWith('dexa_')) return '#/markers/profile/dexa';
  if (metricId.startsWith('diet_')) return '#/markers/profile/diet';
  if (BODY_ENTRY.has(metricId)) return '#/markers/profile/body';
  if (FIELD_TESTS.has(metricId)) return '#/train/rfd';
  return tier === 'R' || tier === 'S' ? '#/markers/lab' : '#/markers/inputs';
}
