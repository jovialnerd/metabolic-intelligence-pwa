/**
 * Synthetic export archives for the import tests. File names, headers and JSON keys copy
 * the real Withings and Polar exports (Dec 2026); every value is made up.
 */
import { strToU8, zipSync } from 'fflate';
import { openSource } from '../../src/import/source';
import type { FileSource } from '../../src/import/types';

export function zipBlob(files: Record<string, string>, level: 0 | 6 = 6): Blob {
  const z = zipSync(Object.fromEntries(Object.entries(files).map(([k, v]) => [k, [strToU8(v), { level }]])));
  return new Blob([z]);
}

export const WITHINGS_WEIGHT_HEADER = 'Date,"Weight (kg)","Fat mass (kg)","Bone mass (kg)","Muscle mass (kg)","Hydration (kg)",Comments';

export const WITHINGS_FILES: Record<string, string> = {
  'README.txt': 'Below are the details of the data you\'ve exported from Health Mate:\n',
  'weight.csv': [
    WITHINGS_WEIGHT_HEADER,
    '"2026-03-02 08:10:00",80.00,16.00,3.20,60.00,44.00,',
    '"2026-02-01 08:05:00",81.00,,,,,',
    '"2026-01-10 07:55:00",82.50,17.00,3.30,61.00,45.00,'
  ].join('\n'),
  'bp.csv': ['Date,"Heart rate",Systolic,Diastolic,Comments', '"2026-03-05 18:00:00",61,121,79,', '"2026-03-02 08:10:00",88,,,'].join('\n'),
  'pwv.csv': ['date,value', '"2026-03-02 08:10:00",7.9', '"2026-01-10 07:55:00",8.1'].join('\n'),
  'height.csv': ['Date,"Height (m)",Comments', '"2026-01-01 00:00:00",1.80,'].join('\n'),
  'other.csv': [
    'type,date,value,unit,position',
    '"Visceral Fat","2026-03-02 08:10:00",4.2,',
    '"Vascular age","2026-03-02 08:10:00",58,',
    '"Extracellular Water","2026-03-02 08:10:00",19,',
    '"Intracellular Water","2026-03-02 08:10:00",25,',
    '"Basal Metabolic Rate (BMR)","2026-03-02 08:10:00","1,850",',
    '"Muscle Mass for segments","2026-03-02 08:10:00",30.1,kg,Torso',
    '"Muscle Mass for segments","2026-03-02 08:10:00",9.9,kg,"Left leg"',
    '"Fat Mass for segments in mass unit","2026-03-02 08:10:00",0.9,kg,"Right Arm"',
    '"Impedence 50kHz for segments","2026-03-02 08:10:00",480,,Torso',
    '"BIA Error","2026-03-02 08:10:00",0,',
    '"Visceral Fat","2026-01-10 07:55:00",4.5,',
    '"BIA Error","2026-01-10 07:55:00",128,'
  ].join('\n'),
  'raw_hr_hr.csv': 'start,duration,value\n2026-03-01T10:00:00+01:00,"[1,1]","[60,61]"\n',
  'sleep.csv': 'from,to,"light (s)"\n2026-03-01T23:00:00-05:00,2026-03-02T07:00:00-05:00,1000\n'
};

export const POLAR_FILES: Record<string, string> = {
  'nightly_recovery_1234-00000000-0000-0000-0000-000000000001.json': JSON.stringify([
    { night: '2026-03-01', sleepTip: '-1', vitalityTip: '-1', exerciseTip: '-1', meanNightlyRecoveryRri: 1000, meanNightlyRecoveryRmssd: 40, meanNightlyRecoveryRespirationInterval: 4000, recoveryIndicator: 4, recoveryIndicatorSubLevel: 50, ansStatus: 2.5, ansRate: 3, meanBaselineRri: 990 },
    { night: '2026-03-02', sleepTip: '-1', vitalityTip: '-1', exerciseTip: '-1', meanNightlyRecoveryRri: 1200, meanNightlyRecoveryRespirationInterval: 5000 }
  ]),
  'nightly_recovery_blob_1234-00000000-0000-0000-0000-000000000002.json': JSON.stringify([{ hrvData: [] }]),
  'sleep_result_1234-00000000-0000-0000-0000-000000000003.json': JSON.stringify([
    { night: '2026-03-01', evaluation: { sleepType: 'SLEEP_PLUS_STAGES', asleepDuration: 'PT7H30M', analysis: { efficiencyPercent: 92.5, continuityIndex: 4.1 }, phaseDurations: { wake: 'PT20M', rem: 'PT1H30M', light: 'PT4H', deep: 'PT2H', unknown: 'PT0S' } }, sleepResult: { hypnogram: { sleepStart: '2026-02-28T23:12:34.000-05:00', sleepEnd: '2026-03-01T07:02:10.000-05:00' } } },
    { night: '2018-05-01', evaluation: { sleepType: 'SLEEP_PLUS', asleepDuration: 'PT6H45M30S', analysis: { efficiencyPercent: 88 } } }
  ]),
  'sleep_score_1234-00000000-0000-0000-0000-000000000004.json': JSON.stringify([{ night: '2026-03-01', sleepScoreResult: { sleepScore: 77.5 } }]),
  'sleep_wake_1234-00000000-0000-0000-0000-000000000005.json': '[]',
  'fitness-test-results-1234-2026-02-01-09-00-00-000-abc.json': JSON.stringify({ startTime: '2026-02-01T09:00:00.000', fitnessTestResult: { ownIndex: 48, averageHeartRate: 52 } }),
  'orthostatic-test-result-1234-abc.json': JSON.stringify({ startTime: '2026-02-02T07:30:00.000', orthostaticTestResult: { rrAvgSupine: 1200, rrAvgStand: 800, rmssdSupine: 30, rmssdStand: 12 } }),
  'jump-test-result-1234-2026-02-03-18-00-00-000-abc.json': JSON.stringify({ startTime: '2026-02-03T18:00:00.000', jumpTestResult: { jumpTestType: 'JUMP_TEST_TYPE_COUNTER', jumps: [{ flightTime: 400 }, { flightTime: 450 }, { flightTime: 0 }] } }),
  'training-session_2026-03-01T18-00-00_abc.json': JSON.stringify({
    identifier: { id: 'session-new' },
    startTime: '2026-03-01T18:00:00',
    stopTime: '2026-03-01T19:30:00',
    durationMillis: 5400000,
    calories: 800,
    hrAvg: 120,
    hrMax: 160,
    timezoneOffsetMinutes: -300,
    sport: { id: '49' },
    product: { modelName: 'Polar Vantage V2' },
    trainingLoadReport: { cardioLoad: 95.04, sessionRpe: 'RPE_HARD', perceivedLoad: 450, muscleLoad: 812.4 },
    // Made-up physical settings: only maximum, resting heart rate and the curve the sex setting selects are read.
    physicalInformation: { sex: 'FEMALE', maximumHeartRate: 182, restingHeartRate: 55, weightKg: 70, birthday: '1990-01-01' },
    exercises: [{ samples: { heartRate: [120, 121] } }]
  }),
  'training-session_2020-06-01T18-00-00_abc.json': JSON.stringify({ identifier: { id: 'session-old' }, startTime: '2020-06-01T18:00:00', durationMillis: 3600000, sport: { id: '1' }, timezoneOffsetMinutes: -240 }),
  'activity-2026-03-01-abc.json': JSON.stringify({ summary: { stepCount: 1 } }),
  '247ohr_2026_03-abc.json': '{}',
  'ppi_samples_2026_03_1-abc.json': '{}',
  'account-data-1234-abc.json': '{}'
};

export async function source(files: Record<string, string>, name = 'export.zip'): Promise<FileSource> {
  return openSource(zipBlob(files), name);
}

/** Wraps a source to record which entries were unpacked. */
export function counting(src: FileSource): { src: FileSource; read: string[] } {
  const read: string[] = [];
  return {
    read,
    src: {
      ...src,
      readText: (n: string) => {
        read.push(n);
        return src.readText(n);
      }
    }
  };
}

/** A tiny page with the BioAge dashboard's title, inputs and SUPP_MAP shape (made-up values). */
export const BIOAGE_HTML = `<!doctype html><html><head><title>Personalized Cellular Homeostasis Dashboard</title></head><body>
<input type="number" id="in_age" value="60"><input id="in_albumin" value="4.5" data-default="4.5">
<input id="in_mag" value="400"><input id="in_zinc" value="30"><input id="in_vitd" value="5000"><input id="in_creatine" value="5000"><input id="in_egcg" value="500"><input id="in_turmeric" value="3000">
<script>
const SYSTEMS = [ {id:"nad",name:"NAD⁺ Metabolism",baseline33:92,avg65:40}, ];
const SUPP_MAP = [
  // --- Structural ---
  {name:"Magnesium", input:"in_mag", threshold:200, cat:"Structural", targets:[{sys:"nad",boost:3}]},
  {name:'Zinc Picolinate', input:'in_zinc', threshold:15, cat:"Adaptogens", targets:[]},
  {name:"Vitamin D3", input:"in_vitd", threshold:2000, cat:"Anti-Inflammatory", targets:[]},
  {name:"Creatine", input:"in_creatine", threshold:3000, cat:"Mitochondrial", targets:[]},
  {name:"EGCG", input:"in_egcg", threshold:200, cat:"Antioxidant", targets:[]},
  {name:"Turmeric Powder", input:"in_turmeric", threshold:1500, cat:"Superfoods", targets:[]},
];
const AGING_DATA = [ { id:"nad", name:"NAD⁺", decline: 55, at33: "near-peak \\"high\\"" } ];
const PERFORMANCE_DATA = []; const TIMELINE_DATA = []; const VICIOUS_CYCLES = [];
function run() { document.write(SUPP_MAP.length); }
</script></body></html>`;


/**
 * A tiny page with the Metabolic Intelligence dashboard's title and day-plan shape (row keys t, p, n, s, g, st, c;
 * bullets with indented continuations, "·" and "+" joins, a totals row). Made-up rows and doses, not the user's file.
 */
export const METABOLIC_HTML = `<!doctype html><html><head><title>Metabolic Intelligence Dashboard</title></head><body>
<script>
const TRAINING_DAY=[{t:'6:00 AM\\nWAKING\\n(fasted)',p:'X',n:'— FASTED —',s:'• NMN 250mg (fasted)\\n• TMG 500mg',g:'B',st:'',c:''},{t:'7:30 AM\\nBREAKFAST',p:'X',n:'2 OATS BOWLS + berries\\n→ ~20g protein\\n\\n★ COOKING: none',s:'MORNING:\\n• Omega-3 2g EPA + 1g DHA\\n• Benfotiamine 300mg · Rosemary 300mg\\n• Rutin 250mg + Hesperidin 500mg ★\\n  (big claim here)\\n★ SUPERFOODS:\\n• Maca 2g (optional — weak evidence)',g:'B',st:'',c:''},{t:'8:30 AM\\nPRE-WORKOUT\\n(60 min)',p:'X',n:'Snack',s:'• Caffeine 200mg\\n★ COLLAGEN 15g + Vit C 50mg ★\\n  (30-60min pre-exercise)',g:'A',st:'',c:''},{t:'10:00 AM\\nTRAINING',p:'X',n:'— TRAINING —\\nWater',s:'• Electrolytes + water\\n• Optional: easily digestible carbs',g:'',st:'',c:''},{t:'3:30 PM\\nAFTERNOON\\n(4hrs post)',p:'X',n:'SALMON + rice',s:'• Quercetin 500mg ★\\n  All stages + senolytic\\n• NAC 600mg (2nd dose)',g:'',st:'',c:''},{t:'9:30 PM\\nPRE-SLEEP',p:'X',n:'Herbal tea',s:'SLEEP:\\n• Mg L-Threonate 1500mg\\n• Creatine actively trapping ✓\\n⛔ NO L-ARGININE',g:'',st:'',c:''},{t:'DAILY TOTALS: lots',p:'',n:'',s:'',g:'',st:'',c:''}];
const MATCH_DAY=[{t:'7:00 AM\\nBREAKFAST\\n(5-6hrs pre)',p:'X',n:'3 EGGS + toast',s:'• Spirulina 5g\\n• Cocoa 10g (match day only)',g:'',st:'',c:''},{t:'11:00 AM\\n1HR PRE',p:'X',n:'— NO SOLID FOOD —',s:'• Optional: small caffeine',g:'',st:'',c:''},{t:'1:30 PM\\nPOST-MATCH',p:'X',n:'Rice bowl',s:'• Glutamine 15-20g ★ (IF HEAT ≥30°C)',g:'',st:'',c:''}];
const REST_DAY=[{t:'10:00-12:00\\nBREAK FAST',p:'X',n:'4 EGGS',s:'• Pterostilbene 100mg\\n• Beetroot maintenance dose',g:'',st:'',c:''},{t:'3:00 PM\\nLUNCH',p:'X',n:'Salad',s:'• Ginkgo 240mg (rest day only)',g:'',st:'',c:''}];
const QUICK_REF = []; const RFD_PROTOCOLS = []; const CHANGES = []; const SUPERFOODS = []; const PATHWAY_TIMING = [];
</script></body></html>`;

/**
 * A made-up BioAge dashboard page with enough reference data for the Health Score: 5 systems, 3 supplement rules,
 * 2 capacities. Not the user's file; the expected numbers are in tests/unit/health.test.ts (same inputs and lists).
 */
export const HEALTH_HTML = `<!doctype html><html><head><title>Personalized Cellular Homeostasis Dashboard</title></head><body>
${Object.entries({ in_age: '58', in_bf: '14', in_visceral: '4', in_weight: '80', in_protein: '150', in_train_hrs: '9', in_rest: '1', in_vo2: '46', in_sleep: '82', in_egfr: '95', in_hba1c: '5.1', in_glucose: '4.9', in_hdl: '1.8', in_trig: '0.9', in_testo: '18', in_free_t: '260', in_tsh: '1.4', in_vitd_lab: '110', in_sbp: '118', in_dbp: '72', in_pwv: '7.5', in_rhr: '52', in_rpe: '8', in_omega3: '3', in_alpha: '300', in_beta: '150' })
  .map(([k, v]) => `<input type="number" id="${k}" value="${v}">`)
  .join('')}
<script>
const SYSTEMS = [{id:"nad",name:"NAD⁺ Metabolism",baseline33:92,avg65:40},{id:"mtor",name:"mTOR Regulation",baseline33:88,avg65:48},{id:"hormones",name:"Hormonal Balance",baseline33:90,avg65:48},{id:"calcium",name:"Calcium Signaling",baseline33:90,avg65:65},{id:"mito",name:"Mitochondrial QC",baseline33:90,avg65:52}];
const SUPP_MAP = [
  {name:"Alpha", input:"in_alpha", threshold:250, cat:"Made up", targets:[{sys:"nad",boost:12},{sys:"mito",boost:6}]},
  {name:"Omega", input:"in_omega3", threshold:2, cat:"Made up", targets:[{sys:"mtor",boost:3}]},
  {name:"Beta", input:"in_beta", threshold:100, cat:"Made up", targets:[{sys:"calcium",boost:30}]},
];
const AGING_DATA = [];
const PERFORMANCE_DATA = [
  {title:"Aerobic Capacity (VO₂max)", young:95, old:62, unit:"% of maximum", youngLabel:"~45-50 mL/kg/min", oldLabel:"~30-35 mL/kg/min", systems:["mito_dynamics","nad"], explanation:"Made-up explanation for aerobic capacity."},
  {title:"Maximal Strength (1RM)", young:92, old:68, unit:"% of peak", youngLabel:"Peak force", oldLabel:"Lower", systems:["hormones","mtor","calcium"], explanation:"Made-up explanation for strength."}
];
const TIMELINE_DATA = []; const VICIOUS_CYCLES = [];
</script></body></html>`;
