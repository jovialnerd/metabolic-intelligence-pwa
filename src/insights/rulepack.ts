import { BASE } from '../today/baseline';
/**
 * The insight rule pack: what each card reads, its thresholds, words, evidence and sources.
 * Versioned like the data pack; the engine (engine.ts) holds no numbers of its own beyond these.
 * Design: the "Insight cards: evidence and design" doc (2026-12-11) and canvas boards 46–51; Vascular age, boards 52–53.
 * Thresholds marked "pick" are starting settings to tune on your own data, not published constants.
 */

// 2026.12-4 (1.10.0-alpha.48): the correlation patterns and their thresholds left the pack for the day-pairs engine.
export const RULE_PACK_VERSION = '2026.12-4';

export type Domain = 'recovery' | 'fitness' | 'body' | 'metabolic';
export type Evidence = 'Strong' | 'Moderate' | 'Low';
export interface Source { label: string; url: string }

export const DOMAINS: { id: Domain; label: string }[] = [
  { id: 'recovery', label: 'Recovery and Wellbeing' },
  { id: 'fitness', label: 'Fitness and Performance' },
  { id: 'body', label: 'Body Composition' },
  { id: 'metabolic', label: 'Metabolic and Heart' }
];

const doi = (label: string, d: string): Source => ({ label, url: `https://doi.org/${d}` });
export const SRC = {
  duking: doi('Düking 2021', '10.1016/j.jsams.2021.04.012'),
  plews: doi('Plews 2013', '10.1007/s40279-013-0071-8'),
  saw: doi('Saw 2016', '10.1136/bjsports-2015-094758'),
  hirshkowitz: doi('Hirshkowitz 2015', '10.1016/j.sleh.2014.12.010'),
  walsh: doi('Walsh 2021', '10.1136/bjsports-2020-102025'),
  windred: doi('Windred 2024', '10.1093/sleep/zsad253'),
  schmitt: doi('Schmitt 2015', '10.3389/fphys.2015.00343'),
  lang: doi('Lang 2024', '10.1136/bjsports-2023-107849'),
  tanaka: doi('Tanaka 2008', '10.1113/jphysiol.2007.141879'),
  reid: doi('Reid 2012', '10.1097/JES.0b013e31823b5f13'),
  soligard: doi('Soligard 2016', '10.1136/bjsports-2016-096581'),
  visnes: doi('Visnes 2013', '10.1111/j.1600-0838.2011.01430.x'),
  bahr2014: doi('Bahr 2014', '10.1136/bjsports-2014-093593'),
  cruz: doi('Cruz-Jentoft 2019 (EWGSOP2)', '10.1093/ageing/afy169'),
  bauer: doi('Bauer 2013 (PROT-AGE)', '10.1016/j.jamda.2013.05.021'),
  morton: doi('Morton 2018', '10.1136/bjsports-2017-097608'),
  neeland: doi('Neeland 2019', '10.1016/S2213-8587(19)30084-1'),
  ada: doi('ADA 2025', '10.2337/dc25-S002'),
  mach: doi('Mach 2025 (ESC/EAS)', '10.1093/eurheartj/ehaf190'),
  pearson: doi('Pearson 2003 (CDC/AHA)', '10.1161/01.cir.0000052939.59093.45'),
  mcevoy: doi('McEvoy 2024 (ESC)', '10.1093/eurheartj/ehae178'),
  jones: doi('Jones 2025 (AHA/ACC)', '10.1016/j.jacc.2025.05.007'),
  pwvRef: doi('Reference Values for Arterial Stiffness 2010', '10.1093/eurheartj/ehq165'),
  campo: doi('Campo 2017', '10.1093/ajh/hpx059'),
  spronck: doi('Spronck 2022', '10.1093/ehjdh/ztac036'),
  hughes: doi('Hughes 2013', '10.7326/0003-4819-158-11-201306040-00002'),
  guyuron: doi('Guyuron 2009', '10.1097/PRS.0b013e31819c4d42'),
  leeSkin: doi('Lee 2026', '10.1111/srt.70375'),
  bruno: doi('Bruno 2022', '10.1093/ehjdh/ztac027')
} satisfies Record<string, Source>;

export type InsightId =
  | 'recovery' | 'feeldata' | 'sleeptime' | 'sleepreg' | 'ortho'
  | 'fitness' | 'trainweek' | 'matches' | 'jump' | 'matchday'
  | 'muscle' | 'visceral' | 'bioage'
  | 'glucose' | 'lipids' | 'crp' | 'bp' | 'pwv' | 'vascular' | 'skin';

export interface RuleMeta {
  title: string;
  /** The picker's line. */
  sub: string;
  /** The picker's line with Show the science off, where `sub` carries jargon. */
  plainSub?: string;
  domain: Domain;
  evidence: Evidence;
  /** One line on why it matters, shown on every card. */
  why: string;
  sources: Source[];
  /** Days a card that has left "to be improved" stays out of the Today feed, unless its gap is larger. */
  cooldownDays: number;
  /** The screen that holds its data. */
  href: string;
}

export const RULES: Record<InsightId, RuleMeta> = {
  recovery: {
    title: 'Recovery Status', sub: 'HRV, night heart rate, check-in', domain: 'recovery', evidence: 'Moderate', cooldownDays: 3, href: '#/today/readiness',
    why: 'Adjusting training to HRV left fewer people without progress, though it added no race performance over a fixed plan.',
    sources: [SRC.duking, SRC.plews]
  },
  feeldata: {
    title: 'Feel vs Data', sub: 'Your check-in against HRV', domain: 'recovery', evidence: 'Moderate', cooldownDays: 3, href: '#/today/checkin',
    why: 'How you feel tracks training load more closely than heart rate or blood tests, so when the two disagree the card sides with you.',
    sources: [SRC.saw]
  },
  sleeptime: {
    title: 'Sleep Time', sub: '7-night average', domain: 'recovery', evidence: 'Strong', cooldownDays: 7, href: '#/today/readiness',
    why: 'Adults need 7 to 9 hours (7 to 8 from 65); for athletes, habitual sleep under 7 hours is the warning sign.',
    sources: [SRC.hirshkowitz, SRC.walsh]
  },
  sleepreg: {
    title: 'Sleep Regularity', sub: 'Bedtime and wake time, 14 nights', domain: 'recovery', evidence: 'Moderate', cooldownDays: 7, href: '#/today/readiness',
    why: 'In 60,977 adults, regular sleep timing predicted mortality better than sleep length.',
    sources: [SRC.windred]
  },
  ortho: {
    title: 'Orthostatic Test', sub: 'Weekly lying and standing test', domain: 'recovery', evidence: 'Low', cooldownDays: 7, href: '#/today/checkin',
    why: 'Lying and standing HRV react differently to fatigue; the card shows a trend and makes no claim.',
    sources: [SRC.schmitt]
  },
  fitness: {
    title: 'Aerobic Fitness', sub: 'VO₂max estimate, 6-month trend', domain: 'fitness', evidence: 'Strong', cooldownDays: 28, href: '#/train/week',
    why: 'Each 3.5 mL/kg/min of fitness went with 11 to 17% lower all-cause mortality; a watch estimate is lower-grade than a lab test.',
    sources: [SRC.lang, SRC.tanaka]
  },
  trainweek: {
    title: 'Training Week', sub: 'Load against your last 4 weeks', domain: 'fitness', evidence: 'Moderate', cooldownDays: 7, href: '#/train/week',
    why: 'The IOC consensus names sudden jumps in load as an injury risk and asks for load and well-being to be watched together.',
    sources: [SRC.soligard]
  },
  matches: {
    title: 'Match Exposure', sub: 'Matches per week, joint scores', domain: 'fitness', evidence: 'Moderate', cooldownDays: 7, href: '#/train/week',
    why: 'In volleyball, more match and jump exposure goes with jumper’s knee, low back and shoulder overuse.',
    sources: [SRC.visnes, SRC.bahr2014]
  },
  jump: {
    title: 'Jump Power', sub: 'Jump test, 3-month trend', domain: 'fitness', evidence: 'Moderate', cooldownDays: 28, href: '#/train/rfd',
    why: 'Power fades faster than strength with age, and it is what a jump and a fast first step need.',
    sources: [SRC.reid]
  },
  matchday: {
    title: 'Match Day', sub: 'Recovery, sleep and recent load', domain: 'fitness', evidence: 'Low', cooldownDays: 1, href: '#/train/match',
    why: 'A composite the app builds from your recovery, last night’s sleep and the last 3 days’ load.',
    sources: [SRC.soligard, SRC.walsh]
  },
  muscle: {
    title: 'Muscle Reserve', sub: 'DEXA lean mass, grip, protein', domain: 'body', evidence: 'Strong', cooldownDays: 28, href: '#/markers',
    why: 'Muscle and grip are the reserve that keeps you strong and independent with age; EWGSOP2 sets the cut-offs.',
    sources: [SRC.cruz, SRC.bauer, SRC.morton]
  },
  visceral: {
    title: 'Visceral Fat', sub: 'Visceral fat trend', domain: 'body', evidence: 'Moderate', cooldownDays: 28, href: '#/markers',
    why: 'Fat around the organs is a risk marker of its own; there is no agreed DEXA cut-off, so the card follows your trend.',
    sources: [SRC.neeland]
  },
  bioage: {
    title: 'Biological Age', sub: 'PhenoAge, KDM, DEXA age', plainSub: 'Several age models, from labs and scans', domain: 'body', evidence: 'Moderate', cooldownDays: 28, href: '#/today/bioage',
    why: 'Each method compares your markers with the age they usually go with; the change between draws matters more than one value.',
    sources: []
  },
  glucose: {
    title: 'Glucose Control', sub: 'HbA1c and fasting glucose', domain: 'metabolic', evidence: 'Strong', cooldownDays: 28, href: '#/markers',
    why: 'The ADA bands: HbA1c under 5.7% and fasting glucose under 5.6 mmol/L (100 mg/dL) are in range.',
    sources: [SRC.ada]
  },
  lipids: {
    title: 'Lipids', sub: 'ApoB, LDL, Lp(a) once', domain: 'metabolic', evidence: 'Strong', cooldownDays: 28, href: '#/markers',
    why: 'ApoB and LDL carry cholesterol into the artery wall; Lp(a) is measured once and sets how low your LDL target is.',
    sources: [SRC.mach]
  },
  crp: {
    title: 'Inflammation', sub: 'hs-CRP, two draws', domain: 'metabolic', evidence: 'Moderate', cooldownDays: 28, href: '#/markers',
    why: 'The CDC/AHA bands: under 1 mg/L low, 1 to 3 average, over 3 high, from two tests about 2 weeks apart.',
    sources: [SRC.pearson]
  },
  bp: {
    title: 'Blood Pressure', sub: '7-day home average', domain: 'metabolic', evidence: 'Strong', cooldownDays: 7, href: '#/markers',
    why: 'The 2024 ESC home bands: under 120/70 non-elevated, 135/85 or more above the threshold (140/90 is the clinic line).',
    sources: [SRC.mcevoy, SRC.jones]
  },
  pwv: {
    title: 'Arterial Stiffness', sub: 'Scale pulse wave velocity, trend', domain: 'metabolic', evidence: 'Low', cooldownDays: 28, href: '#/markers',
    why: 'Stiffer arteries carry the pulse faster; the scale measures a different path than a clinic, and one reading scatters by about 1.4 m/s.',
    sources: [SRC.pwvRef, SRC.campo]
  },
  vascular: {
    title: 'Vascular Age', sub: 'Scale pulse wave velocity, matched to your blood pressure', domain: 'metabolic', evidence: 'Low', cooldownDays: 28, href: '#/markers/bioage',
    why: 'Stiffer arteries carry the pulse faster. In clinic studies pulse wave velocity rises with age and blood pressure; scale readings have no outcome data yet, so this card shows a trend, not a risk.',
    sources: [SRC.pwvRef, SRC.campo, SRC.spronck]
  },
  skin: {
    title: 'Skin', sub: 'Weekly face check: fine lines, texture, spots, redness', domain: 'body', evidence: 'Low', cooldownDays: 28, href: '#/markers/bioage/skin',
    why: 'Of the causes of skin ageing you can change, sun matters most: in a 4.5-year trial daily sunscreen slowed it, and in twins sun and smoking made faces look older. Phone photos are rough, so this card follows your own skin against your baseline and reports only changes larger than your own repeat-photo noise.',
    sources: [SRC.hughes, SRC.guyuron, SRC.leeSkin]
  }
};

export const INSIGHT_IDS = Object.keys(RULES) as InsightId[];

/** The recommendations library: fixed actions, each tied to the card that uses it. */
export const ACTIONS = {
  easyDay: 'Make tomorrow easy or a rest day.',
  saveHard: 'Save the hard session for a day back inside your band.',
  bedtimeEarlier: 'Move bedtime 30 minutes earlier for 7 nights.',
  wakeWindow: 'Keep wake time inside a 1-hour window every day, weekends included.',
  holdLoad: 'Hold next week at this week’s load, then build over several weeks.',
  spreadLoad: 'Put an easy day between hard ones this week.',
  cutJumps: 'Cut jump volume for 7 days; if knee pain lasts 2 weeks, see a physiotherapist.',
  power: 'Add short, explosive power work twice a week beside heavy strength work.',
  aerobic: 'Add one structured aerobic or interval session a week.',
  warmUp: 'Warm up longer and pace your first set.',
  protein: 'Raise protein to 1.2 to 1.6 g/kg a day.',
  glucosePlan: 'Ask a clinician about a prevention plan; meanwhile keep your training volume up.',
  crpRepeat: 'Repeat the test about 2 weeks later, when well and not after a hard training block.',
  weighIn: 'Weigh in barefoot at least 3 times every 4 weeks.',
  cuffSameDay: 'Take a cuff reading the same morning as a weigh-in, once a week.'
} as const;

/** Thresholds. Guideline numbers carry their source; the rest are the doc's starting settings. */
export const T = {
  // The night signals' usual range, shared with the morning briefing (src/today/baseline.ts, 1.10.0-alpha.37).
  band: { days: BASE.days, minValues: BASE.minNights, sd: BASE.sd, minWindow: BASE.minWindow },
  hrvStaleDays: 3,
  recovery: { offDays: 3, winDays: 14, readinessLow: 3 },
  feel: { readinessLow: 2.5, energyLow: 2.5, sorenessHigh: 3.5 },
  sleep: { goodH: 7, shortH: 6, minNights: 5 },
  regularity: { nights: 14, minNights: 10, windowMin: 60, wideMin: 180, mostNights: 10 },
  ortho: { staleDays: 14, minTests: 4, lookback: 8 },
  fitness: { metDrop: 3.5, staleDays: 180, holdMonths: 6 },
  load: { jump: 1.3, steady: 0.15, monotony: 2, minWeeks: 3 },
  muscle: { male: { almi: 7.0, grip: 27 }, female: { almi: 5.5, grip: 16 }, near: 0.1, fall: 0.02 },
  glucose: { a1cHigh: 5.7, a1cClin: 6.5, fpgHigh: 5.6, fpgClin: 7.0, staleDays: 400 },
  lipids: { lpaMgdl: 50, lpaNmol: 105, rise: 0.05 },
  crp: { low: 1, high: 3, acute: 10, pairDays: 42, persist: 2 },
  bp: { minDays: 3, minReadings: 3, nonElevated: [120, 70], threshold: [135, 85] },
  pwv: { minReadings: 4, rise: 0.5, bpRise: 5 }
} as const;
