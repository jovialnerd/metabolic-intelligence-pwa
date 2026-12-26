/**
 * The BioAge dashboard's Performance Impact tab, ported line for line so the app shows the same numbers:
 * its 20 cell-system scores (the dashboard's calculateScores) and its 8 physical capacities placed between
 * "typical at 65" and "peak at 33" (renderAgingPerformance). These are the dashboard's model, not
 * measurements: the scores add points for supplements, sit at the 100 cap for most systems, and the
 * age-33 and age-65 values have no source in the v08 ledger. The app shows them only as a dashboard estimate.
 *
 * Inputs are the dashboard's saved form values (in_ ids), read the way its getVal read them.
 */

export interface DashSystem {
  id: string;
  name: string;
  baseline33: number;
  avg65: number;
}

export interface DashSupp {
  name: string;
  input: string;
  threshold: number;
  targets: { sys: string; boost: number }[];
}

export interface DashPerf {
  title: string;
  young: number;
  old: number;
  unit: string;
  youngLabel: string;
  oldLabel: string;
  systems: string[];
  explanation: string;
}

/** A form value as the dashboard read it: parseFloat, and 0 for blank or not a number. */
export function formValue(raw: string | undefined): number {
  return parseFloat(raw ?? '') || 0;
}

export type Reader = (id: string) => number;

/**
 * The dashboard's system scores (10–100). With supplements off, every supplement dose input reads 0, as if
 * the doses were cleared in the dashboard's form; nothing else changes.
 */
export function systemScores(read: Reader, systems: DashSystem[], supps: DashSupp[], supplements = true): Record<string, number> {
  const doseIds = new Set(supps.map((s) => s.input));
  const v: Reader = supplements ? read : (id) => (doseIds.has(id) ? 0 : read(id));

  const age = v('in_age');
  const bf = v('in_bf');
  const visceral = v('in_visceral');
  const weight = v('in_weight');
  const pwv = v('in_pwv');
  const sbp = v('in_sbp');
  const dbp = v('in_dbp');
  const rhr = v('in_rhr');
  const sleepScore = v('in_sleep');
  const hrv = v('in_hrv');
  const sleepHrs = v('in_sleep_hrs');
  const deep = v('in_deep');
  const trainHrs = v('in_train_hrs');
  const matches = v('in_matches');
  const rpe = v('in_rpe');
  const rest = v('in_rest');
  const vo2 = v('in_vo2');
  const protein = v('in_protein');
  const fiber = v('in_fiber');
  const omega3 = v('in_omega3');
  const protPerKg = protein / weight;

  const glucose = v('in_glucose');
  const hba1c = v('in_hba1c');
  const testo = v('in_testo');
  const freeT = v('in_free_t');
  const egfr = v('in_egfr');
  const hdl = v('in_hdl');
  const trig = v('in_trig');
  const tgHdl = hdl > 0 ? trig / hdl : 2;
  const hgb = v('in_hgb');
  const rbc = v('in_rbc');
  const wbc = v('in_wbc');
  const lymph = v('in_lymph');
  const ggt = v('in_ggt');
  const alt = v('in_alt');
  const tsh = v('in_tsh');
  const vitdLab = v('in_vitd_lab');
  const b12 = v('in_b12');
  const ferritin = v('in_ferritin');

  const agePenalty = Math.max(0, (age - 30) * 1.2);
  const scores: Record<string, number> = {};

  for (const sys of systems) {
    let base = sys.baseline33;
    const ageEffect = agePenalty * (sys.avg65 < 50 ? 1.4 : sys.avg65 < 55 ? 1.1 : 0.85);
    base -= ageEffect * 0.5;

    if (bf > 25) base -= (bf - 25) * 0.8;
    else if (bf < 15) base += 3;
    if (visceral > 10) base -= (visceral - 10) * 2;
    else if (visceral < 5) base += 3;

    switch (sys.id) {
      case 'nad':
        if (trainHrs > 5) base += Math.min(8, (trainHrs - 5) * 1.5);
        if (vo2 > 45) base += 4;
        else if (vo2 > 38) base += 2;
        else if (vo2 < 30) base -= 3;
        if (sleepScore > 80) base += 4;
        if (age > 40) base -= (age - 40) * 0.6;
        if (egfr > 90) base += 4;
        else if (egfr < 75) base -= 5;
        else if (egfr < 60) base -= 10; // never reached in the dashboard (eGFR < 60 is already < 75); kept as written
        if (hba1c < 5.5) base += 3;
        break;
      case 'sirtuins':
        if (vo2 > 42) base += 3;
        else if (vo2 < 30) base -= 2;
        if (hrv > 50) base += 5;
        else if (hrv < 30) base -= 6;
        if (sleepHrs >= 7 && sleepHrs <= 8.5) base += 4;
        if (deep > 20) base += 3;
        if (vitdLab > 100) base += 4;
        else if (vitdLab < 50) base -= 4;
        if (testo < 15) base -= 3;
        break;
      case 'mtor':
        if (protPerKg > 1.6 && protPerKg < 2.2) base += 4;
        if (trainHrs > 6 && rest >= 1) base += 5;
        if (visceral > 8) base -= 6;
        if (bf > 25) base -= 4;
        if (tgHdl < 1.0) base += 7;
        else if (tgHdl < 1.5) base += 4;
        else if (tgHdl > 2.5) base -= 8;
        if (glucose < 5.0) base += 2;
        else if (glucose > 6.0) base -= 5;
        break;
      case 'ampk':
        if (trainHrs > 6) base += Math.min(10, (trainHrs - 6) * 2);
        if (rpe > 7) base += 3;
        if (vo2 > 40) base += 5;
        else if (vo2 < 35) base -= 4;
        if (visceral > 8) base -= 5;
        if (tgHdl < 1.0) base += 6;
        if (hba1c <= 5.2) base += 4;
        else if (hba1c > 5.7) base -= 5;
        break;
      case 'nfkb':
        if (vo2 > 42) base += 3;
        else if (vo2 < 30) base -= 3;
        if (visceral > 8) base -= 8;
        if (bf > 25) base -= 5;
        if (rhr < 60) base += 4;
        else if (rhr > 80) base -= 5;
        if (omega3 >= 3) base += 3;
        if (ggt < 30) base += 5;
        else if (ggt > 50) base -= 6;
        if (alt < 20) base += 3;
        else if (alt > 40) base -= 5;
        if (wbc > 10) base -= 5;
        else if (wbc >= 4 && wbc <= 7) base += 3;
        break;
      case 'nrf2':
        if (vo2 > 42) base += 3;
        else if (vo2 < 30) base -= 2;
        if (trainHrs > 4) base += 4;
        if (fiber > 30) base += 3;
        if (ggt < 25) base += 5;
        else if (ggt > 40) base -= 4;
        if (ferritin > 50 && ferritin < 200) base += 3;
        else if (ferritin > 300) base -= 5;
        break;
      case 'foxo':
        if (vo2 > 42) base += 3;
        else if (vo2 < 30) base -= 2;
        if (bf < 20) base += 3;
        if (sleepScore > 75) base += 3;
        if (trainHrs > 5) base += 4;
        if (glucose <= 5.3 && hba1c <= 5.2) base += 5;
        else if (glucose > 6.0) base -= 6;
        if (testo < 15) base -= 2;
        break;
      case 'autophagy':
        if (vo2 > 42) base += 3;
        else if (vo2 < 30) base -= 2;
        if (trainHrs > 6) base += 5;
        if (rest >= 1) base += 3;
        if (deep > 18) base += 3;
        if (tgHdl < 1.0) base += 4;
        if (glucose <= 5.0 && hba1c <= 5.0) base += 3;
        break;
      case 'mito':
        if (vo2 > 40) base += 6;
        else if (vo2 < 35) base -= 5;
        if (trainHrs > 5) base += 4;
        if (rhr < 60) base += 3;
        if (egfr > 90) base += 3;
        else if (egfr < 75) base -= 5;
        if (tsh > 0.5 && tsh < 2.5) base += 3;
        else if (tsh > 4.0) base -= 5;
        break;
      case 'redox':
        if (vo2 > 42) base += 3;
        else if (vo2 < 30) base -= 3;
        if (trainHrs > 4 && trainHrs < 15) base += 4;
        if (sleepScore > 80) base += 3;
        if (ggt < 25) base += 5;
        else if (ggt > 50) base -= 6;
        if (ferritin > 300) base -= 6;
        else if (ferritin >= 50 && ferritin <= 200) base += 3;
        break;
      case 'p53':
        if (sleepHrs >= 7) base += 3;
        if (deep > 18) base += 3;
        if (trainHrs > 4 && trainHrs < 14) base += 3;
        if (vitdLab > 75) base += 3;
        if (b12 > 300) base += 3;
        else if (b12 < 200) base -= 5;
        break;
      case 'epigenome':
        if (vo2 > 42) base += 2;
        if (sleepScore > 80) base += 3;
        if (fiber > 30) base += 2;
        if (b12 > 300) base += 4;
        else if (b12 < 200) base -= 6;
        if (hba1c > 5.7) base -= 4;
        break;
      case 'pi3k':
        if (trainHrs > 5) base += 4;
        if (bf < 20) base += 3;
        if (tgHdl < 1.0) base += 8;
        else if (tgHdl > 2.0) base -= 8;
        if (glucose <= 5.3 && hba1c <= 5.2) base += 4;
        break;
      case 'hif':
        if (vo2 > 40) base += 4;
        if (trainHrs > 6) base += 4;
        if (hgb >= 140 && hgb <= 170) base += 4;
        else if (hgb < 140) base -= 5;
        if (rbc < 4.6) base -= 3;
        if (egfr < 75) base -= 4;
        if (ferritin < 30) base -= 5;
        else if (ferritin >= 50 && ferritin <= 200) base += 2;
        break;
      case 'calcium':
        if (vo2 > 42) base += 3;
        else if (vo2 < 30) base -= 2;
        if (sbp < 130 && dbp < 85) base += 4;
        else if (sbp > 140) base -= 5;
        if (pwv < 8) base += 3;
        else if (pwv > 10) base -= 4;
        if (rhr < 65) base += 3;
        if (tsh > 0.5 && tsh < 2.5) base += 3;
        break;
      case 'telomeres':
        if (vo2 > 42) base += 3;
        else if (vo2 < 30) base -= 2;
        if (sleepScore > 80) base += 4;
        if (trainHrs > 4 && trainHrs < 14) base += 3;
        if (hrv > 40) base += 3;
        if (lymph >= 1.0 && lymph <= 3.0) base += 4;
        else if (lymph < 1.0) base -= 5;
        if (vitdLab > 75) base += 2;
        break;
      case 'ups':
        if (deep > 18) base += 3;
        if (sleepHrs >= 7) base += 3;
        if (trainHrs > 4) base += 3;
        if (alt < 25) base += 3;
        else if (alt > 50) base -= 5;
        break;
      case 'hormones':
        if (vo2 > 42) base += 3;
        else if (vo2 < 30) base -= 2;
        if (bf < 20) base += 3;
        if (sleepScore > 80) base += 4;
        if (testo >= 15 && testo <= 30) base += 8;
        else if (testo < 15) base -= 8;
        if (freeT > 250) base += 4;
        else if (freeT < 200) base -= 5;
        if (tsh > 0.5 && tsh < 2.5) base += 3;
        else if (tsh > 4.0) base -= 6;
        if (vitdLab > 100) base += 2;
        break;
      case 'mapk':
        if (vo2 > 42) base += 2;
        if (trainHrs > 4) base += 4;
        if (rpe > 6) base += 2;
        if (matches > 2) base += 3;
        if (tgHdl < 1.5) base += 3;
        if (tsh > 0.5 && tsh < 2.5) base += 2;
        break;
      case 'upr':
        if (deep > 18) base += 3;
        if (sleepHrs >= 7) base += 3;
        if (bf < 22) base += 2;
        if (hba1c <= 5.3) base += 4;
        else if (hba1c > 5.7) base -= 5;
        if (alt < 25) base += 2;
        break;
    }

    for (const s of supps) {
      if (v(s.input) >= s.threshold) for (const t of s.targets) if (t.sys === sys.id) base += t.boost;
    }
    scores[sys.id] = Math.max(10, Math.min(100, Math.round(base)));
  }
  return scores;
}

/** The dashboard's mapping from the Performance Impact system ids to its own (its AC_ID_MAP). */
const AC_ID_MAP: Record<string, string> = {
  pi3k_akt: 'pi3k',
  mito_dynamics: 'mito',
  ddr: 'p53',
  gene_expression: 'epigenome',
  angiogenesis: 'hif',
  satellite_cells: 'telomeres',
  bone: 'calcium',
  muscle_contraction: 'calcium',
  immune_senescence: 'telomeres',
  proteostasis: 'ups'
};

export const systemId = (id: string): string => AC_ID_MAP[id] ?? id;

export interface CapacityEstimate {
  /** Mean of the driving systems' scores (50 when none has a score), as the dashboard rounds it. */
  avg: number;
  /** The capacity, % of maximum, placed between typical at 65 (old) and peak at 33 (young). */
  you: number;
}

/** renderAgingPerformance's estimate for one capacity. */
export function capacityEstimate(p: Pick<DashPerf, 'young' | 'old' | 'systems'>, scores: Record<string, number>): CapacityEstimate {
  let sum = 0;
  let n = 0;
  for (const s of p.systems) {
    const sc = scores[systemId(s)];
    if (sc) {
      sum += sc;
      n++;
    }
  }
  const avg = n > 0 ? Math.round(sum / n) : 50;
  const you = Math.max(p.old, Math.min(p.young, Math.round(p.old + (p.young - p.old) * ((avg - 10) / 90))));
  return { avg, you };
}
