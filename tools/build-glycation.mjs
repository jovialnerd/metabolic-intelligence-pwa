#!/usr/bin/env node
// Glycation converter (1.10.0-alpha.72): MetabolicMarkers_Nutrients_SuperFoods_Supplements_vNN.xlsx (v05 on)
// → staging-data/glycation-vNN.json + staging-data/glycation.json + reports/glycation-vNN.md
//
//   npm run glycation -- --workbook "<path>\MetabolicMarkers_Nutrients_SuperFoods_Supplements_v05.xlsx"
//
// Reads the AGE layer of the workbook, as data for the screens that come next (Nova, 24 December: step 1 is data
// with no screens): Glycation Pathway (the map), AGE Methods, AGE Tests & Context, Food Preparation, Sourcing &
// Contaminants, Organic vs Conventional and Early Signals. It never writes to the workbook and copies no person's
// values (the map's "your numbers" column is the workbook's example profile, so it is left out).
//
// Left out on purpose:
//   - drugs (AGE Methods domain "Drug (background)", and Glycation Pathway section 7): Nova, 24 December, decision 2;
//   - AGE Tests & Context section 6, ideas with no human AGE data: untested, not something to act on;
//   - AGE Evidence and Early Signal Evidence rows: each method and signal keeps its PubMed IDs.
// The texts are kept as the workbook wrote them; the screens take out alcohol (appText) as for every workbook text.
// Checks, any of which stops the build: the sheets and headers are where expected; every food and supplement named
// resolves to an Ingredient Master item; verdicts are in their set; the skin table's numbers are numbers; no drug row
// is carried; no text says a diagnosis to you, promises an outcome or gives a 0–100 score.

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
  console.error('Usage: npm run glycation -- --workbook <path to MetabolicMarkers_Nutrients_SuperFoods_Supplements_vNN.xlsx>');
  process.exit(2);
}
const workbookPath = String(args.workbook);
const vm = /_v(\d+)\.xlsx$/i.exec(basename(workbookPath));
const packVersion = args.pack ? String(args.pack) : vm ? `v${vm[1]}` : null;
if (!packVersion) {
  console.error('Could not tell the version from the file name; pass --pack vNN');
  process.exit(2);
}

const errors = [];
const warnings = [];
const err = (m) => errors.push(m);
const warn = (m) => warnings.push(m);

const wb = readXlsx(workbookPath);
const workbookSha = createHash('sha256').update(readFileSync(workbookPath)).digest('hex');
const str = (v) => {
  if (v === null || v === undefined) return '';
  if (typeof v === 'number') return String(v);
  return String(v).trim();
};
const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : typeof v === 'string' && /^-?\d+(\.\d+)?$/.test(v.trim()) ? Number(v) : null);
const sheet = (name) => {
  const s = wb.sheet(name);
  if (!s) err(`Sheet missing: ${name}`);
  return s;
};
const rowCells = (s, r) => {
  const out = [];
  for (let c = 1; c <= s.maxCol; c++) out.push(str(s.cell(r, c).value));
  while (out.length && out[out.length - 1] === '') out.pop();
  return out;
};
const filled = (cells) => cells.filter((x) => x !== '').length;

/** A sheet's header row as { name → column }, by exact header text; a missing header stops the build. */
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

// ---------- Ingredient Master names → IDs ----------
const im = sheet('Ingredient Master');
const imH = headersAt(im, 4, { id: 'ID', name: 'Ingredient' });
const idByName = new Map();
for (let r = 5; r <= im.maxRow; r++) {
  const id = str(im.cell(r, imH.id).value);
  if (/^I\d+$/.test(id)) idByName.set(str(im.cell(r, imH.name).value), id);
}
const idOf = (name, where) => {
  const id = idByName.get(name);
  if (!id) err(`${where}: "${name}" is not an item of Ingredient Master`);
  return id ?? null;
};

/**
 * A sheet read as sections. A section starts at a row whose first cell reads "N. title". Inside it: notes (one
 * filled cell), pairs (two: label and text) and tables (a row of 3 or more filled cells is a header; the rows under it
 * that keep 2 or more filled cells are its rows).
 */
function sections(s) {
  const out = [];
  let cur = null;
  let table = null;
  for (let r = 1; r <= s.maxRow; r++) {
    const cells = rowCells(s, r);
    const n = filled(cells);
    if (!n) {
      table = null;
      continue;
    }
    const m = /^(\d+)\.\s+(.*)$/.exec(cells[0] ?? '');
    if (m && n === 1) {
      cur = { no: Number(m[1]), title: m[2], notes: [], pairs: [], tables: [] };
      out.push(cur);
      table = null;
      continue;
    }
    if (!cur) continue;
    if (table && n >= 2) {
      table.rows.push(table.header.map((_, i) => cells[i] ?? ''));
      continue;
    }
    if (n >= 3) {
      table = { header: cells, rows: [] };
      cur.tables.push(table);
    } else if (n === 2 && cells[0] && cells[1]) cur.pairs.push([cells[0], cells[1]]);
    else cur.notes.push(cells.filter(Boolean).join(' '));
  }
  return out;
}

// ---------- Glycation Pathway ----------
const GP = 'Glycation Pathway';
const gp = sheet(GP);
const gpSec = sections(gp);
const title = str(gp.cell(1, 1).value);
const intro = str(gp.cell(2, 1).value);
const secNo = (no) => gpSec.find((x) => x.no === no) ?? (err(`${GP}: section ${no} not found`), { notes: [], pairs: [], tables: [] });
const s1 = secNo(1);
const s2 = secNo(2);
const s3 = secNo(3);
const s4 = secNo(4);
const s5 = secNo(5);
const s6 = secNo(6);
// Stages: the workbook's "Your numbers now (profile shown)" column holds the example person's values; it is left out,
// and the screen fills it from your own data.
const stT = s2.tables[0];
const stagesOut = [];
if (!stT || stT.header[0] !== 'Stage') err(`${GP} section 2: no stage table`);
else {
  const col = (h) => stT.header.indexOf(h);
  const want = ['What happens here', 'For you', 'Lifestyle actions that act here', 'Food choice and preparation', 'Foods, superfoods and supplements', 'How fast it can change', 'What studies in people show', 'What is not shown'];
  for (const h of want) if (col(h) < 0) err(`${GP} section 2: column not found: ${h}`);
  for (const row of stT.rows) {
    if (!row[0] || row[0] === 'Look here first') continue;
    stagesOut.push({
      stage: row[0], what: row[col('What happens here')] ?? '', lifestyle: row[col('Lifestyle actions that act here')] ?? '',
      food: row[col('Food choice and preparation')] ?? '', items: row[col('Foods, superfoods and supplements')] ?? '',
      howFast: row[col('How fast it can change')] ?? '', shown: row[col('What studies in people show')] ?? '', notShown: row[col('What is not shown')] ?? ''
    });
  }
  if (stagesOut.length !== 6) err(`${GP} section 2: ${stagesOut.length} stages, expected drivers and five stages`);
}
const stepTable = (sec, where) => {
  const t = sec.tables[0];
  if (!t || t.header[0] !== 'Step') {
    err(`${GP} ${where}: no step table`);
    return [];
  }
  const col = (h) => t.header.indexOf(h);
  return t.rows.filter((r) => r[0]).map((r) => {
    const am = /\[(AM\d+)\]/.exec(r[0])?.[1] ?? null;
    if (!am) err(`${GP} ${where}: step without an AGE Methods code: ${r[0]}`);
    return {
      step: r[0].replace(/\s*\[AM\d+\]\s*$/, ''), method: am, found: r[col('What the studies found on AGEs')] ?? '', how: r[col('How to do it')] ?? '',
      verdict: r[col('Verdict and grade for AGEs')] ?? '', outcomes: r[col('Blood sugar and health outcomes')] ?? '', under18: r[col('Under 18')] ?? '',
      over65: r[col('65 and over')] ?? '', safety: r[col('Safety')] ?? '', limits: r[col('Main limits')] ?? ''
    };
  });
};
// Skin autofluorescence (section 6), read by its own labels: the age line, the table by age (its header row starts
// "From age") and the reading guide (label and text) after it, up to section 7.
let slope = null;
let start = null;
const bands = [];
const skinGuide = [];
{
  const rowOf = (re) => [...Array(gp.maxRow).keys()].map((i) => i + 1).find((r) => re.test(str(gp.cell(r, 1).value)));
  const r6 = rowOf(/^6\.\s/);
  const r7 = rowOf(/^7\.\s/) ?? gp.maxRow + 1;
  const rh = r6 ? [...Array(r7 - r6).keys()].map((i) => r6 + i).find((r) => str(gp.cell(r, 1).value) === 'From age') : undefined;
  if (!r6 || !rh) err(`${GP} section 6: no table by age (a header row starting "From age")`);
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
      } else if (r > rh && a && str(b) && !str(gp.cell(r, 3).value)) skinGuide.push({ label: a, text: str(b) });
    }
  }
  if (slope === null || start === null) err(`${GP} section 6: the average line (rise per year, start) is not a pair of numbers`);
  if (bands.length < 8) err(`${GP} section 6: ${bands.length} age rows`);
  if (skinGuide.length < 5) err(`${GP} section 6: ${skinGuide.length} lines of the reading guide`);
}

const pathway = {
  title,
  intro,
  short: s1.pairs.map(([label, text]) => ({ label, text })),
  stagesNote: s2.notes.join(' '),
  stages: stagesOut,
  coverage: s3.tables[0] ? { header: s3.tables[0].header, rows: s3.tables[0].rows } : null,
  coverageNotes: s3.notes,
  proved: stepTable(s4, 'section 4'),
  mixed: stepTable(s5, 'section 5'),
  skin: { slope, start, bands, guide: skinGuide }
};
if (gpSec.some((x) => x.no === 7 && !/drug/i.test(x.title))) warn(`${GP}: section 7 is no longer the drugs; check what it holds`);

// ---------- AGE Methods (no drugs) ----------
const AM = 'AGE Methods';
const am = sheet(AM);
const amH = headersAt(am, 4, {
  id: 'ID', stage: 'Stage', step: 'Step', domain: 'Domain', method: 'Method', verdict: 'Verdict for AGEs', grade: 'Grade for AGEs', direction: 'Direction',
  sources: 'Independent sources', where: 'Where it was shown', effect: 'Effect on AGEs', outcomes: 'Blood sugar and health outcomes',
  context: /^Before 2024, or paid by sellers/, how: 'How it was done', under18: 'Under 18', over65: '65 and over', safety: 'Safety', limits: 'Main limits',
  inWorkbook: 'In this workbook as', studies: /^Studies \(PubMed ID/, early2020: 'Independent sources, 2020–2026', earlySignal: /^Early signal/
});
const VERDICTS = ['Supported', 'Promising', 'Mixed', 'No clear effect', 'Too few sources', 'No independent study', 'Background only'];
const methods = [];
let drugsLeft = 0;
for (let r = 5; r <= am.maxRow; r++) {
  const id = str(am.cell(r, amH.id).value);
  if (!/^AM\d+$/.test(id)) continue;
  const g = (k) => am.cell(r, amH[k]).value;
  const domain = str(g('domain'));
  if (domain === 'Drug (background)') {
    drugsLeft++;
    continue;
  }
  const verdict = str(g('verdict'));
  if (!VERDICTS.includes(verdict)) err(`${AM}!${id}: verdict "${verdict}" is not one of ${VERDICTS.join(', ')}`);
  if (verdict === 'Background only') err(`${AM}!${id}: "Background only" outside the drugs`);
  methods.push({
    id, stage: str(g('stage')), step: str(g('step')), domain, method: str(g('method')), verdict, grade: str(g('grade')) || null, direction: str(g('direction')),
    sources: num(g('sources')), where: str(g('where')), effect: str(g('effect')), outcomes: str(g('outcomes')), context: str(g('context')), how: str(g('how')),
    under18: str(g('under18')), over65: str(g('over65')), safety: str(g('safety')), limits: str(g('limits')), inWorkbook: str(g('inWorkbook')),
    studies: str(g('studies')), early2020: num(g('early2020')), earlySignal: str(g('earlySignal'))
  });
}
const methodIds = new Set(methods.map((m) => m.id));
for (const s of [...pathway.proved, ...pathway.mixed]) if (s.method && !methodIds.has(s.method)) err(`${GP}: step ${s.step} points at ${s.method}, which is not carried`);

// ---------- AGE Tests & Context (sections 1 to 5) ----------
const AT = 'AGE Tests & Context';
const atSec = sections(sheet(AT));
const testsOut = atSec.filter((x) => x.no >= 1 && x.no <= 5).map((x) => ({ no: x.no, title: x.title, notes: x.notes, pairs: x.pairs.map(([label, text]) => ({ label, text })), tables: x.tables }));
if (testsOut.length !== 5) err(`${AT}: ${testsOut.length} of sections 1–5 found`);
const ageTests = testsOut.find((x) => x.no === 1)?.tables[0];
if (!ageTests || ageTests.header[0] !== 'Test') err(`${AT} section 1: no table of tests`);

// ---------- Food Preparation ----------
const FP = 'Food Preparation';
const fp = sheet(FP);
const fpH = headersAt(fp, 4, {
  ingredient: 'Ingredient', preparation: 'Preparation', choosable: 'Can be chosen in Ingredient Master (Y/N)', cml: 'CML (mg/100 g)', cel: 'CEL (mg/100 g)',
  mgh1: 'MG-H1 (mg/100 g)', sum: 'AGEs, sum of three (mg/100 g)', measured: 'What was measured', cml2010: /^2010 antibody test, CML/, times: 'Times the lowest method for this food',
  acrylamide: 'Acrylamide (µg/kg)', acrylTested: 'Acrylamide: what was tested', grill: /^Grill and smoke by-products/, heat: /^Heat by-products vs other ways/,
  nutrients: /^Nutrients vs raw/, how: 'How to do it well'
});
const foodPrep = [];
for (let r = 5; r <= fp.maxRow; r++) {
  const g = (k) => fp.cell(r, fpH[k]).value;
  const name = str(g('ingredient'));
  const prep = str(g('preparation'));
  if (!name || !prep) continue;
  foodPrep.push({
    id: idOf(name, `${FP}!row ${r}`), ingredient: name, preparation: prep, choosable: str(g('choosable')) === 'Y',
    cml: num(g('cml')), cel: num(g('cel')), mgh1: num(g('mgh1')), sum: num(g('sum')), measured: str(g('measured')), cml2010: num(g('cml2010')),
    times: num(g('times')), acrylamide: num(g('acrylamide')), acrylTested: str(g('acrylTested')), grill: str(g('grill')), heat: str(g('heat')),
    nutrients: str(g('nutrients')), how: str(g('how'))
  });
}

// ---------- Sourcing & Contaminants ----------
const SC = 'Sourcing & Contaminants';
const sc = sheet(SC);
const scH = headersAt(sc, 4, {
  ingredient: 'Ingredient', type: 'Item type', risk: 'Main risk', found: 'What tests found', limit: 'Official limit or reference value', buy: 'What to buy',
  cut: 'How to cut exposure', test: 'Body test that shows exposure', priority: 'Priority', organic: 'Organic priority', why: 'Why organic does or does not matter here', sources: 'Sources'
});
const PRIORITY = ['High', 'Medium', 'Low', '—', ''];
const sourcing = [];
for (let r = 5; r <= sc.maxRow; r++) {
  const g = (k) => sc.cell(r, scH[k]).value;
  const name = str(g('ingredient'));
  if (!name || !str(g('risk'))) continue;
  const priority = str(g('priority'));
  const organic = str(g('organic'));
  if (!PRIORITY.includes(priority)) err(`${SC}!row ${r}: priority "${priority}"`);
  if (![...PRIORITY, 'Not relevant'].includes(organic)) err(`${SC}!row ${r}: organic priority "${organic}"`);
  sourcing.push({
    id: idOf(name, `${SC}!row ${r}`), ingredient: name, type: str(g('type')), risk: str(g('risk')), found: str(g('found')), limit: str(g('limit')),
    buy: str(g('buy')), cut: str(g('cut')), test: str(g('test')), priority, organic, why: str(g('why')), sources: str(g('sources'))
  });
}

// ---------- Organic vs Conventional ----------
const OC = 'Organic vs Conventional';
const oc = sheet(OC);
const ocSummary = [];
const ocRows = [];
let ocHead = 0;
for (let r = 1; r <= oc.maxRow; r++) if (str(oc.cell(r, 1).value) === 'Area' && str(oc.cell(r, 2).value) === 'Outcome') ocHead = r;
if (!ocHead) err(`${OC}: no "Area | Outcome" table`);
for (let r = 4; r < ocHead; r++) {
  const a = str(oc.cell(r, 1).value);
  const b = str(oc.cell(r, 2).value);
  if (a && b) ocSummary.push({ label: a, text: b });
}
if (ocHead) {
  const H = headersAt(oc, ocHead, { area: 'Area', outcome: 'Outcome', comparison: 'Comparison', difference: 'Difference', ci: '95% CI or range', basis: 'Basis', year: 'Year', status: 'Status under the evidence rules', funding: 'Funding and bias', means: 'What it means', source: 'Source' });
  for (let r = ocHead + 1; r <= oc.maxRow; r++) {
    const g = (k) => oc.cell(r, H[k]).value;
    if (!str(g('outcome'))) continue;
    ocRows.push({ area: str(g('area')), outcome: str(g('outcome')), comparison: str(g('comparison')), difference: str(g('difference')), ci: str(g('ci')), basis: str(g('basis')), year: num(g('year')), status: str(g('status')), funding: str(g('funding')), means: str(g('means')), source: str(g('source')) });
  }
}

// ---------- Early Signals ----------
const ES = 'Early Signals';
const es = sheet(ES);
const esH = headersAt(es, 4, {
  supplement: 'Supplement', signal: 'Early signal', direction: 'Which way the studies point', total: 'Independent studies, 2020–2026', recent: 'From 2024–2026', older: 'From 2020–2023',
  trials: 'Trials', reviews: 'Reviews', show: 'What the studies show', forms: 'Forms and doses studied', notCounted: 'Studies read that do not count', verdict: 'Verdict (Ingredient Master)',
  safety: 'Safety flags (Ingredient Master)', studies: 'Studies that count (PubMed ID)', main: /^Main count, 2024–2026/
});
const early = [];
for (let r = 5; r <= es.maxRow; r++) {
  const g = (k) => es.cell(r, esH[k]).value;
  const name = str(g('supplement'));
  const signal = str(g('signal'));
  if (!name || !signal) continue;
  // the sheet's second section repeats the label for the AGE methods; only Ingredient Master items are carried here
  if (!idByName.has(name)) continue;
  early.push({ id: idByName.get(name), supplement: name, signal, direction: str(g('direction')), total: num(g('total')), recent: num(g('recent')), older: num(g('older')), trials: num(g('trials')), reviews: num(g('reviews')), show: str(g('show')), forms: str(g('forms')), verdict: str(g('verdict')), safety: str(g('safety')), studies: str(g('studies')), main: num(g('main')) });
}
if (early.length !== 18) warn(`${ES}: ${early.length} supplements, the workbook's change log says 18`);

// ---------- The pack ----------
const built = new Date().toISOString().slice(0, 10);
const pack = {
  schema: SCHEMA_VERSION,
  pack: packVersion,
  source: { workbook: basename(workbookPath), sha256: workbookSha },
  built,
  counts: { stages: pathway.stages.length, proved: pathway.proved.length, mixed: pathway.mixed.length, methods: methods.length, drugsLeftOut: drugsLeft, tests: ageTests?.rows.length ?? 0, foodPrep: foodPrep.length, sourcing: sourcing.length, organic: ocRows.length, early: early.length, skinBands: bands.length },
  pathway,
  methods,
  tests: testsOut,
  foodPrep,
  sourcing,
  organic: { summary: ocSummary, rows: ocRows },
  early
};

// ---------- Wording: no diagnosis said to you, no promised outcome, no 0–100 score ----------
let checked = 0;
let alcohol = 0;
const LABEL_CLAIMS = [/count guaranteed to the expiry date/i];
const walk = (v, where) => {
  if (typeof v === 'string') {
    if (!v) return;
    checked++;
    if (/\balcohol\w*|\bwine\b|\bbeers?\b|\bspirits\b/i.test(v)) alcohol++;
    for (const h of wordingHits(v)) {
      // A product label's own claim, read as buying advice, is not an outcome promised to you.
      const label = h.rule === 'promise' && LABEL_CLAIMS.some((re) => re.test(v));
      (h.warn || label ? warn : err)(`Wording, ${where}: ${h.what}${label ? ' (a product label claim, not an outcome)' : ''} ("${h.near}")`);
    }
  } else if (Array.isArray(v)) v.forEach((x, i) => walk(x, `${where}[${i}]`));
  else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) if (!['source', 'studies', 'sources'].includes(k)) walk(x, `${where}.${k}`);
};
walk({ pathway, methods, tests: testsOut, foodPrep, sourcing, organic: pack.organic, early }, 'pack');
if (alcohol) warn(`${alcohol} texts mention alcohol; the screens take those parts out (appText), as for every workbook text`);

// ---------- Schema, write, report ----------
const schema = JSON.parse(readFileSync(join(ROOT, 'schema/glycation.schema.json'), 'utf8'));
const ajv = new Ajv({ allErrors: true, strict: false });
const validate = ajv.compile(schema);
if (!validate(pack)) for (const e of validate.errors.slice(0, 20)) err(`Schema: ${e.instancePath} ${e.message}`);

const lines = [`# Glycation pack ${packVersion}`, '', `Workbook: \`${basename(workbookPath)}\` (SHA-256 ${workbookSha.slice(0, 16)}…), built by \`tools/build-glycation.mjs\`.`, ''];
lines.push('## Counts', '', '| Section | Count |', '|---|---|', ...Object.entries(pack.counts).map(([k, v]) => `| ${k} | ${v} |`), '');
lines.push('## Left out on purpose', '', `- ${drugsLeft} drug rows of AGE Methods and Glycation Pathway section 7 (Nova, 24 December, decision 2).`, '- AGE Tests & Context section 6, ideas with no human AGE data.', "- AGE Evidence and Early Signal Evidence rows; each method and signal keeps its PubMed IDs.", "- The map's \"your numbers\" column, which holds the workbook's example person.", '');
lines.push(`## Checks`, '', `- ${checked} texts checked against the wording rules.`, '');
lines.push(`## Errors (${errors.length})`, '', ...(errors.length ? errors.map((e) => `- ${e}`) : ['None.']), '', `## Warnings (${warnings.length})`, '', ...(warnings.length ? warnings.map((w) => `- ${w}`) : ['None.']), '');
mkdirSync(join(ROOT, 'reports'), { recursive: true });
writeFileSync(join(ROOT, `reports/glycation-${packVersion}.md`), lines.join('\n'));
if (errors.length) {
  for (const e of errors.slice(0, 40)) console.error(e);
  console.error(`\n${errors.length} error(s). Nothing was written except reports/glycation-${packVersion}.md.`);
  process.exit(1);
}
const json = JSON.stringify(pack);
const sha = createHash('sha256').update(json).digest('hex');
mkdirSync(join(ROOT, 'staging-data'), { recursive: true });
writeFileSync(join(ROOT, `staging-data/glycation-${packVersion}.json`), json);
writeFileSync(join(ROOT, 'staging-data/glycation.json'), JSON.stringify({ pack: packVersion, file: `glycation-${packVersion}.json`, sha256: sha, schema: SCHEMA_VERSION }, null, 2) + '\n');
console.log(`glycation-${packVersion}.json: ${(json.length / 1024).toFixed(1)} KB, SHA-256 ${sha.slice(0, 16)}; ${warnings.length} warning(s).`);
