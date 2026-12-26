#!/usr/bin/env node
// Signals converter (1.10.0-alpha.75, Phase 16, boards 177–178):
//   MetabolicMarkers_Nutrients_SuperFoods_Supplements_vNN.xlsx (v05 on)
//   → public/data/signals-vNN.json + public/data/signals.json + reports/signals-vNN.md
//
//   npm run signals -- --workbook "<path>\MetabolicMarkers_Nutrients_SuperFoods_Supplements_v05.xlsx"
//
// For every build (production too; Nova, 25 December): the skin AGE reading's age table and guide (Glycation Pathway
// section 6), and the Early Signals sheet's rows for supplements. Left out on purpose: the guide's "What it predicts"
// (Nova, 25 December: leave it out), and the Early Signal Evidence rows (each signal keeps its PubMed IDs).
// It never writes to the workbook. Any of these stops the build: a sheet, label or header missing; a number that is
// not a number; an age band that overlaps the one before; a supplement that is not an Ingredient Master item; an early
// signal that disagrees with Ingredient Master's own column; a text that breaks the wording rules.

import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import Ajv from 'ajv/dist/2020.js';
import { readXlsx } from './lib/xlsx-read.mjs';
import { wordingHits } from '../src/content/wording.ts';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SCHEMA_VERSION = 1;
const LEFT_OUT_GUIDE = ['What it predicts'];

const args = {};
const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i++) {
  if (!argv[i].startsWith('--')) continue;
  const next = argv[i + 1];
  args[argv[i].slice(2)] = next && !next.startsWith('--') ? next : true;
}
if (!args.workbook || args.workbook === true) {
  console.error('Usage: npm run signals -- --workbook <path to MetabolicMarkers_Nutrients_SuperFoods_Supplements_vNN.xlsx>');
  process.exit(2);
}
const workbookPath = String(args.workbook);
const vm = /_v(\d+)\.xlsx$/i.exec(basename(workbookPath));
const packVersion = args.pack ? String(args.pack) : vm ? `v${vm[1]}` : null;
if (!packVersion) {
  console.error('Could not tell the version from the file name; pass --pack vNN');
  process.exit(2);
}
const outDir = args.out && args.out !== true ? String(args.out) : join(ROOT, 'public/data');

const errors = [];
const warnings = [];
const err = (m) => errors.push(m);
const warn = (m) => warnings.push(m);
const wb = readXlsx(workbookPath);
const workbookSha = createHash('sha256').update(readFileSync(workbookPath)).digest('hex');
const str = (v) => (v === null || v === undefined ? null : String(v).trim() || null);
const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : typeof v === 'string' && /^-?\d+(\.\d+)?$/.test(v.trim()) ? Number(v) : null);
const sheet = (name) => {
  const s = wb.sheet(name);
  if (!s) {
    err(`Sheet missing: ${name}`);
    return { name, maxRow: 0, maxCol: 0, cell: () => ({ value: null }) };
  }
  return s;
};
function headersAt(s, r, want) {
  const found = new Map();
  for (let c = 1; c <= s.maxCol; c++) {
    const h = str(s.cell(r, c).value);
    if (h) found.set(h, c);
  }
  const out = {};
  for (const [k, h] of Object.entries(want)) {
    const c = h instanceof RegExp ? [...found.entries()].find(([x]) => h.test(x))?.[1] : found.get(h);
    if (!c) err(`${s.name}!row ${r}: header not found: ${h}`);
    else out[k] = c;
  }
  return out;
}

// ---------- Ingredient Master ----------
const im = sheet('Ingredient Master');
const imH = headersAt(im, 4, { id: 'ID', name: 'Ingredient', early: /^Early signal \(never changes the verdict\)/, verdict: 'Verdict' });
const idByName = new Map();
const imEarly = new Map();
for (let r = 5; r <= im.maxRow; r++) {
  const id = str(im.cell(r, imH.id).value);
  if (!id || !/^I\d+$/.test(id)) continue;
  idByName.set(str(im.cell(r, imH.name).value), id);
  imEarly.set(id, str(im.cell(r, imH.early).value));
}

// ---------- Glycation Pathway, section 6: the skin AGE reading ----------
const gp = sheet('Glycation Pathway');
const first = (re, from = 1, to = gp.maxRow) => {
  for (let r = from; r <= to; r++) if (re.test(str(gp.cell(r, 1).value) ?? '')) return r;
  return null;
};
const r6 = first(/^6\.\s/);
const r7 = first(/^7\.\s/, (r6 ?? 1) + 1) ?? gp.maxRow + 1;
const rh = r6 ? first(/^From age$/, r6, r7) : null;
let slope = null;
let start = null;
const bands = [];
const guide = [];
if (!r6 || !rh) err('Glycation Pathway section 6: no table by age (a header row starting "From age")');
else {
  const H = headersAt(gp, rh, { from: 'From age', to: 'To age', source: 'Source', n: 'People (n)', mean: 'Average reading (AU)', sd: 'Usual spread, one SD (AU)', use: 'How this workbook uses it' });
  for (let r = r6 + 1; r < r7; r++) {
    const a = str(gp.cell(r, 1).value);
    const b = gp.cell(r, 2).value;
    if (a === 'Average line: rise per year') slope = num(b);
    else if (a === 'Average line: start') start = num(b);
    else if (r > rh && num(a) !== null) {
      const g = (k) => gp.cell(r, H[k]).value;
      bands.push({ from: num(g('from')), to: num(g('to')), source: str(g('source')), n: num(g('n')), mean: num(g('mean')), sd: num(g('sd')), use: str(g('use')) });
    } else if (r > rh && a && str(b) && !str(gp.cell(r, 3).value) && !LEFT_OUT_GUIDE.includes(a)) guide.push({ label: a, text: str(b) });
  }
}
if (slope === null || start === null) err('Glycation Pathway section 6: the average line (rise per year, start) is not a pair of numbers');
for (let k = 1; k < bands.length; k++) if (bands[k].from !== bands[k - 1].to + 1) err(`Glycation Pathway section 6: age band ${bands[k].from} does not follow ${bands[k - 1].to}`);
const rated = bands.filter((b) => /^Rating possible/.test(b.use ?? ''));
if (!rated.length || rated[0].from !== 18 || rated[rated.length - 1].to !== 70) err('Glycation Pathway section 6: rated bands should run from 18 to 70');
for (const b of rated) if (b.sd === null || b.mean === null) err(`Glycation Pathway section 6: rated band ${b.from}–${b.to} has no mean or spread`);
const GUIDE = ['What it is', 'Smallest real change', 'How often', 'Before a reading', 'When not to use it', 'Limits of the age table', 'Who paid for the research'];
if (JSON.stringify(guide.map((g) => g.label)) !== JSON.stringify(GUIDE)) err(`Glycation Pathway section 6: guide lines ${guide.map((g) => g.label).join(', ')}`);

// ---------- Early Signals ----------
const es = sheet('Early Signals');
const esH = headersAt(es, 4, {
  supplement: 'Supplement', signal: 'Early signal', direction: 'Which way the studies point', total: 'Independent studies, 2020–2026', recent: 'From 2024–2026', older: 'From 2020–2023',
  trials: 'Trials', reviews: 'Reviews', show: 'What the studies show', forms: 'Forms and doses studied', safety: 'Safety flags (Ingredient Master)', studies: 'Studies that count (PubMed ID)'
});
const early = [];
for (let r = 5; r <= es.maxRow; r++) {
  const g = (k) => es.cell(r, esH[k]).value;
  const name = str(g('supplement'));
  const signal = str(g('signal'));
  if (!name || !signal || !idByName.has(name)) continue;
  const id = idByName.get(name);
  const row = { id, signal, direction: str(g('direction')), total: num(g('total')), recent: num(g('recent')), older: num(g('older')), trials: num(g('trials')), reviews: num(g('reviews')), show: str(g('show')), forms: str(g('forms')), safety: str(g('safety')), studies: (str(g('studies')) ?? '').split(/[,;\s]+/).filter((x) => /^\d{6,9}$/.test(x)) };
  if (row.total === null) err(`Early Signals row ${r}: no count for ${name}`);
  if (imEarly.get(id) !== signal) err(`Early Signals row ${r}: ${id} reads "${signal}", Ingredient Master "${imEarly.get(id)}"`);
  if (signal.startsWith('Early signal') && !(row.total >= 3 && row.total <= 5)) err(`Early Signals row ${r}: ${id} is labelled with ${row.total} studies`);
  if (row.total !== null && row.recent !== null && row.older !== null && row.recent + row.older !== row.total) err(`Early Signals row ${r}: ${id} counts ${row.recent} + ${row.older} ≠ ${row.total}`);
  early.push(row);
}

// ---------- Wording ----------
let checked = 0;
for (const t of [...guide.map((g) => g.text), ...bands.map((b) => b.use), ...early.flatMap((e) => [e.show, e.forms, e.safety])]) {
  if (!t) continue;
  checked++;
  for (const h of wordingHits(t)) (h.warn ? warn : err)(`Wording: ${h.what} ("${h.near}")`);
}

const pack = {
  schema: SCHEMA_VERSION,
  pack: packVersion,
  source: { workbook: basename(workbookPath), sha256: workbookSha },
  counts: { bands: bands.length, rated: rated.length, guide: guide.length, early: early.length, labelled: early.filter((e) => e.signal.startsWith('Early signal')).length },
  skin: { slope, start, bands, guide },
  early
};
const schema = JSON.parse(readFileSync(join(ROOT, 'schema/signals.schema.json'), 'utf8'));
const ajv = new Ajv({ allErrors: true, strict: false });
if (!ajv.validate(schema, pack)) for (const e of ajv.errors.slice(0, 20)) err(`Schema: ${e.instancePath} ${e.message}`);

const lines = [`# Signals pack ${packVersion}`, '', `Workbook: \`${basename(workbookPath)}\` (SHA-256 ${workbookSha.slice(0, 16)}…), built by \`tools/build-signals.mjs\`.`, ''];
lines.push('## Counts', '', '| Section | Count |', '|---|---|', ...Object.entries(pack.counts).map(([k, v]) => `| ${k} | ${v} |`), '');
lines.push('## Left out on purpose', '', '- The guide\u2019s \u201cWhat it predicts\u201d (Nova, 25 December).', '- The Early Signal Evidence rows; each signal keeps its PubMed IDs.', '');
lines.push('## Checks', '', '- The age bands follow each other; ratings run from 18 to 70, each with a mean and a spread.', '- Each early signal matches Ingredient Master\u2019s own column; a labelled one has 3 to 5 studies; recent + older = total.', `- ${checked} texts checked against the wording rules.`, '');
lines.push(`## Errors (${errors.length})`, '', ...(errors.length ? errors.map((e) => `- ${e}`) : ['None.']), '', `## Warnings (${warnings.length})`, '', ...(warnings.length ? warnings.map((w) => `- ${w}`) : ['None.']), '');
mkdirSync(join(ROOT, 'reports'), { recursive: true });
writeFileSync(join(ROOT, `reports/signals-${packVersion}.md`), lines.join('\n'));
if (errors.length) {
  for (const e of errors.slice(0, 40)) console.error(e);
  console.error(`\n${errors.length} error(s). Nothing was written except reports/signals-${packVersion}.md.`);
  process.exit(1);
}
const json = JSON.stringify(pack);
const sha = createHash('sha256').update(json).digest('hex');
mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, `signals-${packVersion}.json`), json);
writeFileSync(join(outDir, 'signals.json'), JSON.stringify({ pack: packVersion, file: `signals-${packVersion}.json`, sha256: sha, schema: SCHEMA_VERSION }, null, 2) + '\n');
console.log(`signals-${packVersion}.json: ${(json.length / 1024).toFixed(1)} KB, SHA-256 ${sha.slice(0, 16)}; ${warnings.length} warning(s).`);
