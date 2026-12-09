// Bundle budget: gzipped sizes of the built app, checked after `npm run build`.
// Fails (exit 1) when any part is over its budget. Budgets leave room above v0.6.0's sizes
// (shell 121 KB, worker 17 KB, CSS 5 KB, data pack 101 KB, service worker 6 KB, gzipped).
import { readdirSync, readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { join } from 'node:path';

const dist = process.argv[2] ?? 'dist';
const KB = 1024;
const budgets = [
  { name: 'app shell JS', test: (f) => /^assets\/index-.*\.js$/.test(f), max: 150 * KB },
  { name: 'import worker JS', test: (f) => /^assets\/parse\.worker-.*\.js$/.test(f), max: 30 * KB },
  { name: 'CSS', test: (f) => /^assets\/.*\.css$/.test(f), max: 15 * KB },
  { name: 'data pack', test: (f) => /^data\/datapack-v\d+\.json$/.test(f), max: 150 * KB },
  { name: 'service worker', test: (f) => f === 'sw.js', max: 10 * KB }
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

let failed = false;
for (const b of budgets) {
  const size = files.filter(b.test).reduce((a, f) => a + gzipSync(readFileSync(join(dist, f)), { level: 9 }).length, 0);
  const ok = size > 0 && size <= b.max;
  if (!ok) failed = true;
  console.log(`${ok ? 'ok  ' : 'OVER'} ${b.name.padEnd(18)} ${(size / KB).toFixed(1).padStart(7)} KB gz  (budget ${(b.max / KB).toFixed(0)} KB)${size === 0 ? '  — not found' : ''}`);
}
process.exit(failed ? 1 : 0);
