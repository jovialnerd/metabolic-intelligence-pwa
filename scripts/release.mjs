// Packages dist/ for a manual upload, in two batches.
//
//   npm run build            (or npm run build:staging)
//   npm run release
//
// Writes release/mi-pwa-v<version>[-staging].zip containing:
//   1-upload-first/   everything except the three files below
//   2-upload-last/    sw.js, index.html, data/version.json
//   UPLOAD.md         what to upload, in which order, with SHA-256 sums
//
// Uploading folder 1 before folder 2 means a phone never receives a service
// worker or page that points at files not yet on the server.

import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { zipSync } from 'fflate';

const root = new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const dist = join(root, 'dist');
const LAST = ['sw.js', 'index.html', 'data/version.json'];

if (!existsSync(join(dist, 'data', 'version.json'))) {
  console.error('dist/ is missing or incomplete. Run "npm run build" (or "npm run build:staging") first.');
  process.exit(1);
}

const info = JSON.parse(readFileSync(join(dist, 'data', 'version.json'), 'utf8'));
const label = `mi-pwa-v${info.app}${info.mode === 'staging' ? '-staging' : ''}`;

function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

const files = walk(dist).map((p) => relative(dist, p).split(sep).join('/')).sort();
const sha = (rel) => createHash('sha256').update(readFileSync(join(dist, rel))).digest('hex');
const first = files.filter((f) => !LAST.includes(f));
const last = LAST.filter((f) => files.includes(f));

const entries = {};
for (const f of first) entries[`${label}/1-upload-first/${f}`] = readFileSync(join(dist, f));
for (const f of last) entries[`${label}/2-upload-last/${f}`] = readFileSync(join(dist, f));

const lines = [
  `# Upload ${label}`,
  '',
  `App ${info.app} · mode ${info.mode} · data pack ${info.pack ?? 'none'} · built ${info.built}`,
  '',
  info.mode === 'staging'
    ? 'STAGING build. Upload it into the `staging/` folder of the subdomain (create it once). It has its own service worker, database and cache names (mi-staging-*), so it cannot touch your real data. Open it at https://<your-subdomain>/staging/.'
    : 'PRODUCTION build. Upload it to the root of the subdomain.',
  '',
  'Upload over SFTP or FTPS (never plain FTP), keeping the folder structure:',
  '',
  '1. Everything inside `1-upload-first/`. Overwrite existing files; do not delete older `assets/` or `data/datapack-*.json` files yet.',
  '2. Then everything inside `2-upload-last/`.',
  '3. Open the app on a phone: it should offer "A new version is ready". Then run the checks in the mi-release-verify skill.',
  '',
  'Keep this zip: rolling back means uploading the previous zip the same way.',
  '',
  '## Files',
  '',
  '| Batch | File | SHA-256 |',
  '|---|---|---|',
  ...first.map((f) => `| 1 | ${f} | ${sha(f)} |`),
  ...last.map((f) => `| 2 | ${f} | ${sha(f)} |`),
  ''
];
entries[`${label}/UPLOAD.md`] = new TextEncoder().encode(lines.join('\n'));

mkdirSync(join(root, 'release'), { recursive: true });
const out = join(root, 'release', `${label}.zip`);
writeFileSync(out, zipSync(entries, { level: 9 }));
console.log(`Wrote ${relative(root, out)}: ${first.length} files in batch 1, ${last.length} in batch 2.`);
