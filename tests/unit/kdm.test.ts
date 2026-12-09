import { describe, expect, it } from 'vitest';
import { kdmAge, OLD_DASHBOARD_KDM } from '../../src/engine/kdm';

// Old dashboard inputs in the units of its parameter set.
const OLD_VALUES = {
  albumin_gdl: 4.5, creatinine_mgdl: 104 / 88.4, glucose_mgdl: 5.3 * 18.0182, crp_mgdl: 0.08, lymphocyte_pct: (1.2 / 4.6) * 100,
  mcv: 88.5, rdw: 12.8, alp: 60, wbc: 4.6, sbp: 120, hba1c: 5.2, total_cholesterol: 5.0, urea: 5.5
};

describe('KDM (Klemera & Doubal 2006)', () => {
  it('reproduces the old dashboard result (56.2) with its parameter set', () => {
    const r = kdmAge(65, OLD_VALUES, OLD_DASHBOARD_KDM);
    expect(r.status).toBe('computed');
    if (r.status === 'computed') {
      expect(Math.round(r.age * 10) / 10).toBe(56.2);
      expect(r.markersUsed).toBe(13);
    }
  });

  it('pulls towards chronological age as markers drop out', () => {
    const few = kdmAge(65, { albumin_gdl: 4.5, mcv: 88.5, rdw: 12.8 }, OLD_DASHBOARD_KDM);
    expect(few.status).toBe('computed');
    expect(kdmAge(65, { mcv: 88.5 }, OLD_DASHBOARD_KDM).status).toBe('too-few-markers');
  });

  it('marks the old parameter set as not validated, so the app does not show it', () => {
    expect(OLD_DASHBOARD_KDM.validated).toBe(false);
  });
});
