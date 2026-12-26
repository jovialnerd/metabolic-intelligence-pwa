#!/usr/bin/env node
// Kitchen converter (1.10.0-alpha.74, Phase 15, boards 175–176):
//   MetabolicMarkers_Nutrients_SuperFoods_Supplements_vNN.xlsx (v05 on)
//   → public/data/kitchen-vNN.json + public/data/kitchen.json + reports/kitchen-vNN.md
//
//   npm run kitchen -- --workbook "<path>\MetabolicMarkers_Nutrients_SuperFoods_Supplements_v05.xlsx"
//
// Cooking and buying, for every build (production too): Food Preparation (each food's methods, AGEs as times the
// lowest for that food, heat and grill by-products, nutrients against raw, how to do it well), Sourcing &
// Contaminants, Organic vs Conventional (its summary, and the organic priority of each item comes with sourcing), and
// Composition per g's own row for each method of the foods that have more than one. It is a file apart from the data
// pack, which has no room left within its budget, and it changes no verdict, grade, dose or stack total: foods never
// enter a stack (the workbook's README), so a food's cooking method changes only that food's own day amounts.
// It never writes to the workbook. Any of these stops the build: a sheet or header missing; a name that is not an
// Ingredient Master item; a method that can be chosen with no composition row; a priority outside its set; a source
// code that is not in Sources; the workbook's chosen method of a food not among its composition rows.

import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import Ajv from 'ajv/dist/2020.js';
import { readXlsx } from './lib/xlsx-read.mjs';
import { wordingHits } from '../src/content/wording.ts';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SCHEMA_VERSION = 1;

const args = {};
const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i++) {
  if (!argv[i].startsWith('--')) continue;
  const next = argv[i + 1];
  args[argv[i].slice(2)] = next && !next.startsWith('--') ? next : true;
}
if (!args.workbook || args.workbook === true) {
  console.error('Usage: npm run kitchen -- --workbook <path to MetabolicMarkers_Nutrients_SuperFoods_Supplements_vNN.xlsx>');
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
const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : typeof v === 'string' && v.trim() !== '' && !Number.isNaN(Number(v)) ? Number(v) : null);
// the data pack's nutrient ids (tools/build-datapack-v2.mjs)
const slug = (t) => t.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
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

// ---------- Ingredient Master: names, and each item's chosen method ----------
const im = sheet('Ingredient Master');
const imH = headersAt(im, 4, { id: 'ID', name: 'Ingredient', prep: 'Preparation (choose)', type: 'Item type' });
const idByName = new Map();
const chosen = new Map();
for (let r = 5; r <= im.maxRow; r++) {
  const id = str(im.cell(r, imH.id).value);
  if (!id || !/^I\d+$/.test(id)) continue;
  idByName.set(str(im.cell(r, imH.name).value), id);
  chosen.set(id, str(im.cell(r, imH.prep).value));
}
const idOf = (name, where) => {
  const id = idByName.get(name);
  if (!id) err(`${where}: "${name}" is not an item of Ingredient Master`);
  return id ?? null;
};

// ---------- Composition per g: each method's own row, for foods with more than one ----------
const cp = sheet('Composition per g');
const cpH = headersAt(cp, 4, { id: 'ID', prep: 'Preparation', source: 'Data source', key: 'Lookup key' });
const nutrientCols = [];
for (let c = cpH.source + 1; c < cpH.key; c++) {
  const h = str(cp.cell(4, c).value);
  if (!h) continue;
  const m = /^(.*)\s\(([^()]+)\/g\)$/.exec(h);
  if (!m) err(`Composition per g column ${c}: cannot read the unit in "${h}"`);
  else nutrientCols.push({ id: slug(m[1]), col: c });
}
const rowsById = new Map();
for (let r = 5; r <= cp.maxRow; r++) {
  const id = str(cp.cell(r, cpH.id).value);
  if (!id || !/^I\d+$/.test(id)) continue;
  const values = {};
  for (const n of nutrientCols) {
    const v = num(cp.cell(r, n.col).value);
    if (v === null) continue;
    if (v < 0) err(`Composition per g row ${r}: negative value for ${n.id}`);
    else if (v !== 0) values[n.id] = v;
  }
  rowsById.set(id, [...(rowsById.get(id) ?? []), { preparation: str(cp.cell(r, cpH.prep).value) ?? '', values }]);
}
const preparations = {};
for (const [id, rows] of rowsById) {
  if (rows.length < 2) continue;
  const names = rows.map((x) => x.preparation);
  if (new Set(names).size !== names.length) err(`Composition per g: ${id} lists a method twice`);
  if (!names.includes(chosen.get(id))) err(`Ingredient Master: ${id}'s chosen method "${chosen.get(id)}" has no Composition per g row`);
  preparations[id] = rows;
}

// ---------- Food Preparation ----------
const fp = sheet('Food Preparation');
const fpH = headersAt(fp, 4, {
  ingredient: 'Ingredient', preparation: 'Preparation', choosable: 'Can be chosen in Ingredient Master (Y/N)', times: 'Times the lowest method for this food',
  acrylamide: 'Acrylamide (µg/kg)', acrylTested: 'Acrylamide: what was tested', grill: /^Grill and smoke by-products/, heat: /^Heat by-products vs other ways/,
  nutrients: /^Nutrients vs raw/, how: 'How to do it well'
});
const cooking = [];
for (let r = 5; r <= fp.maxRow; r++) {
  const g = (k) => fp.cell(r, fpH[k]).value;
  const name = str(g('ingredient'));
  const prep = str(g('preparation'));
  if (!name || !prep) continue;
  const id = idOf(name, `Food Preparation row ${r}`);
  const times = num(g('times'));
  if (times !== null && times < 1) err(`Food Preparation row ${r}: times the lowest ${times} is below 1`);
  const choosable = str(g('choosable')) === 'Y';
  const has = (rowsById.get(id) ?? []).some((x) => x.preparation === prep);
  if (choosable && !has) err(`Food Preparation row ${r}: ${id} "${prep}" can be chosen but has no Composition per g row`);
  cooking.push({ id, preparation: prep, choosable, times, acrylamide: num(g('acrylamide')), acrylTested: str(g('acrylTested')), grill: str(g('grill')), heat: str(g('heat')), nutrients: str(g('nutrients')), how: str(g('how')) });
}
for (const id of new Set(cooking.map((c) => c.id))) {
  const ch = chosen.get(id);
  if (ch && !cooking.some((c) => c.id === id && c.preparation === ch)) warn(`Food Preparation: ${id}'s chosen method "${ch}" has no row of its own`);
}
for (const id of Object.keys(preparations)) {
  for (const p of preparations[id]) if (!cooking.some((c) => c.id === id && c.preparation === p.preparation)) warn(`Composition per g: ${id} "${p.preparation}" has no Food Preparation row`);
}

// ---------- Sourcing & Contaminants ----------
const sc = sheet('Sourcing & Contaminants');
const scH = headersAt(sc, 4, {
  ingredient: 'Ingredient', type: 'Item type', risk: 'Main risk', found: 'What tests found', limit: 'Official limit or reference value', buy: 'What to buy',
  cut: 'How to cut exposure', test: 'Body test that shows exposure', priority: 'Priority', organic: 'Organic priority', why: 'Why organic does or does not matter here', sources: 'Sources'
});
const PRIORITY = ['High', 'Medium', 'Low', '—'];
const sourcing = [];
for (let r = 5; r <= sc.maxRow; r++) {
  const g = (k) => sc.cell(r, scH[k]).value;
  const name = str(g('ingredient'));
  if (!name || !str(g('risk'))) continue;
  const priority = str(g('priority')) ?? '—';
  const organic = str(g('organic')) ?? '—';
  if (!PRIORITY.includes(priority)) err(`${sc.name} row ${r}: priority "${priority}"`);
  if (![...PRIORITY, 'Not relevant'].includes(organic)) err(`${sc.name} row ${r}: organic priority "${organic}"`);
  sourcing.push({ id: idOf(name, `${sc.name} row ${r}`), risk: str(g('risk')), found: str(g('found')), limit: str(g('limit')), buy: str(g('buy')), cut: str(g('cut')), test: str(g('test')), priority, organic, why: str(g('why')), sources: str(g('sources')) });
}
const seen = new Set();
for (const x of sourcing) {
  if (seen.has(x.id)) err(`${sc.name}: ${x.id} has two rows`);
  seen.add(x.id);
}
const so = sheet('Sources');
const srcIds = new Set();
for (let r = 5; r <= so.maxRow; r++) {
  const id = str(so.cell(r, 1).value);
  if (id) srcIds.add(id);
}
const codes = (t) => (t ?? '').match(/\bP\d+\b/g) ?? [];
for (const x of sourcing) for (const c of codes(x.sources)) if (!srcIds.has(c)) err(`${sc.name}: ${x.id} cites ${c}, which is not in Sources`);
for (const x of cooking) for (const c of codes(x.grill)) if (!srcIds.has(c)) err(`Food Preparation: ${x.id} cites ${c}, which is not in Sources`);

// ---------- Organic vs Conventional: the summary ----------
const oc = sheet('Organic vs Conventional');
const organic = [];
for (let r = 4; r <= oc.maxRow; r++) {
  const a = str(oc.cell(r, 1).value);
  const b = str(oc.cell(r, 2).value);
  if (a === 'Area' && b === 'Outcome') break;
  if (a && b) organic.push({ label: a, text: b });
}
if (organic.length !== 6) err(`${oc.name}: ${organic.length} summary lines, expected 6`);

// ---------- Wording ----------
let checked = 0;
const LABEL_CLAIMS = [/count guaranteed to the expiry date/i];
for (const t of [...cooking.flatMap((c) => [c.grill, c.heat, c.nutrients, c.how]), ...sourcing.flatMap((s) => [s.risk, s.found, s.buy, s.cut, s.test, s.why]), ...organic.map((o) => o.text)]) {
  if (!t) continue;
  checked++;
  for (const h of wordingHits(t)) {
    // A product label's own claim, read as buying advice, is not an outcome promised to you (as in build-glycation.mjs).
    const label = h.rule === 'promise' && LABEL_CLAIMS.some((re) => re.test(t));
    (h.warn || label ? warn : err)(`Wording: ${h.what}${label ? ' (a product label claim, not an outcome)' : ''} ("${h.near}")`);
  }
}

const pack = {
  schema: SCHEMA_VERSION,
  pack: packVersion,
  source: { workbook: basename(workbookPath), sha256: workbookSha },
  counts: { cooking: cooking.length, cookingFoods: new Set(cooking.map((c) => c.id)).size, choosableFoods: Object.keys(preparations).length, preparations: Object.values(preparations).reduce((n, x) => n + x.length, 0), sourcing: sourcing.length, organic: organic.length },
  chosen: Object.fromEntries(Object.keys(preparations).map((id) => [id, chosen.get(id)])),
  cooking,
  preparations,
  sourcing,
  organic
};
const schema = JSON.parse(readFileSync(join(ROOT, 'schema/kitchen.schema.json'), 'utf8'));
const ajv = new Ajv({ allErrors: true, strict: false });
if (!ajv.validate(schema, pack)) for (const e of ajv.errors.slice(0, 20)) err(`Schema: ${e.instancePath} ${e.message}`);

const lines = [`# Kitchen pack ${packVersion}`, '', `Workbook: \`${basename(workbookPath)}\` (SHA-256 ${workbookSha.slice(0, 16)}…), built by \`tools/build-kitchen.mjs\`.`, ''];
lines.push('## Counts', '', '| Section | Count |', '|---|---|', ...Object.entries(pack.counts).map(([k, v]) => `| ${k} | ${v} |`), '');
lines.push('## Checks', '', `- Every food, method and item resolves to Ingredient Master; every method that can be chosen has its own Composition per g row; each food's chosen method is among its rows.`, `- ${checked} texts checked against the wording rules.`, '- Changes no verdict, grade, dose or stack total: foods never enter a stack.', '');
lines.push(`## Errors (${errors.length})`, '', ...(errors.length ? errors.map((e) => `- ${e}`) : ['None.']), '', `## Warnings (${warnings.length})`, '', ...(warnings.length ? warnings.map((w) => `- ${w}`) : ['None.']), '');
mkdirSync(join(ROOT, 'reports'), { recursive: true });
writeFileSync(join(ROOT, `reports/kitchen-${packVersion}.md`), lines.join('\n'));
if (errors.length) {
  for (const e of errors.slice(0, 40)) console.error(e);
  console.error(`\n${errors.length} error(s). Nothing was written except reports/kitchen-${packVersion}.md.`);
  process.exit(1);
}
const json = JSON.stringify(pack);
const sha = createHash('sha256').update(json).digest('hex');
mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, `kitchen-${packVersion}.json`), json);
writeFileSync(join(outDir, 'kitchen.json'), JSON.stringify({ pack: packVersion, file: `kitchen-${packVersion}.json`, sha256: sha, schema: SCHEMA_VERSION }, null, 2) + '\n');
console.log(`kitchen-${packVersion}.json: ${(json.length / 1024).toFixed(1)} KB, SHA-256 ${sha.slice(0, 16)}; ${warnings.length} warning(s).`);
