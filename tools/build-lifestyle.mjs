#!/usr/bin/env node
// Lifestyle converter: MetabolicMarkers_Nutrients_SuperFoods_Supplements_vNN.xlsx
// → staging-data/lifestyle-vNN.json + staging-data/lifestyle.json + reports/lifestyle-vNN.md
//
//   npm run lifestyle -- --workbook "C:\path\to\MetabolicMarkers_Nutrients_SuperFoods_Supplements_v03.xlsx"
//
// Reads the lifestyle layer of the workbook (Profile Input, Profile Cut-offs, Scoring Rules, Lifestyle Actions,
// Lifestyle x Categories, Age & Safety Gates, Lifestyle Engine, Lifestyle Priorities, Lifestyle Domains).
// It never writes to the workbook and never copies a person's values into the pack.
//
// Checks, any of which stops the build:
//   - every formula in these sheets has a saved value and no error;
//   - every table the engine needs is where its header says, with the expected labels;
//   - the points the pack carries equal the workbook's own points cell by cell;
//   - the formula fingerprint equals the one src/lifestyle/engine.ts was ported from (a changed formula
//     means the port must be checked again: scripts/lifestyle-golden.py and the parity tests);
//   - the engine, run on the profile the workbook was saved with, gives Excel's numbers;
//   - the workbook's own texts follow the app's wording rules (src/content/wording.ts): no diagnosis said to you, no
//     promised outcome, no 0–100 score, no advice set by sex (targets). A causal word is a warning (1.10.0-alpha.63).
// The pack goes to staging-data/: only staging builds ship it (LIFESTYLE_ON).

import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import Ajv from 'ajv/dist/2020.js';
import { readXlsx, colToNum, numToCol } from './lib/xlsx-read.mjs';
import { readFormulas, toR1C1 } from './lib/xlsx-formulas.mjs';
import { runEngine, DERIVED, FLAG, PORTED_FINGERPRINT } from '../src/lifestyle/engine.ts';
import { targetText, wordingHits } from '../src/content/wording.ts';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SCHEMA_VERSION = 1;

// ---------- arguments ----------
const args = {};
const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i++) {
  if (!argv[i].startsWith('--')) continue;
  const next = argv[i + 1];
  args[argv[i].slice(2)] = next && !next.startsWith('--') ? next : true;
}
if (!args.workbook || args.workbook === true) {
  console.error('Usage: npm run lifestyle -- --workbook <path to MetabolicMarkers_Nutrients_SuperFoods_Supplements_vNN.xlsx> [--pack vNN] [--built YYYY-MM-DD]');
  process.exit(2);
}
const workbookPath = String(args.workbook);
const packVersion = String(args.pack ?? /_(v\d+)\.xlsx$/i.exec(workbookPath)?.[1] ?? '').toLowerCase();
if (!/^v\d+$/.test(packVersion)) {
  console.error('Could not tell the pack version from the file name; pass --pack vNN.');
  process.exit(2);
}
const built = String(args.built ?? new Date().toISOString().slice(0, 10));

const errors = [];
const warnings = [];
const err = (m) => errors.push(m);
const warn = (m) => warnings.push(m);

const wb = readXlsx(workbookPath);
const workbookSha = createHash('sha256').update(readFileSync(workbookPath)).digest('hex');
const SHEETS = ['README', 'Profile Input', 'Profile Cut-offs', 'Scoring Rules', 'Lifestyle Actions', 'Lifestyle x Categories', 'Age & Safety Gates', 'Lifestyle Engine', 'Lifestyle Priorities', 'Lifestyle Domains', 'Example Profiles'];
for (const s of SHEETS) if (!wb.sheetNames.includes(s)) err(`Sheet missing or renamed: "${s}"`);
if (errors.length) finish(null);

for (const name of SHEETS) {
  for (const c of wb.sheet(name).cells()) {
    if (c.isFormula && !c.hasCached) err(`${name}!${c.ref}: formula has no calculated value. Open the workbook in Excel, save it, and run again.`);
    if (c.error) err(`${name}!${c.ref}: cell shows ${c.error}`);
  }
}
if (errors.length) finish(null);

const str = (v) => {
  const s = typeof v === 'string' ? v.trim() : v;
  return s === null || s === undefined || s === '' || s === '—' ? null : String(s);
};
const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const sheet = (n) => wb.sheet(n);
const val = (n, r, c) => sheet(n).cell(r, c).value;

function headerCols(name, row) {
  const s = sheet(name);
  const m = new Map();
  for (let c = 1; c <= s.maxCol; c++) {
    const h = str(s.cell(row, c).value);
    if (h && !m.has(h)) m.set(h, c);
  }
  return m;
}
function col(map, label, where) {
  const c = map.get(label);
  if (!c) err(`${where}: header not found: "${label}"`);
  return c;
}

// ---------- Scoring Rules: the weights ----------
const SR = 'Scoring Rules';
function table(labelCol, label, fromRow = 4, toRow = 20) {
  for (let r = fromRow; r <= toRow; r++) {
    if (str(val(SR, r, labelCol)) === label) {
      const w = num(val(SR, r, labelCol + 1));
      if (w === null) err(`${SR}: "${label}" has no number`);
      return w ?? 0;
    }
  }
  err(`${SR}: row "${label}" not found in column ${numToCol(labelCol)}`);
  return 0;
}
const weights = {
  grade: { A: table(1, 'A'), B: table(1, 'B'), C: table(1, 'C'), D: table(1, 'D') },
  direction: { '+': table(1, '+'), '±': table(1, '±') },
  size: { L: table(1, 'L'), M: table(1, 'M'), S: table(1, 'S') },
  downside: table(1, '−'),
  need: [table(4, 'Good'), table(4, 'Watch'), table(4, 'Act'), table(4, 'Clinician first')],
  needNoData: table(4, 'No data'),
  needMainGoal: table(4, 'Added for main goal'),
  needSecondGoal: table(4, 'Added for second goal'),
  gap: [table(7, 'On target'), table(7, 'Below target'), table(7, 'Far from target'), table(7, 'Clinician first')],
  gapNoData: table(7, 'No data'),
  gapTargetedNone: table(7, 'Targeted action, not triggered'),
  gapTargetedWeak: table(7, 'Targeted action, weak trigger'),
  gapChoice: table(7, 'Optional tool, your choice'),
  gapTobacco: table(7, 'Harm first: any tobacco use'),
  gapAlcohol: table(7, 'Harm first: 35 or more drinks a week'),
  gapLowEnergy: table(7, 'Harm first: low energy availability or low weight'),
  role: {},
  gate: { block: table(13, 'Block'), clinician: table(13, 'See clinician first'), adapt: table(13, 'Adapt'), none: table(13, 'None') }
};
for (let r = 5; r <= 12; r++) {
  const k = str(val(SR, r, 10));
  if (k) weights.role[k] = num(val(SR, r, 11));
}

// Category tables (goals and aims): a title row, then one row per name, columns = category ids.
function catTable(title) {
  const s = sheet(SR);
  let r0 = 0;
  for (let r = 1; r <= s.maxRow; r++) if (str(s.cell(r, 1).value) === title) r0 = r;
  if (!r0) {
    err(`${SR}: table "${title}" not found`);
    return { ids: [], rows: [] };
  }
  const ids = [];
  for (let c = 2; num(s.cell(r0, c).value) !== null; c++) ids.push(num(s.cell(r0, c).value));
  const rows = [];
  for (let r = r0 + 1; str(s.cell(r, 1).value); r++) rows.push({ name: str(s.cell(r, 1).value), weights: ids.map((_, i) => num(s.cell(r, 2 + i).value) ?? 0) });
  return { ids, rows };
}
const goalsT = catTable('Goals: categories they count for');
const aimsT = catTable('Aims: categories they count for');

// Units: "id|unit" → factor, offset.
const unitRows = [];
{
  const s = sheet(SR);
  const h = headerCols(SR, 4);
  const ck = col(h, 'Unit key', SR);
  for (let r = 5; r <= s.maxRow; r++) {
    const k = str(s.cell(r, ck).value);
    if (!k) continue;
    const [id, unit] = k.split('|');
    unitRows.push({ id, unit, factor: num(s.cell(r, ck + 1).value), offset: num(s.cell(r, ck + 2).value) ?? 0 });
  }
}

// ---------- Categories (Lifestyle x Categories header, names as Lifestyle Priorities prints them) ----------
const LX = 'Lifestyle x Categories';
const lxHead = headerCols(LX, 4);
const lxFirst = col(lxHead, 'Verdict', LX) + 1;
const categories = [];
for (let c = lxFirst; ; c++) {
  const h = str(val(LX, 4, c));
  if (!h || h.startsWith('Points')) break;
  const m = /^(\d+)\s+(.+)$/.exec(h);
  if (!m) err(`${LX}!${numToCol(c)}4: category header "${h}" is not "<id> <name>"`);
  else categories.push({ id: Number(m[1]), name: m[2], col: c });
}
const pointsFirst = col(lxHead, `Points ${categories[0]?.id}`, LX);
if (JSON.stringify(goalsT.ids) !== JSON.stringify(categories.map((c) => c.id))) err(`${SR}: goal table categories differ from ${LX}`);
if (JSON.stringify(aimsT.ids) !== JSON.stringify(categories.map((c) => c.id))) err(`${SR}: aim table categories differ from ${LX}`);
// Lifestyle Priorities section 4 prints the category names; the engine's lines use those.
{
  const P = 'Lifestyle Priorities';
  const s = sheet(P);
  let r0 = 0;
  for (let r = 1; r <= s.maxRow; r++) if (str(s.cell(r, 1).value) === 'Cat. ID') r0 = r;
  categories.forEach((c, i) => {
    const id = num(s.cell(r0 + 1 + i, 1).value);
    const name = str(s.cell(r0 + 1 + i, 2).value);
    if (id !== c.id) err(`${P}: category list out of order at row ${r0 + 1 + i}`);
    if (name && name !== c.name) warn(`Category ${c.id}: "${c.name}" in ${LX}, "${name}" in ${P}; using ${P}'s`);
    if (name) c.name = name;
  });
}

// ---------- Inputs (Profile Cut-offs rows, labels from Profile Input on the same row) ----------
const PC = 'Profile Cut-offs';
const PI = 'Profile Input';
const pcHead = headerCols(PC, 4);
const piHead = headerCols(PI, 4);
const PCC = Object.fromEntries(
  ['ID', 'Standard unit', 'Lowest plausible', 'Highest plausible', 'Used from age', 'Order in clinician list', 'Score (0–3)'].map((h) => [h, col(pcHead, h, PC)])
);
const bandCols = ['Adult', 'Under 18', '65+'].map((b) => ['low 3', 'low 2', 'low 1', 'high 1', 'high 2', 'high 3'].map((t) => col(pcHead, `${b} ${t}`, PC)));
const informsCols = categories.map((c) => col(pcHead, `Informs ${c.id}`, PC));
const PIC = Object.fromEntries(['Group', 'Question or measurement', 'Value used', 'Standard unit', 'Status', 'How to read it', 'Source', 'Link'].map((h) => [h, col(piHead, h, PI)]));
const inputs = [];
const inputRow = new Map();
for (let r = 5; r <= sheet(PC).maxRow; r++) {
  const id = str(val(PC, r, PCC.ID));
  if (!id || !/^[a-z][a-z0-9]*$/.test(id)) continue;
  const label = str(val(PI, r, PIC['Question or measurement']));
  if (!label) err(`${PI}!B${r}: no label for input "${id}" (the two sheets must stay row by row)`);
  const unit = str(val(PI, r, PIC['Standard unit']));
  if (unit !== str(val(PC, r, PCC['Standard unit']))) warn(`${id}: standard unit "${unit}" in ${PI}, "${val(PC, r, PCC['Standard unit'])}" in ${PC}`);
  inputs.push({
    id,
    label,
    group: str(val(PI, r, PIC.Group)),
    unit,
    lo: num(val(PC, r, PCC['Lowest plausible'])),
    hi: num(val(PC, r, PCC['Highest plausible'])),
    fromAge: num(val(PC, r, PCC['Used from age'])),
    clinicianOrder: num(val(PC, r, PCC['Order in clinician list'])),
    bands: bandCols.map((cs) => cs.map((c) => num(val(PC, r, c)))),
    informs: categories.filter((_, i) => num(val(PC, r, informsCols[i])) === 1).map((c) => c.id),
    read: str(val(PI, r, PIC['How to read it'])),
    source: str(val(PI, r, PIC.Source)),
    link: str(val(PI, r, PIC.Link)),
    units: unitRows.filter((u) => u.id === id).map(({ unit, factor, offset }) => ({ unit, factor, offset }))
  });
  inputRow.set(r, id);
}
for (const inp of inputs) if (!inp.units.some((u) => u.unit === inp.unit && u.factor === 1 && u.offset === 0)) warn(`${inp.id}: no 1:1 unit row for "${inp.unit}" in ${SR}`);

// ---------- Health flags (Profile Input, group "Health flags") ----------
const flags = [];
const piF = readFormulas(workbookPath, PI);
for (let r = 5; r <= sheet(PI).maxRow; r++) {
  if (!['Health flags', 'Automatic flags'].includes(str(val(PI, r, PIC.Group)))) continue;
  const f = piF.get(`${r}:${PIC['Value used']}`) ?? '';
  flags.push({ label: str(val(PI, r, PIC['Question or measurement'])), derived: !f.startsWith('IF($B$3="My profile"') });
}
const flagLabels = new Set(flags.map((f) => f.label));
for (const l of Object.values(FLAG)) if (!flagLabels.has(l)) err(`Health flag the engine reads is missing: "${l}"`);
for (const f of flags.filter((x) => x.derived)) if (!Object.values(DERIVED).includes(f.label)) err(`Worked-out flag the engine does not know: "${f.label}" (port it)`);
for (const l of Object.values(DERIVED)) if (!flags.some((f) => f.derived && f.label === l)) err(`Worked-out flag missing from ${PI}: "${l}"`);

// ---------- Actions (Lifestyle Engine order; LxC and Lifestyle Actions rows by id) ----------
const LE = 'Lifestyle Engine';
const LA = 'Lifestyle Actions';
const leF = readFormulas(workbookPath, LE);
const laHead = headerCols(LA, 4);
const LAC = Object.fromEntries(
  ['ID', 'Lifestyle domain', 'Lifestyle action', 'Role', 'Verdict', 'Best grade', 'Independent sources', 'Target, adults', 'Target, under 18', 'Target, 65 and over', 'Main graded benefits (best first)', 'Mixed results, no effect or downsides', 'Safety', 'What to track', 'Limits of the evidence', 'Official target source', 'Link'].map((h) => [h, col(laHead, h, LA)])
);
const rowById = (name, idCol, from) => {
  const m = new Map();
  for (let r = from; r <= sheet(name).maxRow; r++) {
    const id = str(val(name, r, idCol));
    if (id && /^[A-Z]\d+$/.test(id)) m.set(id, r);
  }
  return m;
};
const lxRows = rowById(LX, 1, 5);
const laRows = rowById(LA, LAC.ID, 5);
const leHead = headerCols(LE, 4);
const LEC = Object.fromEntries(['ID', 'Lifestyle action', 'Role', 'Habit score 1', 'Habit score 2', 'Target shown'].map((h) => [h, col(leHead, h, LE)]));

const pcAD = PCC['Score (0–3)'];
const SIMPLE = new RegExp(`^'${PC}'!\\$${numToCol(pcAD)}\\$(\\d+)$`);
const SWITCH_COND = new Map([
  ["'Lifestyle Engine'!$C$71=1", 'eatingDisorder'],
  ["'Lifestyle Engine'!$C$66=1", 'kidney'],
  ["MAX('Lifestyle Engine'!$C$66,'Lifestyle Engine'!$C$68)=1", 'kidneyOrPotassium'],
  ["'Lifestyle Engine'!$C$65=1", 'pregnant'],
  ["'Lifestyle Engine'!$C$75=1", 'alcohol35'],
  ["IF(AND('Lifestyle Engine'!$C$66=1,IF(ISNUMBER('Profile Input'!$E$5),IF('Profile Input'!$E$5<18,2,IF('Profile Input'!$E$5>=65,3,1)),1)=3),1,0)=1", 'kidneyOld']
]);
const BAND_EXPR = "IF(ISNUMBER('Profile Input'!$E$5),IF('Profile Input'!$E$5<18,2,IF('Profile Input'!$E$5>=65,3,1)),1)";

/** Splits "IF(cond,"text",rest)" into its three parts, or null. */
function splitIf(f) {
  if (!f.startsWith('IF(') || !f.endsWith(')')) return null;
  const body = f.slice(3, -1);
  const parts = [];
  let depth = 0;
  let inStr = false;
  let cur = '';
  for (let i = 0; i < body.length; i++) {
    const ch = body[i];
    if (ch === '"') inStr = !inStr;
    if (!inStr && ch === '(') depth++;
    if (!inStr && ch === ')') depth--;
    if (!inStr && depth === 0 && ch === ',' && parts.length < 2) {
      parts.push(cur);
      cur = '';
    } else cur += ch;
  }
  parts.push(cur);
  return parts.length === 3 ? parts : null;
}
function targetRules(id, laRow) {
  let f = (leF.get(`${actionRow.get(id)}:${LEC['Target shown']}`) ?? '').replace(/^=/, '');
  const rules = [];
  for (;;) {
    const p = splitIf(f);
    if (!p) break;
    const when = SWITCH_COND.get(p[0]);
    const text = /^"((?:[^"]|"")*)"$/.exec(p[1])?.[1]?.replace(/""/g, '"');
    if (!when || text === undefined) {
      err(`${LE}: target formula of ${id} has a condition the converter does not know: ${p[0].slice(0, 120)}`);
      return rules;
    }
    rules.push({ when, text });
    f = p[2];
  }
  const tail = `INDEX('${LA}'!$${numToCol(LAC['Target, adults'])}$${laRow}:$${numToCol(LAC['Target, 65 and over'])}$${laRow},1,${BAND_EXPR})`;
  if (f !== tail) err(`${LE}: target formula of ${id} does not end in its age-band target: ${f.slice(0, 120)}`);
  return rules;
}

const actionRow = new Map();
for (let r = 5; r <= sheet(LE).maxRow; r++) {
  const id = str(val(LE, r, LEC.ID));
  if (id && /^[A-Z]\d+$/.test(id) && str(val(LE, r, LEC['Lifestyle action']))) actionRow.set(id, r);
}
const firstActionRow = Math.min(...actionRow.values());
if (firstActionRow !== 7) err(`${LE}: actions start at row ${firstActionRow}, the engine's tie-breaks expect row 7`);
const gradeOf = (letter) => {
  if (!letter) return 0;
  const s = letter.replace(/-/g, '−');
  if (s.charAt(1) === '−') return weights.downside;
  if (s.charAt(0) === 'D') return 0;
  const g = weights.grade[s.charAt(0)];
  const d = weights.direction[s.charAt(1)];
  const z = weights.size[s.charAt(s.length - 1)];
  if (g === undefined || d === undefined || z === undefined) {
    err(`Evidence letter "${letter}" is not grade + direction + size`);
    return 0;
  }
  return g * d * z;
};
const actions = [];
let pointCells = 0;
for (const [id, r] of [...actionRow.entries()].sort((a, b) => a[1] - b[1])) {
  const lr = lxRows.get(id);
  const ar = laRows.get(id);
  if (!lr) err(`${LX}: no row for ${id}`);
  if (!ar) err(`${LA}: no row for ${id}`);
  if (!lr || !ar) continue;
  if (lr - 5 !== r - 7) err(`${LX}: ${id} is on row ${lr}; the workbook's formulas expect row ${r - 2}`);
  const name = str(val(LE, r, LEC['Lifestyle action']));
  if (name !== str(val(LX, lr, 2)) || name !== str(val(LA, ar, LAC['Lifestyle action']))) warn(`${id}: action name differs between sheets`);
  const grid = categories.map((c) => str(val(LX, lr, c.col)));
  const points = grid.map(gradeOf);
  points.forEach((p, i) => {
    const cached = num(val(LX, lr, pointsFirst + i));
    pointCells++;
    if (cached === null || Math.abs(cached - p) > 1e-9) err(`${LX}!${numToCol(pointsFirst + i)}${lr} (${id}, category ${categories[i].id}): pack points ${p}, workbook ${cached}`);
  });
  const fE = (leF.get(`${r}:${LEC['Habit score 1']}`) ?? null);
  const fF = (leF.get(`${r}:${LEC['Habit score 2']}`) ?? null);
  const habit = [];
  let habitRule = null;
  for (const f of [fE, fF]) {
    if (f === null) continue;
    const m = SIMPLE.exec(f.replace(/^=/, ''));
    if (m) {
      const iid = inputRow.get(Number(m[1]));
      if (!iid) err(`${LE}: habit score of ${id} points at ${PC} row ${m[1]}, which is not an input`);
      else habit.push(iid);
    } else if (id === 'N6' || id === 'R5') habitRule = id;
    else err(`${LE}: habit score of ${id} is not a plain reference and has no ported rule: ${f.slice(0, 120)}`);
  }
  const role = str(val(LE, r, LEC.Role));
  if (!(role in weights.role)) err(`${id}: role "${role}" has no weight`);
  actions.push({
    id,
    name,
    domain: str(val(LA, ar, LAC['Lifestyle domain'])),
    role,
    verdict: str(val(LA, ar, LAC.Verdict)),
    grade: str(val(LA, ar, LAC['Best grade'])),
    sources: num(val(LA, ar, LAC['Independent sources'])),
    grid,
    points,
    habit,
    habitRule,
    choice: fE === null && fF === null,
    targets: [str(val(LA, ar, LAC['Target, adults'])), str(val(LA, ar, LAC['Target, under 18'])), str(val(LA, ar, LAC['Target, 65 and over']))],
    targetRules: targetRules(id, ar),
    benefits: str(val(LA, ar, LAC['Main graded benefits (best first)'])),
    mixed: str(val(LA, ar, LAC['Mixed results, no effect or downsides'])),
    safety: str(val(LA, ar, LAC.Safety)),
    track: str(val(LA, ar, LAC['What to track'])),
    limits: str(val(LA, ar, LAC['Limits of the evidence'])),
    targetSource: str(val(LA, ar, LAC['Official target source'])),
    link: str(val(LA, ar, LAC.Link))
  });
}

// ---------- Gates ----------
const AG = 'Age & Safety Gates';
const agHead = headerCols(AG, 4);
const AGC = Object.fromEntries(['Situation', 'Action ID', 'What it does', 'Why and how', 'Source', 'Link'].map((h) => [h, col(agHead, h, AG)]));
const situations = new Set();
for (let r = 5; r <= sheet(PI).maxRow; r++) {
  const l = str(val(PI, r, PIC['Question or measurement']));
  if (l && str(val(PI, r, PIC.Group)) !== null && r < (Math.min(...inputRow.keys()))) situations.add(l);
}
const EFFECTS = ['Block', 'See clinician first', 'Adapt'];
const gates = [];
for (let r = 5; r <= sheet(AG).maxRow; r++) {
  const situation = str(val(AG, r, AGC.Situation));
  if (!situation) continue;
  const g = { situation, action: str(val(AG, r, AGC['Action ID'])), effect: str(val(AG, r, AGC['What it does'])), why: str(val(AG, r, AGC['Why and how'])) ?? '', source: str(val(AG, r, AGC.Source)), link: str(val(AG, r, AGC.Link)) };
  if (!EFFECTS.includes(g.effect)) err(`${AG}!E${r}: effect "${g.effect}" is not Block, See clinician first or Adapt`);
  if (!actionRow.has(g.action)) err(`${AG}!C${r}: action "${g.action}" does not exist`);
  if (!situations.has(situation)) err(`${AG}!A${r}: situation "${situation}" is not a row of ${PI}`);
  gates.push(g);
}

// ---------- Domains, measurement counts ----------
const LD = 'Lifestyle Domains';
const domains = [];
for (let r = 5; r <= sheet(LD).maxRow; r++) {
  const n = str(val(LD, r, 2));
  if (str(val(LD, r, 1)) && n) domains.push(n);
}
const c6 = readFormulas(workbookPath, 'Lifestyle Priorities').get(`6:3`) ?? '';
const mm = /,(\d+),(\d+),(\d+)\)&" measurements/.exec(c6);
const maxMeasurements = mm ? [Number(mm[1]), Number(mm[2]), Number(mm[3])] : (err('Lifestyle Priorities!C6: could not read the "of up to" counts'), [0, 0, 0]);

// ---------- Glycation (Lifestyle Priorities, section 7; workbook v04): 28a and 28b, two statuses without a score ----------
// Each status is the worst score among the inputs its formula reads. A step written as a formula points at category
// 28's own in-category line (the engine gives it); 28a's food is the category's own food line (Marker Categories).
const LP = 'Lifestyle Priorities';
const lpF = readFormulas(workbookPath, LP);
const glycation = [];
const AD_REF = new RegExp(`'${PC}'!\\$${numToCol(pcAD)}\\$(\\d+)`, 'g');
const FOOD_28B = /^IF\('Lifestyle Engine'!\$C\$71=1,"((?:[^"]|"")*)","((?:[^"]|"")*)"&IF\('Lifestyle Engine'!\$C\$66=1,"((?:[^"]|"")*)",""\)\)$/;
const unq = (s) => s.replace(/""/g, '"');
for (let r = 5; r <= sheet(LP).maxRow; r++) {
  const part = str(val(LP, r, 1));
  if (!/^28[ab]$/.test(part)) continue;
  const fs = (lpF.get(`${r}:3`) ?? '').replace(/^=/, '');
  const ids = [...new Set([...fs.matchAll(AD_REF)].map((m) => inputRow.get(Number(m[1]))))];
  if (!ids.length || ids.some((x) => !x)) err(`${LP}!C${r}: the ${part} status does not read inputs of ${PC}`);
  if (!/^IF\(COUNT\(.*\)=0,"No data",CHOOSE\(MAX\(.*\)\+1,"Good","Watch","Act","Clinician first"\)\)$/.test(fs)) err(`${LP}!C${r}: the ${part} status is not "the worst of its inputs": ${fs.slice(0, 120)}`);
  const steps = [6, 7, 8].map((c) => {
    const f = lpF.get(`${r}:${c}`);
    if (f === undefined) return str(val(LP, r, c));
    if (f.replace(/^=/, '') !== `$${numToCol(c)}$82`) err(`${LP}!${numToCol(c)}${r}: a step formula other than category 28's line: ${f}`);
    return null;
  });
  const ff = (lpF.get(`${r}:9`) ?? '').replace(/^=/, '');
  let food = null;
  if (ff === '$I$82') food = { category: true };
  else {
    const m = FOOD_28B.exec(ff);
    if (m) food = { eatingDisorder: unq(m[1]), base: unq(m[2]), kidney: unq(m[3]) };
    else err(`${LP}!I${r}: the ${part} food formula has a form the converter does not know: ${ff.slice(0, 120)}`);
  }
  glycation.push({ part, name: str(val(LP, r, 2)), inputs: ids, steps, food, note: '' });
}
{
  const head = [...Array(sheet(LP).maxRow).keys()].map((i) => i + 1).find((r) => /^7\. Glycation/.test(str(val(LP, r, 1))));
  const note = head ? str(val(LP, head + 1, 1)) : '';
  for (const g of glycation) g.note = note;
}

// ---------- Formula fingerprint (logic only: R1C1 form, text literals blanked, plain habit references tokenised) ----------
function fingerprint(name, rows, skip = () => false) {
  const f = readFormulas(workbookPath, name);
  const parts = [];
  for (const [k, text] of [...f.entries()].sort((a, b) => {
    const [ra, ca] = a[0].split(':').map(Number);
    const [rb, cb] = b[0].split(':').map(Number);
    return ra - rb || ca - cb;
  })) {
    const [r, c] = k.split(':').map(Number);
    if (rows && (r < rows[0] || r > rows[1])) continue;
    if (skip(r, c, text)) continue;
    parts.push(`${c}:${toR1C1(text, r, c).replace(/"(?:[^"]|"")*"/g, '""')}`);
  }
  return createHash('sha256').update(parts.join('\n')).digest('hex').slice(0, 16);
}
const isPlainHabit = (r, c, t) => (c === LEC['Habit score 1'] || c === LEC['Habit score 2']) && SIMPLE.test(t.replace(/^=/, ''));
const fp = {
  engine: fingerprint(LE, null, isPlainHabit),
  cutoffs: fingerprint(PC, null),
  input: fingerprint(PI, null),
  grid: fingerprint(LX, null),
  gates: fingerprint(AG, null),
  priorities: fingerprint('Lifestyle Priorities', null)
};
const fpErrors = [];
for (const [k, h] of Object.entries(fp)) {
  if (PORTED_FINGERPRINT[k] !== h)
    fpErrors.push(`Formula fingerprint "${k}" is ${h}; src/lifestyle/engine.ts was ported from ${PORTED_FINGERPRINT[k]}. The workbook's ${k} formulas changed: check the port (scripts/lifestyle-golden.py, then the parity tests), then update PORTED_FINGERPRINT.`);
}

// ---------- The pack ----------
const pack = {
  schema: SCHEMA_VERSION,
  pack: packVersion,
  source: { workbook: basename(workbookPath), sha256: workbookSha },
  built,
  fingerprint: fp,
  counts: { inputs: inputs.length, flags: flags.length, actions: actions.length, categories: categories.length, gates: gates.length, goals: goalsT.rows.length, aims: aimsT.rows.length, domains: domains.length },
  weights,
  categories: categories.map(({ id, name }) => ({ id, name })),
  goals: goalsT.rows,
  aims: aimsT.rows,
  inputs,
  flags,
  actions,
  gates,
  domains,
  maxMeasurements,
  glycation
};

// ---------- Wording (strategy document, "Wording"): the workbook's own texts against the app's rules ----------
const wordingErrors = [];
let wordingChecked = 0;
function checkWording(where, text, advice = false) {
  if (!text) return;
  wordingChecked++;
  // A target that sets an amount by sex stops the build unless the screens' filter (targetText, 1.10.0-alpha.63)
  // takes every such part out: what a screen shows is what the rule protects (workbooks v03 to v05 still carry 11).
  const shownClean = advice && !wordingHits(targetText(text), true).some((x) => x.rule === 'sex');
  for (const h of wordingHits(text, advice)) {
    const cleared = h.rule === 'sex' && shownClean;
    (h.warn || cleared ? warn : (m) => wordingErrors.push(m))(`Wording, ${where}: ${h.what}${cleared ? ' in the workbook; the screens take that part out' : ''} ("${h.near}")`);
  }
}
const BANDS = ['adults', 'under 18', '65 and over'];
for (const a of actions) {
  checkWording(`${LA} ${a.id} name`, a.name);
  a.targets.forEach((t, i) => checkWording(`${LA} ${a.id} target, ${BANDS[i]}`, t, true));
  for (const r of a.targetRules) checkWording(`${LA} ${a.id} target when ${r.when}`, r.text, true);
  for (const f of ['benefits', 'mixed', 'safety', 'track', 'limits']) checkWording(`${LA} ${a.id} ${f}`, a[f]);
}
for (const g of glycation) {
  checkWording(`${LP} ${g.part} name`, g.name);
  for (const t of g.steps) checkWording(`${LP} ${g.part} step`, t, true);
  if (g.food && !g.food.category) for (const t of Object.values(g.food)) checkWording(`${LP} ${g.part} food`, t, true);
}

for (const g of gates) checkWording(`${AG} ${g.action} (${g.situation})`, g.why);
for (const i of inputs) {
  checkWording(`${PI} ${i.id} label`, i.label);
  checkWording(`${PC} ${i.id} how to read it`, i.read);
}

// ---------- The engine on the profile the workbook was saved with ----------
let savedCheck = 'not run';
if (!errors.length) {
  const profileShown = str(val(PI, 3, 2));
  const firstInputRow = Math.min(...inputRow.keys());
  const p = { age: num(val(PI, 5, PIC['Value used'])), goals: [str(val(PI, 6, PIC['Value used'])), str(val(PI, 7, PIC['Value used']))], flags: {}, values: {} };
  for (let r = 8; r < firstInputRow; r++) {
    const f = flags.find((x) => x.label === str(val(PI, r, PIC['Question or measurement'])));
    if (f && !f.derived) p.flags[f.label] = str(val(PI, r, PIC['Value used'])) === 'Yes' ? 'Yes' : 'No';
  }
  for (const [r, id] of inputRow) {
    const v = num(val(PI, r, PIC['Value used']));
    if (v !== null) p.values[id] = v;
  }
  const res = runEngine(pack, p);
  const mism = [];
  const near = (a, b) => (a === null || b === null ? a === b : Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(b)));
  for (const [r, id] of inputRow) if (!near(res.scores[id], num(val(PC, r, pcAD)))) mism.push(`score ${id}`);
  const LEX = Object.fromEntries(['Raw score', 'Rank', 'Your status now', 'Gap weight', 'Gate weight'].map((h) => [h, col(leHead, h, LE)]));
  res.actions.forEach((a) => {
    const r = actionRow.get(a.id);
    if (!near(a.raw, num(val(LE, r, LEX['Raw score'])))) mism.push(`raw ${a.id}`);
    if (String(a.rank) !== String(val(LE, r, LEX.Rank))) mism.push(`rank ${a.id}`);
    if (a.status !== str(val(LE, r, LEX['Your status now']))) mism.push(`status ${a.id}`);
    if (!near(a.gap, num(val(LE, r, LEX['Gap weight'])))) mism.push(`gap ${a.id}`);
    if (a.target !== (str(val(LE, r, LEC['Target shown'])) ?? '')) mism.push(`target ${a.id}`);
  });
  const P = 'Lifestyle Priorities';
  const topX = [];
  for (let r = 26; r <= 40; r++) if (str(val(P, r, 11))) topX.push(str(val(P, r, 11)));
  if (JSON.stringify(res.top) !== JSON.stringify(topX)) mism.push('top 15');
  if (res.dataCount !== str(val(P, 6, 3))) mism.push('measurement count');
  savedCheck = mism.length ? `${mism.length} differences` : `matches Excel (${profileShown === 'My profile' ? 'a personal profile' : profileShown})`;
  if (mism.length) err(`The engine differs from Excel on the saved profile: ${mism.slice(0, 12).join(', ')}${mism.length > 12 ? ' …' : ''}`);
}

// ---------- Schema ----------
const schema = JSON.parse(readFileSync(join(ROOT, 'schema/lifestyle.schema.json'), 'utf8'));
const ajv = new Ajv({ allErrors: true, strict: false });
if (!ajv.validate(schema, pack)) for (const e of ajv.errors.slice(0, 20)) err(`Schema: ${e.instancePath || '/'} ${e.message}`);

errors.push(...fpErrors, ...wordingErrors);
finish(pack);

function finish(pk) {
  const lines = [`# Lifestyle pack ${packVersion}`, '', `Workbook: \`${basename(workbookPath)}\` (SHA-256 \`${workbookSha.slice(0, 16)}\`). Built ${built}.`, ''];
  if (pk) {
    lines.push('| Section | Count |', '|---|---|', ...Object.entries(pk.counts).map(([k, n]) => `| ${k} | ${n} |`), '');
    lines.push(`Points checked against the workbook: ${pointCells} cells. Engine on the saved profile: ${savedCheck}. Wording: ${wordingChecked} texts checked, ${wordingErrors.length} against the rules.`, '');
    lines.push('Formula fingerprint:', '', ...Object.entries(pk.fingerprint).map(([k, h]) => `- ${k}: \`${h}\``), '');
  }
  lines.push(`Errors: ${errors.length}. Warnings: ${warnings.length}.`, '', ...errors.map((e) => `- ERROR ${e}`), ...warnings.map((w) => `- ${w}`), '');
  mkdirSync(join(ROOT, 'reports'), { recursive: true });
  writeFileSync(join(ROOT, `reports/lifestyle-${packVersion}.md`), lines.join('\n'));
  if (errors.length) {
    console.error(errors.slice(0, 30).join('\n'));
    console.error(`\n${errors.length} error(s). Nothing was written except reports/lifestyle-${packVersion}.md.`);
    process.exit(1);
  }
  const json = JSON.stringify(pk);
  const sha = createHash('sha256').update(json).digest('hex');
  mkdirSync(join(ROOT, 'staging-data'), { recursive: true });
  writeFileSync(join(ROOT, `staging-data/lifestyle-${packVersion}.json`), json);
  writeFileSync(join(ROOT, 'staging-data/lifestyle.json'), JSON.stringify({ pack: packVersion, file: `lifestyle-${packVersion}.json`, sha256: sha, schema: SCHEMA_VERSION }, null, 2) + '\n');
  console.log(`lifestyle-${packVersion}.json: ${(json.length / 1024).toFixed(1)} KB, SHA-256 ${sha.slice(0, 16)}; ${warnings.length} warning(s); engine on the saved profile ${savedCheck}.`);
}
