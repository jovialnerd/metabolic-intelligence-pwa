/**
 * The demo kit (1.10.0-alpha.56): made-up files that light every Biological age tile in the staging build: PhenoAge,
 * KDM, DEXA, Vascular age and Skin. Nobody's data: one invented man, born 4 May 1961, values picked by hand (all inside
 * their reference ranges) to read well younger than his 65 years: PhenoAge 48.2, KDM 49.0, DEXA 45.0, Vascular about 47.
 * Dates count back from `end`, so the kit can be made again before a demo:
 *
 *   node --experimental-strip-types --no-warnings=ExperimentalWarning scripts/demo-kit.ts <folder> [YYYY-MM-DD]
 *
 * With the files, Map shows all 8 capacities measured and 30 of the 32 categories (1.10.0-alpha.57 added a marker for
 * 4, 9, 10, 17, 30, 31 and 33); 6 and 35 have no test a person can get. Every value is inside its range and reads well
 * against its age.
 *
 * Files (each goes through Add › Import a file, one undoable batch each):
 *   labs.csv        two routine panels a year apart (PhenoAge's 9, KDM's, insulin, lipids with ApoB and Lp(a), kidney,
 *                   liver, blood count, clotting, electrolytes with bicarbonate, hormones, PSA, micronutrients, faecal
 *                   calprotectin), a specialty draw (Omega-3 Index, DunedinPACE, GrimAge2, IL-6, GDF-15, NAD+,
 *                   GSH:GSSG) and an eye check (eye pressure)
 *   field-tests.csv three rounds of field tests a month apart, in the labs.csv layout
 *   dexa.csv        two DEXA scans, a year apart, all nine inputs and height
 *   Withings-demo.zip  a year of weekly weigh-ins with pulse wave velocity, morning blood pressure and height, laid out
 *                   as a Withings "Export all health data" (weight.csv, bp.csv, pwv.csv, height.csv)
 *   Polar-demo.zip  fitness, orthostatic and jump tests, and eight weeks of Nightly Recharge and sleep, laid out as a
 *                   Polar account export (no workouts)
 * Skin checks come only from the camera, so there is no file for them: SKIN below is what the demo backup holds
 * (e2e/demo-kit.staging.spec.ts writes it), with plain skin-coloured squares in place of face photos.
 */
import { strToU8, zipSync } from 'fflate';

export const DEMO_PERSON = { birthDate: '1961-05-04', sex: 'male' as const };

const pad = (n: number) => String(n).padStart(2, '0');
export function addDays(day: string, n: number): string {
  const t = new Date(`${day}T00:00:00Z`);
  t.setUTCDate(t.getUTCDate() + n);
  return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`;
}

/** A small fixed wobble, so weekly readings are not a straight line (no randomness: the same end gives the same files;
 * the zips carry the end date as their entries' time, so they are byte for byte the same too). */
const wobble = (i: number, amp: number) => Math.round(Math.sin(i * 1.7) * amp * 100) / 100;

/** [marker, unit, ref_low, ref_high, a year ago, ten days ago]: one routine panel a year apart, every value in range. */
const LABS: [string, string, string, string, number, number][] = [
  // PhenoAge's nine, and KDM's urea, total cholesterol and uric acid
  ['albumin', 'g/L', '35', '50', 46, 48],
  ['creatinine', 'µmol/L', '60', '110', 80, 74],
  ['glucose', 'mmol/L', '3.6', '6.0', 5.1, 4.8],
  ['crp', 'mg/L', '0', '3.0', 1.2, 0.4],
  ['lymphocyte_pct', '%', '20', '45', 31, 34],
  ['mcv', 'fL', '80', '100', 89.4, 88.3],
  ['rdw', '%', '11.5', '14.5', 12.8, 12.2],
  ['alp', 'U/L', '40', '129', 66, 58],
  ['wbc', '10⁹/L', '4.0', '11.0', 6.2, 5.6],
  ['urea', 'mmol/L', '2.5', '8.0', 4.2, 3.2],
  ['total_cholesterol', 'mmol/L', '', '5.2', 5.4, 4.8],
  ['uric_acid', 'µmol/L', '200', '420', 330, 300],
  // glucose control, lipids
  ['hba1c', '%', '4.0', '5.9', 5.4, 5.1],
  ['insulin', 'pmol/L', '18', '173', 48, 30],
  ['ldl', 'mmol/L', '', '3.4', 3.3, 2.8],
  ['hdl', 'mmol/L', '1.0', '', 1.4, 1.6],
  ['triglycerides', 'mmol/L', '', '1.7', 1.1, 0.8],
  ['non_hdl', 'mmol/L', '', '4.2', 4.0, 3.2],
  ['apob', 'g/L', '', '1.0', 0.98, 0.82],
  ['lpa_nmol', 'nmol/L', '', '75', 26, 24],
  // kidney, liver, blood
  ['egfr', 'mL/min/1.73m²', '60', '', 88, 95],
  ['cystatin_c', 'mg/L', '0.6', '1.0', 0.92, 0.85],
  ['alt', 'U/L', '', '50', 26, 21],
  ['ast', 'U/L', '', '40', 25, 22],
  ['ggt', 'U/L', '', '60', 24, 18],
  ['hemoglobin', 'g/L', '130', '170', 146, 148],
  ['platelets', '10⁹/L', '150', '400', 228, 235],
  ['inr', 'INR', '0.8', '1.2', 1.0, 1.0],
  ['sodium', 'mmol/L', '135', '145', 140, 140],
  ['potassium', 'mmol/L', '3.5', '5.0', 4.2, 4.3],
  ['bicarbonate', 'mmol/L', '22', '29', 25, 26],
  // a stool test sent with the panel
  ['calprotectin', 'µg/g', '', '50', 34, 28],
  // hormones
  ['testosterone', 'nmol/L', '8.6', '29', 17.8, 19.5],
  ['free_testosterone', 'pmol/L', '200', '620', 330, 360],
  ['shbg', 'nmol/L', '18', '70', 44, 42],
  ['tsh', 'mU/L', '0.4', '4.0', 1.8, 1.6],
  ['free_t4', 'pmol/L', '10', '22', 15.2, 15.5],
  ['igf1', 'nmol/L', '9', '30', 18.0, 19.5],
  ['psa', 'µg/L', '', '4.5', 0.9, 0.9],
  // micronutrients
  ['ferritin', 'µg/L', '30', '400', 120, 105],
  ['transferrin_sat', '%', '20', '50', 29, 32],
  ['vitamin_d_25oh', 'nmol/L', '75', '250', 70, 92],
  ['b12', 'pmol/L', '150', '700', 380, 420],
  ['folate', 'nmol/L', '10', '45', 24, 28],
  ['homocysteine', 'µmol/L', '', '15', 9.6, 8.5],
  ['zinc_plasma', 'µmol/L', '10.7', '18.4', 13.0, 13.5]
];

/** A specialty draw a month ago (tier S): Omega-3 Index, two epigenetic clocks, IL-6, GDF-15, NAD+ and GSH:GSSG. */
const SPECIALTY: [string, string, string, string, number][] = [
  ['omega3_index', '%', '8', '12', 8.6],
  ['dunedinpace', 'y/y', '', '', 0.82],
  ['grimage2', 'y', '', '', 56.4],
  ['il6', 'pg/mL', '', '7.0', 1.2],
  ['gdf15', 'pg/mL', '', '', 820],
  ['nad_blood', 'µmol/L', '', '', 36],
  ['gsh_gssg', 'ratio', '', '', 180]
];

export function labsCsv(end: string): string {
  const draws = [addDays(end, -375), addDays(end, -10)];
  const lines = ['draw_date,lab,marker,value,unit,ref_low,ref_high,fasting'];
  draws.forEach((d, k) => {
    for (const [m, unit, lo, hi, a, b] of LABS) lines.push(`${d},DEMO LAB,${m},${k ? b : a},${unit},${lo},${hi},yes`);
  });
  for (const [m, unit, lo, hi, v] of SPECIALTY) lines.push(`${addDays(end, -30)},DEMO SPECIALTY LAB,${m},${v},${unit},${lo},${hi},no`);
  lines.push(`${addDays(end, -40)},DEMO EYE CLINIC,iop,15,mmHg,10,21,`);
  return `${lines.join('\n')}\n`;
}

/**
 * Field tests (Train › RFD & tests), three rounds a month apart, in the labs.csv layout: grip, isometric pull, chair
 * stands, the fastest 10-m walk, single-leg balance with eyes closed, heart-rate recovery, the lactate threshold, and
 * two home readings: oxygen saturation at rest and visual acuity (logMAR).
 */
const FIELD: [string, string, number, number, number][] = [
  ['grip_strength', 'kg', 39.5, 40.5, 41.0],
  ['isometric_pull', 'kg', 155, 160, 165],
  ['sts_30s', 'stands', 24, 25, 26],
  ['gait_speed_max', 'm/s', 2.52, 2.56, 2.6],
  ['single_leg_stance_ec', 's', 11.5, 12.8, 14.0],
  ['hrr_1min', 'bpm', 30, 32, 34],
  ['lactate_threshold_hr', 'bpm', 138, 140, 142],
  ['spo2', '%', 97, 98, 97],
  ['visual_acuity', 'logMAR', 0.02, 0, 0]
];

export function fieldTestsCsv(end: string): string {
  // the newest round is the newest reading of Neuromuscular Function, so the category stays fresh (labs: due in 122 days)
  const days = [addDays(end, -58), addDays(end, -30), addDays(end, -2)];
  const lines = ['draw_date,lab,marker,value,unit,ref_low,ref_high,fasting'];
  days.forEach((d, k) => {
    for (const [m, unit, ...v] of FIELD) lines.push(`${d},FIELD TESTS,${m},${v[k]},${unit},,,`);
  });
  return `${lines.join('\n')}\n`;
}

export function dexaCsv(end: string): string {
  return [
    'scan_date,bmd_spine,bmd_hip,t_score,z_score,tbs,alm_kg,lean_sym_pct,vat_kg,ag_ratio,fmi,height_cm',
    `${addDays(end, -385)},1.130,0.985,-0.4,0.2,1.34,25.6,96,1.08,0.62,5.6,178`,
    `${addDays(end, -20)},1.150,1.000,-0.2,0.4,1.36,26.4,97,0.96,0.55,5.2,178`
  ].join('\n') + '\n';
}

/** A year of Monday-morning weigh-ins (pulse wave velocity with each) and cuff readings, as Withings exports them. */
export function withingsZip(end: string): Uint8Array {
  const weeks = 52;
  const weight = ['"Date","Weight (kg)","Fat mass (kg)","Bone mass (kg)","Muscle mass (kg)","Hydration (kg)","Comments"'];
  const bp = ['"Date","Heart rate","Systolic","Diastolic","Comments"'];
  const pwv = ['"Date","Value"'];
  for (let k = weeks; k >= 0; k--) {
    const day = addDays(end, -7 * k);
    const f = (weeks - k) / weeks; // 0 a year ago, 1 now
    const w = 79.6 - 1.8 * f + wobble(k, 0.4);
    const fat = 15.6 - 1.5 * f + wobble(k + 3, 0.25);
    weight.push(`"${day} 07:10:00","${w.toFixed(2)}","${fat.toFixed(2)}","3.30","${(w - fat - 3.3).toFixed(2)}","${((w - fat) * 0.72).toFixed(2)}",""`);
    pwv.push(`"${day} 07:10:00","${(7.95 - 0.57 * f + wobble(k + 5, 0.06)).toFixed(2)}"`);
    // under 120/80 all year (the optimal group); about 112 systolic the week before the newest draw, which KDM reads
    bp.push(`"${day} 07:20:00","${Math.round(58 - 2 * f + wobble(k, 2))}","${Math.round(117 - 5 * f + wobble(k + 1, 2))}","${Math.round(74 - 5 * f + wobble(k + 2, 1.5))}",""`);
  }
  const height = ['"Date","Height (m)","Comments"', `"${addDays(end, -365)} 07:05:00","1.78",""`];
  const files = { 'weight.csv': weight, 'bp.csv': bp, 'pwv.csv': pwv, 'height.csv': height };
  return zipSync(Object.fromEntries(Object.entries(files).map(([k, v]) => [k, strToU8(`${v.join('\n')}\n`)])), { mtime: `${end}T12:00:00Z` });
}

/**
 * A Polar account export (Download your data), laid out as Polar writes it, with no workouts: three fitness tests
 * (VO₂max, an estimate), three orthostatic tests (heart rate and HRV lying down), three jump tests (countermovement
 * flight times), and eight weeks of Nightly Recharge, sleep and sleep scores.
 */
export function polarZip(end: string): Uint8Array {
  const files: Record<string, string> = {};
  const at = (d: string, hm: string) => `${d}T${hm}:00.000`;
  [[-90, 39], [-45, 40], [-5, 41]].forEach(([n, v], i) => {
    const d = addDays(end, n!);
    files[`fitness-test-results-1234-${d}-08-00-00-000-demo${i}.json`] = JSON.stringify({ startTime: at(d, '08:00'), fitnessTestResult: { ownIndex: v, averageHeartRate: 54 } });
  });
  [[-60, 54, 41], [-30, 53, 44], [-3, 52, 46]].forEach(([n, hr, rmssd], i) => {
    const d = addDays(end, n!);
    files[`orthostatic-test-result-1234-demo${i}.json`] = JSON.stringify({ startTime: at(d, '07:05'), orthostaticTestResult: { rrAvgSupine: Math.round(60000 / hr!), rrAvgStand: 820, rmssdSupine: rmssd, rmssdStand: 18 } });
  });
  [[-63, [462, 466, 458]], [-35, [470, 465, 472]], [-9, [478, 470, 474]]].forEach(([n, jumps], i) => {
    const d = addDays(end, n as number);
    files[`jump-test-result-1234-${d}-18-00-00-000-demo${i}.json`] = JSON.stringify({ startTime: at(d, '18:00'), jumpTestResult: { jumpTestType: 'JUMP_TEST_TYPE_COUNTER', jumps: (jumps as number[]).map((t) => ({ flightTime: t })) } });
  });
  const nights = Array.from({ length: 56 }, (_, i) => addDays(end, -55 + i));
  const hm = (min: number) => { const r = Math.round(min); return `PT${Math.floor(r / 60)}H${r % 60}M`; };
  files['nightly_recovery_1234-00000000-0000-0000-0000-000000000001.json'] = JSON.stringify(nights.map((night, i) => ({
    night, meanNightlyRecoveryRmssd: Math.round(43 + wobble(i, 3)), meanNightlyRecoveryRri: Math.round(1105 + wobble(i + 2, 15)),
    meanNightlyRecoveryRespirationInterval: Math.round(4100 + wobble(i + 4, 80)), recoveryIndicator: 4 + Math.round(wobble(i + 1, 1)), ansStatus: Math.round((2.4 + wobble(i + 3, 1.2)) * 10) / 10
  })));
  files['sleep_result_1234-00000000-0000-0000-0000-000000000002.json'] = JSON.stringify(nights.map((night, i) => {
    const asleep = 440 + wobble(i, 18); // about 7 h 20 min
    const deep = 85 + wobble(i + 1, 8), rem = 95 + wobble(i + 2, 8), wake = 18 + Math.abs(wobble(i + 3, 6));
    const start = 22 * 60 + 50 + wobble(i + 4, 15); // about 22:50 the evening before
    const t = (d: string, min: number) => { const r = Math.round(min); return `${d}T${String(Math.floor(r / 60) % 24).padStart(2, '0')}:${String(r % 60).padStart(2, '0')}:00.000-05:00`; };
    const endMin = start + asleep + wake - 24 * 60;
    return {
      night,
      evaluation: { sleepType: 'SLEEP_PLUS_STAGES', asleepDuration: hm(asleep), analysis: { efficiencyPercent: Math.round((92 + wobble(i + 5, 1.5)) * 10) / 10, continuityIndex: Math.round((4.0 + wobble(i + 6, 0.2)) * 10) / 10 }, phaseDurations: { wake: hm(wake), rem: hm(rem), light: hm(asleep - deep - rem), deep: hm(deep), unknown: 'PT0S' } },
      sleepResult: { hypnogram: { sleepStart: t(addDays(night, -1), start), sleepEnd: t(night, endMin) } }
    };
  }));
  files['sleep_score_1234-00000000-0000-0000-0000-000000000003.json'] = JSON.stringify(nights.map((night, i) => ({ night, sleepScoreResult: { sleepScore: Math.round((82 + wobble(i + 7, 3)) * 10) / 10 } })));
  return zipSync(Object.fromEntries(Object.entries(files).map(([k, v]) => [k, strToU8(v)])), { mtime: `${end}T12:00:00Z` });
}

/** Sign values of the demo's skin checks: a steady baseline, then fine lines down on the last three (Accomplishment). */
export interface SkinValues { lines: number; texture: number; spots: number; redness: number }
export const SKIN = {
  /** Weekly checks at 08:00, oldest first, from 10 weeks before `end`. */
  checks(end: string): { date: string; v: SkinValues; drivers?: { sun: string; spfDays: number; symptoms: string[] } }[] {
    const lines = [0.40, 0.41, 0.40, 0.40, 0.39, 0.40, 0.39, 0.40, 0.36, 0.35, 0.34];
    return lines.map((l, i) => ({
      date: `${addDays(end, -7 * (lines.length - 1 - i))}T08:00:00`,
      v: { lines: l, texture: 3 + wobble(i, 0.03), spots: 0.3 + wobble(i + 2, 0.005), redness: 1 + wobble(i + 4, 0.3) },
      ...(i === lines.length - 1 ? { drivers: { sun: 'lt1', spfDays: 6, symptoms: [] } } : {})
    }));
  },
  /** The noise session, before the first check: ten captures minutes apart; redness too noisy to follow. */
  session(end: string) {
    const d = [-1, 1, -1, 1, 0, 0, -1, 1, 0, 0];
    return { startedAt: `${addDays(end, -72)}T08:00:00`, endedAt: `${addDays(end, -72)}T08:06:00`, values: d.map((x) => ({ lines: 0.4 + x * 0.01, texture: 3 + x * 0.05, spots: 0.3 + x * 0.01, redness: 1 + x * 2 })) };
  }
};

/**
 * Lifestyle answers (1.10.0-alpha.59, lifestyle phase 1): the 7-question habits check, the 6-flag safety check and the
 * monthly check-in (set C), all answered 10 days before `end`. No screen asks them yet, so, like SKIN, they are written
 * straight into the demo backup (e2e/demo-kit.staging.spec.ts). Values are made up and unremarkable.
 */
export const LIFESTYLE_ANSWERS = (end: string): { key: string; value: number | 'Yes' | 'No'; date: string }[] => {
  const date = addDays(end, -10);
  const habits: [string, number][] = [['smoke', 0], ['vape', 0], ['daylight', 60], ['screens', 30], ['upf', 15], ['veg', 500], ['waist', 88]];
  const safety = ['pregnant', 'eatingDisorder', 'heart', 'kidney', 'anticoagulant', 'insulin'];
  const checkIn: [string, number][] = [['phq2', 0], ['gad2', 1], ['lonely', 0]];
  return [...habits.map(([key, value]) => ({ key, value, date })), ...safety.map((key) => ({ key, value: 'No' as const, date })), ...checkIn.map(([key, value]) => ({ key, value, date }))];
};

export interface DemoKit { 'labs.csv': string; 'field-tests.csv': string; 'dexa.csv': string; 'Withings-demo.zip': Uint8Array; 'Polar-demo.zip': Uint8Array }

export function demoKit(end: string): DemoKit {
  return { 'labs.csv': labsCsv(end), 'field-tests.csv': fieldTestsCsv(end), 'dexa.csv': dexaCsv(end), 'Withings-demo.zip': withingsZip(end), 'Polar-demo.zip': polarZip(end) };
}

// As a command: write the three files into a folder.
if (process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, '/').split('/').pop()!)) {
  const { mkdirSync, writeFileSync } = await import('node:fs');
  const { join } = await import('node:path');
  const [dir = 'demo-data', endArg] = process.argv.slice(2);
  const now = new Date();
  const end = endArg ?? `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  mkdirSync(dir, { recursive: true });
  for (const [name, body] of Object.entries(demoKit(end))) writeFileSync(join(dir, name), body);
  console.log(`Demo kit for ${end} written to ${dir}: ${Object.keys(demoKit(end)).join(', ')}`);
}
