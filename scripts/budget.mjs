// Bundle budget: gzipped sizes of the built app, checked after `npm run build`.
// Fails (exit 1) when any part is over its budget. Budgets leave room above v0.6.0's sizes
// (shell 121 KB, worker 17 KB, CSS 5 KB, data pack 101 KB, service worker 6 KB, gzipped).
import { readdirSync, readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { join } from 'node:path';

const dist = process.argv[2] ?? 'dist';
const KB = 1024;
// The pack a phone downloads is the one the pointer names; older packs stay on the server for rollback only.
let currentPack = null;
let currentSchema = 1;
try {
  const pointer = JSON.parse(readFileSync(join(dist, 'data/pack.json'), 'utf8'));
  currentPack = pointer.file ?? null;
  currentSchema = pointer.schema ?? 1;
} catch {
  /* no pointer: every pack counts */
}
const budgets = [
  { name: 'app shell JS', test: (f) => /^assets\/index-.*\.js$/.test(f), max: 150 * KB },
  { name: 'import worker JS', test: (f) => /^assets\/parse\.worker-.*\.js$/.test(f), max: 30 * KB },
  { name: 'CSS', test: (f) => /^assets\/index-.*\.css$/.test(f), max: 15 * KB },
  // 1.10.0-alpha.21: onboarding and the source chooser bring their own styles, loaded with those screens.
  { name: 'onboarding CSS', test: (f) => /^assets\/(Onboarding|SourcesChooser)-.*\.css$/.test(f), max: 5 * KB },
  // 1.10.0-alpha.28: Markers › Metabolism brings its own styles, loaded with that screen.
  // 1.10.0-alpha.30: the Add sheet brings its own styles, loaded on first use (or a few seconds after start).
  { name: 'add sheet CSS', test: (f) => /^assets\/AddSheet-.*\.css$/.test(f), max: 5 * KB },
  { name: 'metabolism CSS', test: (f) => /^assets\/Metabolism-.*\.css$/.test(f), max: 5 * KB },
  // 1.10.0-alpha.31: the welcome (its pictures are SVG markup) and the first days' styles, loaded with their screens.
  { name: 'welcome', test: (f) => /^assets\/Welcome-.*\.(js|css)$/.test(f), max: 30 * KB },
  { name: 'first days CSS', test: (f) => /^assets\/FirstDays-.*\.css$/.test(f), max: 5 * KB },
  // the profile accent and the hero card, loaded by every screen that shows one (1.10.0-alpha.46)
  { name: 'hero CSS', test: (f) => /^assets\/hero-.*\.css$/.test(f), max: 2 * KB },
  // day pairs and the two-week test (1.10.0-alpha.47)
  { name: 'day pairs CSS', test: (f) => /^assets\/Pairs-.*\.css$/.test(f), max: 2 * KB },
  // the guided first week and Do Next (1.10.0-alpha.49)
  { name: 'first week CSS', test: (f) => /^assets\/first-week-.*\.css$/.test(f), max: 2 * KB },
  // Daily activity from Health Connect (1.10.0-alpha.50, boards 117–120): the activity screens' own styles. Raised from
  // 2 to 2.5 KB in 1.10.0-alpha.52 for Today's 24-hour dial and the week's new chart (boards 122, 123, 127), and to
  // 3 KB in alpha.53 for swiping between days, weeks and months and the share screen (board 128); the file loads only
  // with Today in Motion, the week, the month, By Sport and Share.
  { name: 'activity CSS', test: (f) => /^assets\/Motion-.*\.css$/.test(f), max: 3 * KB },
  // The ⓘ sheets (1.10.0-alpha.55, boards 136 and 138), loaded with the cards that have one.
  { name: 'info sheet CSS', test: (f) => /^assets\/InfoSheet-.*\.css$/.test(f), max: 1 * KB },
  // Home's group tiles, the head over My Focus and the group pages (1.10.0-alpha.70, boards 171–172).
  { name: 'groups CSS', test: (f) => /^assets\/Groups-.*\.css$/.test(f), max: 1 * KB },
  // The Glycation Map's card, page and stages (1.10.0-alpha.73, boards 173–174), loaded with them.
  { name: 'glycation map CSS', test: (f) => /^assets\/Glycation-.*\.css$/.test(f), max: 2 * KB },
  // Cooking and buying (1.10.0-alpha.74, boards 175–176): their styles and the kitchen pack, in every build.
  { name: 'kitchen CSS', test: (f) => /^assets\/Kitchen-.*\.css$/.test(f), max: 2 * KB },
  { name: 'kitchen pack', test: (f) => /^data\/kitchen-v\d+\.json$/.test(f), max: 40 * KB },
  // The skin AGE reading and early signals (1.10.0-alpha.75, boards 177–178), in every build.
  { name: 'skin reading CSS', test: (f) => /^assets\/SkinAge-.*\.css$/.test(f), max: 2 * KB },
  { name: 'credit JS', test: (f) => /^assets\/Credit-.*\.js$/.test(f), max: 6 * KB },
  { name: 'credit CSS', test: (f) => /^assets\/Credit-.*\.css$/.test(f), max: 1 * KB },
  { name: 'early signal CSS', test: (f) => /^assets\/EarlySignal-.*\.css$/.test(f), max: 1 * KB },
  { name: 'signals pack', test: (f) => /^data\/signals-v\d+\.json$/.test(f), max: 10 * KB },
  // Cardio Load Buildup and the My Focus card's chart (1.10.0-alpha.54, boards 129–134), loaded with either.
  { name: 'cardio load CSS', test: (f) => /^assets\/cardio-chart-.*\.css$/.test(f), max: 2.5 * KB },
  // 1.10.0-alpha.36: the check-in's new parts, the talk screen, the weekly check and the effort tap, loaded with them.
  { name: 'inputs CSS', test: (f) => /^assets\/(inputs|CheckIn|Talk|WeeklyCheck|Workouts)-.*\.css$/.test(f), max: 5 * KB },
  // 1.10.0-alpha.39: the payoff card, Week, Month and Share.
  { name: 'week and share CSS', test: (f) => /^assets\/(phase6d|Week|Month|Share|Payoff)-.*\.css$/.test(f), max: 5 * KB },
  // 1.10.0-alpha.43: Map's lenses, overview graph and category pages bring their own styles, loaded with Map.
  { name: 'map CSS', test: (f) => /^assets\/Map-.*\.css$/.test(f), max: 5 * KB },
  // 1.10.0-alpha.61: pack v10 (schema 2, the merged foods and supplements workbook v03) is 175 items with 1,209
  // screened sources and 368 specific markers, about 410 KB gzipped; schema-1 packs keep the 150 KB budget.
  { name: 'data pack', test: (f) => /^data\/datapack-v\d+\.json$/.test(f) && (!currentPack || f === `data/${currentPack}`), max: (currentSchema >= 2 ? 450 : 150) * KB },
  // 1.10.0-alpha.29: the foods from workbook v10, loaded with the first category page.
  { name: 'foods content', test: (f) => /^assets\/foods-v1-.*\.js$/.test(f), max: 30 * KB },
  { name: 'service worker', test: (f) => f === 'sw.js', max: 10 * KB },
  // 1.10.0-alpha.18: the built-in reference content (Library biology, RFD protocols), loaded on demand.
  { name: 'reference content', test: (f) => /^assets\/reference-v1-.*\.js$/.test(f), max: 30 * KB },
  // 1.10.0-alpha.19: the science foundation (references by age, system pages, goal path), loaded on demand.
  { name: 'science content', test: (f) => /^assets\/science-v1-.*\.js$/.test(f), max: 30 * KB }
];

const files = [];
const walk = (dir, rel = '') => {
  for (const e of readdirSync(join(dist, rel), { withFileTypes: true })) {
    const r = rel ? `${rel}/${e.name}` : e.name;
    if (e.isDirectory()) walk(dir, r);
    else files.push(r);
  }
};
walk(dist);

// 1.10.0-alpha.59: the lifestyle pack ships in staging builds only (vite.config.ts, lifestylePack).
let mode = null;
try {
  mode = JSON.parse(readFileSync(join(dist, 'data/version.json'), 'utf8')).mode ?? null;
} catch {
  /* no version file */
}
const lifestyleFiles = files.filter((f) => /^data\/lifestyle-v\d+\.json$/.test(f));
if (mode === 'staging') budgets.push({ name: 'lifestyle pack', test: (f) => lifestyleFiles.includes(f), max: 80 * KB });
// 1.10.0-alpha.72: the glycation pack (workbook v05's AGE layer) too, staging only (vite.config.ts, glycationPack).
const glycationFiles = files.filter((f) => /^data\/glycation-v\d+\.json$/.test(f));
if (mode === 'staging') budgets.push({ name: 'glycation pack', test: (f) => glycationFiles.includes(f), max: 150 * KB });

let failed = false;
if (mode !== 'staging' && lifestyleFiles.length) {
  failed = true;
  console.log(`FAIL lifestyle pack in a ${mode ?? 'unknown'} build: ${lifestyleFiles.join(', ')} (staging only)`);
}
if (mode !== 'staging' && glycationFiles.length) {
  failed = true;
  console.log(`FAIL glycation pack in a ${mode ?? 'unknown'} build: ${glycationFiles.join(', ')} (staging only)`);
}
for (const b of budgets) {
  const size = files.filter(b.test).reduce((a, f) => a + gzipSync(readFileSync(join(dist, f)), { level: 9 }).length, 0);
  const ok = size > 0 && size <= b.max;
  if (!ok) failed = true;
  console.log(`${ok ? 'ok  ' : 'OVER'} ${b.name.padEnd(18)} ${(size / KB).toFixed(1).padStart(7)} KB gz  (budget ${+(b.max / KB).toFixed(1)} KB)${size === 0 ? '  — not found' : ''}`);
}
process.exit(failed ? 1 : 0);
