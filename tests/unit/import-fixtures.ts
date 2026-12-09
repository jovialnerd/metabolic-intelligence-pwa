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
    { night: '2026-03-01', evaluation: { sleepType: 'SLEEP_PLUS_STAGES', asleepDuration: 'PT7H30M', analysis: { efficiencyPercent: 92.5, continuityIndex: 4.1 }, phaseDurations: { wake: 'PT20M', rem: 'PT1H30M', light: 'PT4H', deep: 'PT2H', unknown: 'PT0S' } } },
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
    trainingLoadReport: { cardioLoad: 95.04, sessionRpe: 'RPE_HARD', perceivedLoad: 450 },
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

