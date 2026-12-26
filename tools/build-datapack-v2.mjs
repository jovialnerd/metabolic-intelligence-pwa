#!/usr/bin/env node
// Data-pack converter, schema 2 (1.10.0-alpha.61):
// MetabolicMarkers_Nutrients_SuperFoods_Supplements_vNN.xlsx → public/data/datapack-<pack>.json
// + public/data/pack.json + reports/datapack-<pack>.md
//
//   npm run datapack2 -- --workbook "<path>\MetabolicMarkers_Nutrients_SuperFoods_Supplements_v03.xlsx" --pack v10
//
// The merged workbook (foods, food powders, supplements and practices in one Ingredient Master) has its own
// layout, so it has its own converter; tools/build-datapack.mjs still builds schema-1 packs from the
// MetabolicMarkers_and_SuperFoodsSupplements_vNN workbooks. Same rules: it reads the values Excel saved, never
// writes to the workbook, checks consistency and stops on any error. Verdicts, grades, roles and amounts come from
// the workbook as they are.
//
// Schema 2 = schema 1 plus: ingredient type, stack role and preparation; the new verdict words; every specific
// marker with its clinical validity; foods in the graded rows; the Lifestyle x Food & Supps pairing rules. The
// Evidence Ledger keeps the rows that pass the screen (the counts of all screened rows are in `counts`).

import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import Ajv from 'ajv/dist/2020.js';
import { readXlsx, numToCol } from './lib/xlsx-read.mjs';

const ROOT = resolve(import.meta.dirname, '..');
const SCHEMA_VERSION = 2;

const args = {};
const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i++) {
  if (!argv[i].startsWith('--')) continue;
  const next = argv[i + 1];
  args[argv[i].slice(2)] = next && !next.startsWith('--') ? next : true;
}
if (!args.workbook || args.workbook === true || !args.pack || args.pack === true) {
  console.error('Usage: npm run datapack2 -- --workbook <path to MetabolicMarkers_Nutrients_SuperFoods_Supplements_vNN.xlsx> --pack vNN [--prev vNN] [--out <dir>]');
  process.exit(2);
}
const workbookPath = resolve(String(args.workbook));
const packVersion = String(args.pack).toLowerCase();
if (!/^v\d+$/.test(packVersion)) {
  console.error('--pack must look like v10');
  process.exit(2);
}
const outDir = resolve(String(args.out ?? join(ROOT, 'public/data')));
const prevVersion = args.prev ? String(args.prev).toLowerCase() : `v${String(Number(packVersion.slice(1)) - 1).padStart(2, '0')}`;

const errors = [];
const warnings = [];
const info = [];
const err = (m) => errors.push(m);
const warn = (m) => warnings.push(m);
let counts = null;
let parityCount = 0;
let maxDev = 0;
let pack = null;

const wb = readXlsx(workbookPath);
const workbookSha = createHash('sha256').update(readFileSync(workbookPath)).digest('hex');

const EXPECTED_SHEETS = [
  'README', 'Metabolic Markers & Nutrients', 'Marker Categories', 'Specific Markers', 'Ingredient Master', 'Evidence Ledger', 'Composition per g',
  'Stack Totals & Limits', 'Research Watch-list', 'Change Log', 'Sources', 'Lifestyle x Food & Supps'
];
for (const s of EXPECTED_SHEETS) if (!wb.sheetNames.includes(s)) err(`Sheet missing or renamed: "${s}"`);
if (errors.length) finish();

const USED = new Set(EXPECTED_SHEETS);
for (const name of wb.sheetNames) {
  if (!USED.has(name)) continue;
  for (const c of wb.sheet(name).cells()) {
    if (c.isFormula && !c.hasCached) err(`${name}!${c.ref}: formula has no calculated value. Open the workbook in Excel, save it, and run again.`);
    if (c.error) err(`${name}!${c.ref}: cell shows ${c.error}`);
  }
}

const clean = (v) => (typeof v === 'string' ? v.trim() : v);
const str = (v) => {
  const s = clean(v);
  return s === null || s === undefined || s === '' || s === '—' ? null : String(s);
};
const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : typeof v === 'string' && v.trim() !== '' && !Number.isNaN(Number(v)) ? Number(v) : null);
const slug = (s) => s.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');

function headers(sheet, headerRow, specs) {
  const found = new Map();
  for (let c = 1; c <= sheet.maxCol; c++) {
    const h = str(sheet.cell(headerRow, c).value);
    if (h) found.set(c, h);
  }
  const cols = {};
  for (const [key, spec] of Object.entries(specs)) {
    const match = [...found.entries()].filter(([, h]) => (spec instanceof RegExp ? spec.test(h) : typeof spec === 'object' ? h.startsWith(spec.prefix) : h === spec));
    // `optional`: a column a later workbook added (v05's AGE and early-signal columns); absent in older ones
    if (match.length === 0 && !(typeof spec === 'object' && spec.optional)) err(`${sheet.name}: header not found: ${spec instanceof RegExp ? spec : typeof spec === 'object' ? `"${spec.prefix}…"` : `"${spec}"`}`);
    else cols[key] = match[0][0];
  }
  return { cols, all: found };
}
const rowsOf = (sheet, firstRow, isRow) => {
  const out = [];
  for (let r = firstRow; r <= sheet.maxRow; r++) if (isRow(r)) out.push(r);
  return out;
};
const getter = (sheet, cols, r) => (k) => sheet.cell(r, cols[k]).value;

// ---------- README ----------
const readme = wb.sheet('README');
const meta = { title: str(readme.cell(1, 1).value), summary: str(readme.cell(2, 1).value) };

// ---------- Composition per g: one row per ingredient and preparation ----------
const comp = wb.sheet('Composition per g');
const compHead = headers(comp, 4, { id: 'ID', name: 'Ingredient', prep: 'Preparation', source: 'Data source', key: 'Lookup key' });
const nutrients = [];
let group = null;
for (let c = compHead.cols.source + 1; c < compHead.cols.key; c++) {
  group = str(comp.cell(3, c).value) ?? group;
  const h = str(comp.cell(4, c).value);
  if (!h) continue;
  const m = /^(.*)\s\(([^()]+)\/g\)$/.exec(h);
  if (!m) {
    err(`Composition per g!${numToCol(c)}4: cannot read the unit in "${h}" (expected "Name (unit/g)")`);
    continue;
  }
  nutrients.push({ id: slug(m[1]), label: m[1], unit: m[2], group, col: c });
}
const nutrientIds = new Set();
for (const n of nutrients) {
  if (nutrientIds.has(n.id)) err(`Two nutrient columns share the id "${n.id}"`);
  nutrientIds.add(n.id);
}
const byLabel = new Map(nutrients.map((n) => [n.label.toLowerCase(), n]));
/** "Name | Preparation" → { id, values, source } */
const compByKey = new Map();
const prepsOf = new Map();
for (const r of rowsOf(comp, 5, (r) => /^I\d+$/.test(str(comp.cell(r, compHead.cols.id).value) ?? ''))) {
  const g = getter(comp, compHead.cols, r);
  const id = str(g('id'));
  const key = str(g('key'));
  if (compByKey.has(key)) err(`Composition per g row ${r}: duplicate lookup key "${key}"`);
  const values = {};
  for (const n of nutrients) {
    const raw = comp.cell(r, n.col).value;
    if (raw === null || raw === '') continue;
    const v = num(raw);
    if (v === null) err(`Composition per g!${numToCol(n.col)}${r}: "${raw}" is not a number`);
    else if (v < 0) err(`Composition per g!${numToCol(n.col)}${r}: negative value ${v}`);
    else if (v !== 0) values[n.id] = v;
  }
  compByKey.set(key, { id, values, source: str(g('source')), prep: String(clean(g('prep')) ?? '') });
  prepsOf.set(id, [...(prepsOf.get(id) ?? []), String(clean(g('prep')) ?? '')]);
}

// ---------- Ingredient Master ----------
const im = wb.sheet('Ingredient Master');
const imHead = headers(im, 4, {
  id: 'ID', name: 'Ingredient', type: 'Item type', verdict: 'Verdict', grade: 'Best evidence grade', cls: 'Ingredient class',
  role: { prefix: 'Strongest supported role' }, dose: 'Daily amount (g/day)', prevDose: /^v\d+ amount \(g\/day\)$/, doseBasis: 'Dose basis / specification',
  timing: 'Timing', safety: 'Safety flags', interactions: 'Interactions', monitor: 'Monitor', sources: 'Sources',
  qualifying: { prefix: 'Qualifying sources' }, evidenceSummary: { prefix: '2024–2026 evidence summary' },
  nsf: 'NSF Certified for Sport status', nsfProducts: { prefix: 'NSF example product' }, nsfLink: 'NSF verification link',
  coreGated: 'Core stack, NSF gate (1/0)', fullGated: 'Full stack, NSF gate (1/0)', core: 'Core stack, no NSF gate (1/0)', full: 'Full stack, no NSF gate (1/0)',
  stackRole: 'Stack role (Core / Full / None)', prevVerdict: /^v\d+ verdict$/, prep: 'Preparation (choose)', pairing: { prefix: 'Pairing and timing with lifestyle' },
  under18: 'Under 18', over65: '65 and over', history: 'Names in v09 / v10', ages: { prefix: 'AGEs' }, sourcing: 'Main sourcing risk', organic: { prefix: 'Organic priority' },
  // workbook v04/v05 (1.10.0-alpha.72): the item's AGE methods, and the early-signal count and label (never a verdict)
  ageLinks: { prefix: 'AGE pathway: method, verdict and stage', optional: true },
  earlyCount: { prefix: 'Independent studies 2020–2026', optional: true },
  earlySignal: { prefix: 'Early signal (never changes the verdict)', optional: true }
});
const TYPES = ['Supplement', 'Food', 'Food powder', 'Practice'];
const VERDICTS = ['Keep', 'Keep, fix dose', 'Conditional', 'Optional', 'Recommended food', 'Supportive food', 'Supportive practice', 'Not supported', 'Insufficient evidence', 'Drop'];
const GRADES = ['A', 'B', 'C', 'D'];
const NSF = ['Yes', 'Exempt (food)', 'Partial', 'Not found', 'Not checked'];
const ROLES = ['Core', 'Full', 'None'];
// Ingredient Master's own formulas: the nutrient columns are composition × daily amount for the chosen preparation.
const imNutrientCol = new Map();
for (const [c, h] of headers(im, 4, {}).all) {
  const m = /^(.*)\s\(([^()]+)\)$/.exec(h);
  const n = m && byLabel.get(m[1].toLowerCase());
  if (n && n.unit === m[2]) imNutrientCol.set(n.id, c);
}
if (imNutrientCol.size !== nutrients.length) err(`Ingredient Master: ${imNutrientCol.size} nutrient columns match Composition per g's ${nutrients.length}`);

const imRows = rowsOf(im, 5, (r) => /^I\d+$/.test(str(im.cell(r, imHead.cols.id).value) ?? ''));
const ingredients = [];
const composition = {};
const idByName = new Map();
for (const r of imRows) {
  const g = getter(im, imHead.cols, r);
  const id = str(g('id'));
  const name = str(g('name'));
  const type = str(g('type'));
  const verdict = str(g('verdict'));
  const grade = str(g('grade'));
  const nsf = str(g('nsf'));
  const stackRole = str(g('stackRole'));
  const prep = String(clean(g('prep')) ?? '');
  const where = `Ingredient Master row ${r} (${name})`;
  if (idByName.has(name)) err(`Ingredient Master: duplicate name "${name}"`);
  if (ingredients.some((i) => i.id === id)) err(`Ingredient Master: duplicate ID ${id}`);
  idByName.set(name, id);
  if (!TYPES.includes(type)) err(`${where}: unknown item type "${type}"`);
  if (!VERDICTS.includes(verdict)) err(`${where}: unknown verdict "${verdict}"`);
  // "—": no usable grade (the item has too few sources).
  if (grade !== null && !GRADES.includes(grade)) err(`${where}: unknown grade "${grade}"`);
  if (grade === null && verdict !== 'Insufficient evidence') err(`${where}: no grade but verdict "${verdict}"`);
  if (!NSF.includes(nsf)) err(`${where}: unknown NSF status "${nsf}"`);
  if (!ROLES.includes(stackRole)) err(`${where}: unknown stack role "${stackRole}"`);
  const dose = num(g('dose'));
  if (dose !== null && dose < 0) err(`${where}: negative daily amount`);
  const flag = (k) => num(g(k)) === 1;
  const stack = { coreGated: flag('coreGated'), fullGated: flag('fullGated'), core: flag('core'), full: flag('full') };
  // The four flags follow the stack role and the NSF gate, as the workbook's formulas do.
  const passes = nsf === 'Yes' || nsf === 'Exempt (food)';
  const inCore = stackRole === 'Core';
  const inFull = inCore || stackRole === 'Full';
  const expected = { coreGated: inCore && passes, fullGated: inFull && passes, core: inCore, full: inFull };
  for (const k of Object.keys(expected)) if (expected[k] !== stack[k]) err(`${where}: ${k} flag is ${stack[k]} but role "${stackRole}" and NSF "${nsf}" give ${expected[k]}`);
  // For supplements the role follows the verdict (Keep and Keep, fix dose: core; Conditional: full).
  if (type === 'Supplement') {
    const byVerdict = verdict === 'Keep' || verdict === 'Keep, fix dose' ? 'Core' : verdict === 'Conditional' ? 'Full' : 'None';
    if (byVerdict !== stackRole) err(`${where}: role "${stackRole}" but verdict "${verdict}" gives "${byVerdict}"`);
  } else if (stackRole !== 'None') info.push(`${id} ${name} (${type}, ${verdict}) is in the ${stackRole.toLowerCase()} stack by the workbook's role column`);
  if (stack.full && dose === null) err(`${where}: in a stack but has no daily amount`);
  const entry = compByKey.get(`${name} | ${prep}`);
  if (!entry) err(`${where}: no row "${name} | ${prep}" in Composition per g`);
  else if (entry.id !== id) err(`${where}: Composition per g row "${name} | ${prep}" has ID ${entry.id}`);
  composition[id] = entry?.values ?? {};
  // Parity with the workbook's own per-day nutrient columns.
  if (entry && dose !== null) {
    for (const [nid, col] of imNutrientCol) {
      const excel = num(im.cell(r, col).value) ?? 0;
      const ours = (entry.values[nid] ?? 0) * dose;
      if (Math.abs(ours - excel) > Math.max(1e-9, 1e-6 * Math.abs(excel))) err(`${where}: ${nid} per day ${ours} but Ingredient Master has ${excel}`);
    }
  }
  ingredients.push({
    id, name, type, v04Names: str(g('history')), verdict, prevVerdict: str(g('prevVerdict')), grade, class: str(g('cls')), role: str(g('role')),
    doseG: dose, prevDoseG: num(g('prevDose')), doseBasis: str(g('doseBasis')), timing: str(g('timing')), safety: str(g('safety')),
    interactions: str(g('interactions')), monitor: str(g('monitor')), sources: str(g('sources')),
    qualifyingSources: num(g('qualifying')), evidenceSummary: str(g('evidenceSummary')),
    nsf, nsfProducts: str(g('nsfProducts')), nsfLink: str(g('nsfLink')), compositionSource: entry?.source ?? null,
    stack, stackRole, preparation: prep, preparations: (prepsOf.get(id) ?? []).length, pairing: str(g('pairing')),
    under18: str(g('under18')), over65: str(g('over65')), ages: str(g('ages')), sourcing: str(g('sourcing')), organic: str(g('organic')),
    ...('ageLinks' in imHead.cols ? { ageLinks: str(g('ageLinks')), earlyCount: num(g('earlyCount')), earlySignal: str(g('earlySignal')) } : {})
  });
}
for (const { id } of compByKey.values()) if (!ingredients.some((i) => i.id === id)) err(`Composition per g: ${id} is not in Ingredient Master`);
const resolveName = (name, where) => {
  const id = idByName.get(name);
  if (!id) err(`${where}: ingredient "${name}" is not in Ingredient Master`);
  return id ?? null;
};
const typeOf = new Map(ingredients.map((i) => [i.id, i.type]));

// ---------- Specific Markers ----------
const sm = wb.sheet('Specific Markers');
const smHead = headers(sm, 4, {
  catId: 'Cat. ID', marker: 'Marker', tier: 'Tier', level: 'Biological level', tells: 'What it tells you', validity: 'Clinical validity',
  evidence: { prefix: '2024–2026 evidence' }, howToRead: 'How to read it', change: { prefix: 'Change vs' }, reason: 'Reason for the change',
  listedUnder: 'Listed under', sources: 'Sources', profileInput: 'Profile input that uses it', lifestyle: { prefix: 'Lifestyle actions with a tested effect' }
});
const TIERS = ['R', 'S', 'F', 'X'];
const VALIDITY = ['Established', 'Useful with limits', 'Research only', 'Not recommended'];
const specificBy = new Map();
const removedMarkers = [];
for (const r of rowsOf(sm, 5, (r) => num(sm.cell(r, smHead.cols.catId).value) !== null)) {
  const g = getter(sm, smHead.cols, r);
  const tierText = str(g('tier')) ?? '';
  const tiers = tierText.split('/');
  const validity = str(g('validity'));
  if (!tiers.every((t) => TIERS.includes(t))) err(`Specific Markers row ${r}: unknown tier "${tierText}"`);
  if (!VALIDITY.includes(validity)) err(`Specific Markers row ${r}: unknown clinical validity "${validity}"`);
  const m = {
    name: str(g('marker')), tier: tiers[0] ?? null, ...(tiers.length > 1 ? { altTiers: tiers.slice(1) } : {}), validity, level: str(g('level')),
    tells: str(g('tells')), evidence: str(g('evidence')), howToRead: str(g('howToRead')), change: str(g('change')), reason: str(g('reason')),
    sources: str(g('sources')), profileInput: str(g('profileInput')), lifestyle: str(g('lifestyle'))
  };
  const catId = num(g('catId'));
  if (m.change === 'Remove') {
    removedMarkers.push({ categoryId: catId, name: m.name, reason: m.reason });
    continue;
  }
  specificBy.set(catId, [...(specificBy.get(catId) ?? []), m]);
}

// ---------- Marker Categories ----------
const mc = wb.sheet('Marker Categories');
const mcHead = headers(mc, 4, {
  id: 'Cat. ID', name: 'Marker category', v04Name: /^v\d+ name$/, panel: 'Panel', status: 'Status', definition: 'Definition',
  bestTier: 'Best tier', bestGrade: 'Best evidence grade', recommended: { prefix: 'Recommended nutrition' }, supplementation: { prefix: 'Recommended supplementation' },
  preparation: { prefix: 'Recommended preparation' }, lifestyle: { prefix: 'Recommended lifestyle' }, lifestyleShort: { prefix: 'Best lifestyle actions' },
  changes: { prefix: 'Key changes vs' }
});
const categories = rowsOf(mc, 5, (r) => num(mc.cell(r, mcHead.cols.id).value) !== null).map((r) => {
  const g = getter(mc, mcHead.cols, r);
  const id = num(g('id'));
  const bestTier = str(g('bestTier'));
  if (bestTier && !TIERS.includes(bestTier)) err(`Marker Categories row ${r}: unknown best tier "${bestTier}"`);
  const markers = specificBy.get(id) ?? [];
  if (!markers.length) err(`Marker Categories row ${r}: no rows in Specific Markers for Cat. ID ${id}`);
  return {
    id, name: str(g('name')), v04Name: str(g('v04Name')), panel: str(g('panel')), status: str(g('status')), definition: str(g('definition')),
    markers, bestTier, bestGrade: str(g('bestGrade')), recommended: str(g('recommended')), supplementation: str(g('supplementation')),
    preparation: str(g('preparation')), lifestyle: str(g('lifestyle')), lifestyleShort: str(g('lifestyleShort')), changes: str(g('changes'))
  };
});
const catIds = new Set();
for (const c of categories) {
  if (catIds.has(c.id)) err(`Marker Categories: duplicate Cat. ID ${c.id}`);
  catIds.add(c.id);
}
for (const id of specificBy.keys()) if (!catIds.has(id)) err(`Specific Markers: Cat. ID ${id} is not in Marker Categories`);

// ---------- Metabolic Markers & Nutrients (graded rows: foods, powders, supplements, practices) ----------
const mm = wb.sheet('Metabolic Markers & Nutrients');
const mmHead = headers(mm, 4, {
  catId: 'Cat. ID', ingredient: 'Ingredient', grade: 'Evidence grade (this role)', type: 'Item type', mechanism: { prefix: 'Proposed mechanism' },
  finding: { prefix: 'Key finding' }, rationale: 'Evidence rationale (this role)', dose: 'Daily amount (g/day)', history: /^v\d+ \/ v\d+ row$/,
  betterOption: { prefix: 'Better-graded option' }, prep: 'Preparation assumed', sourcing: 'Main sourcing risk', pairing: { prefix: 'Pairing and timing with lifestyle' }
});
const rows = rowsOf(mm, 5, (r) => num(mm.cell(r, mmHead.cols.catId).value) !== null).map((r) => {
  const g = getter(mm, mmHead.cols, r);
  const categoryId = num(g('catId'));
  const grade = str(g('grade'));
  const where = `Metabolic Markers & Nutrients row ${r}`;
  if (!catIds.has(categoryId)) err(`${where}: Cat. ID ${categoryId} is not in Marker Categories`);
  if (!GRADES.includes(grade)) err(`${where}: unknown grade "${grade}"`);
  const ingredientId = resolveName(str(g('ingredient')), where);
  if (ingredientId && typeOf.get(ingredientId) !== str(g('type'))) err(`${where}: item type "${str(g('type'))}" but Ingredient Master has "${typeOf.get(ingredientId)}"`);
  return {
    categoryId, ingredientId, grade, mechanism: str(g('mechanism')), finding: str(g('finding')), rationale: str(g('rationale')), doseG: num(g('dose')),
    history: str(g('history')), v04Row: null, betterNsfOption: str(g('betterOption')), preparation: str(g('prep')), sourcing: str(g('sourcing')), pairing: str(g('pairing'))
  };
});

// ---------- Evidence Ledger ----------
const L = wb.sheet('Evidence Ledger');
const lHead = headers(L, 4, {
  ingredient: 'Ingredient', citation: 'Citation', year: 'Year', type: 'Type', leadCountry: 'Lead country', countryBasis: 'Country basis',
  funding: 'Funding / COI', finding: 'Finding', link: 'Link', passes: 'Passes screen (Y/N)', counted: { prefix: 'Counted toward' }, note: 'Note',
  pmid: 'PMID', form: { prefix: 'Form and dose' }, size: 'Study size'
});
let screenedTotal = 0;
let passedTotal = 0;
const countedBy = new Map();
const ledger = [];
for (const r of rowsOf(L, 5, (r) => str(L.cell(r, lHead.cols.ingredient).value) !== null)) {
  const g = getter(L, lHead.cols, r);
  const passes = str(g('passes'));
  const counted = str(g('counted'));
  if (passes !== 'Y' && passes !== 'N') err(`Evidence Ledger row ${r}: Passes screen must be Y or N, found "${passes}"`);
  if (counted !== 'Y' && counted !== 'N') err(`Evidence Ledger row ${r}: Counted must be Y or N, found "${counted}"`);
  if (counted === 'Y' && passes !== 'Y') err(`Evidence Ledger row ${r}: counted but does not pass the screen`);
  const id = resolveName(str(g('ingredient')), `Evidence Ledger row ${r}`);
  const yearRaw = g('year') === null ? null : String(g('year')).trim();
  const year = /^(\d{4})/.exec(yearRaw ?? '') ? Number(yearRaw.slice(0, 4)) : null;
  screenedTotal++;
  if (counted === 'Y' && id) countedBy.set(id, (countedBy.get(id) ?? 0) + 1);
  if (passes !== 'Y') continue;
  passedTotal++;
  if (year === null || year < 2024 || year > 2026) warn(`Evidence Ledger row ${r}: passes the screen but year is "${yearRaw}"`);
  ledger.push({
    ingredientId: id, citation: str(g('citation')), year, yearText: yearRaw, type: str(g('type')), leadCountry: str(g('leadCountry')),
    countryBasis: str(g('countryBasis')), funding: str(g('funding')), finding: str(g('finding')), link: str(g('link')), qualifies: counted === 'Y',
    note: str(g('note')), pmid: str(g('pmid')), form: str(g('form')), size: str(g('size'))
  });
}
// The ≥5 rule: every verdict but "Insufficient evidence" rests on at least 5 counted sources.
for (const i of ingredients) {
  const n = countedBy.get(i.id) ?? 0;
  if (i.qualifyingSources !== null && i.qualifyingSources !== n) err(`${i.name}: Ingredient Master says ${i.qualifyingSources} qualifying sources, the ledger counts ${n}`);
  if (i.verdict !== 'Insufficient evidence' && n < 5) err(`${i.name}: verdict "${i.verdict}" with only ${n} counted 2024–26 sources (rule: at least 5)`);
  if (i.verdict === 'Insufficient evidence' && n >= 5) warn(`${i.name}: "Insufficient evidence" although the ledger counts ${n} sources (check the reason in the workbook)`);
}

// ---------- Stack Totals & Limits ----------
const st = wb.sheet('Stack Totals & Limits');
const stHead = headers(st, 6, {
  nutrient: 'Nutrient', unit: 'Unit', coreGated: 'Core stack (NSF gate)', fullGated: 'Full stack (NSF gate)', usUl: 'US UL', efsaUl: 'EFSA UL',
  strictestUl: 'Strictest UL', appliesTo: 'UL applies to', dv: 'FDA Daily Value', note: 'Note', source: 'Source',
  core: 'Core stack (no NSF gate)', full: 'Full stack (no NSF gate)', statusCoreGated: 'Status: core (NSF gate) + diet',
  statusFullGated: 'Status: full (NSF gate) + diet', statusCore: 'Status: core (no NSF gate) + diet', statusFull: 'Status: full (no NSF gate) + diet'
});
const imHeaderAt = (letter) => str(im.cell(4, [...letter].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0)).value);
const limits = [];
const rowIds = new Map();
const componentsOf = {};
const checks = { stackTotals: {}, stackStatus: {} };
for (let r = 7; r <= st.maxRow; r++) {
  const label = str(st.cell(r, stHead.cols.nutrient).value);
  if (!label) break;
  const f = st.cell(r, stHead.cols.coreGated).formula ?? '';
  const ref = /SUMPRODUCT\('Ingredient Master'!\$([A-Z]+)\$/.exec(f)?.[1];
  const sumOf = /^\s*C\d+(\s*\+\s*C\d+)+\s*$/.test(f) ? [...f.matchAll(/C(\d+)/g)].map((m) => rowIds.get(Number(m[1]))) : null;
  let id = null;
  let components = null;
  if (sumOf) {
    if (sumOf.some((x) => !x)) err(`Stack Totals & Limits row ${r}: "${label}" adds rows that are not nutrients`);
    id = slug(label);
    components = sumOf;
  } else if (ref && imHeaderAt(ref) === 'Daily amount (g/day)') id = 'product_mass';
  else if (ref) id = byLabel.get((imHeaderAt(ref) ?? '').replace(/\s\([^()]+\)$/, '').toLowerCase())?.id ?? null;
  id ??= byLabel.get(label.toLowerCase())?.id ?? null;
  if (!id) {
    err(`Stack Totals & Limits row ${r}: cannot tell which nutrient "${label}" is`);
    continue;
  }
  rowIds.set(r, id);
  if (components) componentsOf[id] = components;
  const g = getter(st, stHead.cols, r);
  limits.push({
    nutrientId: id, ...(components ? { components } : {}), label, unit: str(g('unit')), usUl: num(g('usUl')), efsaUl: num(g('efsaUl')), strictestUl: num(g('strictestUl')),
    ulAppliesTo: str(g('appliesTo')), dv: num(g('dv')), note: str(g('note')), source: str(g('source'))
  });
  checks.stackTotals[id] = { coreGated: num(g('coreGated')) ?? 0, fullGated: num(g('fullGated')) ?? 0, core: num(g('core')) ?? 0, full: num(g('full')) ?? 0 };
  checks.stackStatus[id] = { coreGated: str(g('statusCoreGated')), fullGated: str(g('statusFullGated')), core: str(g('statusCore')), full: str(g('statusFull')) };
}
for (const [id, excel] of Object.entries(checks.stackTotals)) {
  for (const k of ['coreGated', 'fullGated', 'core', 'full']) {
    let total = 0;
    for (const i of ingredients) {
      if (!i.stack[k] || i.doseG === null) continue;
      const parts = componentsOf[id] ?? [id];
      total += id === 'product_mass' ? i.doseG : parts.reduce((t, n) => t + (composition[i.id]?.[n] ?? 0), 0) * i.doseG;
    }
    const dev = Math.abs(total - excel[k]);
    if (excel[k] !== 0) maxDev = Math.max(maxDev, dev / Math.abs(excel[k]));
    if (dev > Math.max(1e-9, 1e-6 * Math.abs(excel[k]))) err(`Stack parity: ${id} ${k} computed ${total} but Excel has ${excel[k]}`);
    parityCount++;
  }
}

// ---------- Lifestyle x Food & Supps (pairing rules) ----------
const lx = wb.sheet('Lifestyle x Food & Supps');
const lxHead = headers(lx, 4, {
  id: 'Rule ID', actionIds: 'Lifestyle action IDs', actions: 'Lifestyle actions', item: 'Food or supplement', focus: 'Focus', type: 'Type', todo: 'What to do',
  shows: 'What the studies show', categories: 'Marker categories', grade: 'Grade', n: 'Sources (n)', who: { prefix: 'Who it is for' }, verdict: { prefix: 'Verdict of this item' },
  under18: 'Under 18', sources: 'Sources', pmids: 'PMIDs'
});
const PAIR_TYPES = new Set();
const pairings = rowsOf(lx, 5, (r) => /^I\d+$/.test(str(lx.cell(r, lxHead.cols.id).value) ?? '')).map((r) => {
  const g = getter(lx, lxHead.cols, r);
  const item = str(g('item'));
  const grade = str(g('grade'));
  if (!GRADES.includes(grade)) err(`Lifestyle x Food & Supps row ${r}: unknown grade "${grade}"`);
  const verdict = str(g('verdict'));
  // Most rules name a workbook item; some name a food group the workbook does not list ("Protein foods or powder").
  const ingredientId = idByName.get(item) ?? null;
  if (ingredientId && verdict !== 'Not an item in this workbook' && verdict !== ingredients.find((i) => i.id === ingredientId)?.verdict)
    err(`Lifestyle x Food & Supps row ${r}: verdict "${verdict}" for ${item}, Ingredient Master has "${ingredients.find((i) => i.id === ingredientId)?.verdict}"`);
  if (!ingredientId && verdict !== 'Not an item in this workbook') warn(`Lifestyle x Food & Supps row ${r}: "${item}" is not in Ingredient Master but its verdict reads "${verdict}"`);
  const actionIds = (str(g('actionIds')) ?? '').split(/,\s*/).filter(Boolean);
  PAIR_TYPES.add(str(g('type')));
  return {
    id: str(g('id')), actionIds, actions: str(g('actions')), item, ingredientId, focus: str(g('focus')), type: str(g('type')), todo: str(g('todo')),
    shows: str(g('shows')), categories: str(g('categories')), grade, n: num(g('n')), who: str(g('who')), verdict, under18: str(g('under18')),
    sources: str(g('sources')), pmids: str(g('pmids'))
  };
});
const ruleIds = new Set();
for (const p of pairings) {
  if (ruleIds.has(p.id)) err(`Lifestyle x Food & Supps: duplicate Rule ID ${p.id}`);
  ruleIds.add(p.id);
}

// ---------- Research Watch-list, Change Log, Sources ----------
const wl = wb.sheet('Research Watch-list');
const wlHead = headers(wl, 4, {
  v04Row: /^v\d+ \/ v\d+ row$/, catId: 'Cat. ID', ingredient: 'Ingredient', grade: 'Evidence grade (this role)', type: 'Item type', v04Role: 'Role or mechanism claimed',
  verdict: 'Item verdict (current)', reason: 'Reason not in the main sheet', revisitIf: 'Revisit if', betterOption: { prefix: 'Better-graded option' }
});
const watchlist = rowsOf(wl, 5, (r) => str(wl.cell(r, wlHead.cols.ingredient).value) !== null).map((r) => {
  const g = getter(wl, wlHead.cols, r);
  const name = str(g('ingredient'));
  const ingredientId = idByName.get(name) ?? null;
  if (!ingredientId) warn(`Research Watch-list row ${r}: "${name}" is not in Ingredient Master (kept by name)`);
  return {
    v04Row: str(g('v04Row')), categoryId: num(g('catId')), ingredientId, ingredientName: name, grade: str(g('grade')), type: str(g('type')), v04Role: str(g('v04Role')),
    v04Mechanism: null, verdict: str(g('verdict')), reason: str(g('reason')), revisitIf: str(g('revisitIf')), betterNsfOption: str(g('betterOption'))
  };
});
const cl = wb.sheet('Change Log');
const clHead = headers(cl, 4, { id: 'ID', area: 'Area', change: 'Change', before: 'Before', after: 'After', source: { prefix: 'Source' } });
// This workbook's own changes: rows above "History carried over from v09…" (those IDs repeat the earlier workbook's).
let historyRow = cl.maxRow + 1;
for (let r = 5; r <= cl.maxRow; r++) if (/^History carried over/.test(str(cl.cell(r, clHead.cols.id).value) ?? '')) {
  historyRow = r;
  break;
}
const notes = rowsOf(cl, 5, (r) => r < historyRow && /^\d+\.\d+$/.test(String(clean(cl.cell(r, clHead.cols.id).value) ?? ''))).map((r) => {
  const g = getter(cl, clHead.cols, r);
  return { id: String(clean(g('id'))), area: str(g('area')), change: str(g('change')), before: str(g('before')), after: str(g('after')), source: str(g('source')) };
});
const noteIds = new Set();
for (const n of notes) {
  if (noteIds.has(n.id)) err(`Change Log: duplicate ID ${n.id}`);
  noteIds.add(n.id);
}
const so = wb.sheet('Sources');
const soHead = headers(so, 4, { id: 'ID', citation: 'Citation', year: 'Year', type: 'Type', usedFor: 'Used for', link: 'Link', status: /status$/ });
const sources = rowsOf(so, 5, (r) => str(so.cell(r, soHead.cols.id).value) !== null).map((r) => {
  const g = getter(so, soHead.cols, r);
  return { id: String(clean(g('id'))), citation: str(g('citation')), year: g('year') === null ? null : String(g('year')).trim(), type: str(g('type')), usedFor: str(g('usedFor')), link: str(g('link')), status: str(g('status')) };
});

// ---------- assemble, validate, write ----------
const countBy = (xs, f) => Object.fromEntries([...xs.reduce((m, x) => m.set(f(x), (m.get(f(x)) ?? 0) + 1), new Map())].sort());
counts = {
  ingredients: ingredients.length, types: countBy(ingredients, (i) => i.type), verdicts: countBy(ingredients, (i) => i.verdict), roles: countBy(ingredients, (i) => i.stackRole),
  nutrients: nutrients.length, preparations: compByKey.size, categories: categories.length, markers: categories.reduce((n, c) => n + c.markers.length, 0),
  markersRemoved: removedMarkers.length, validity: countBy(categories.flatMap((c) => c.markers), (m) => m.validity), rows: rows.length,
  rowsByType: countBy(rows, (r) => typeOf.get(r.ingredientId)), ledgerScreened: screenedTotal, ledger: ledger.length, ledgerQualifying: ledger.filter((l) => l.qualifies).length,
  limits: limits.length, pairings: pairings.length, watchlist: watchlist.length, sources: sources.length, notes: notes.length
};
// What a phone downloads: the fields the app shows. The report lists what stays in the workbook only.
const LEFT_OUT = {
  ingredients: ['pairing', 'under18', 'ages', 'organic'],
  'category markers': ['evidence', 'reason', 'change', 'sources', 'lifestyle'],
  categories: ['lifestyle', 'preparation', 'changes'],
  rows: ['pairing', 'history', 'mechanism'],
  ledger: ['countryBasis', 'note', 'form', 'size', 'yearText', 'pmid'],
  pairings: ['sources', 'under18', 'categories'],
  watchlist: ['v04Row', 'type', 'v04Role', 'v04Mechanism', 'verdict', 'revisitIf'],
  sources: ['type', 'usedFor', 'status']
};
const drop = (o, section) => Object.fromEntries(Object.entries(o).filter(([k]) => !LEFT_OUT[section].includes(k)));
pack = {
  schema: SCHEMA_VERSION,
  pack: packVersion,
  source: { workbook: basename(workbookPath), sha256: workbookSha, title: meta.title, summary: meta.summary },
  counts,
  nutrients: nutrients.map(({ col, ...n }) => n),
  ingredients: ingredients.map((i) => drop(i, 'ingredients')),
  composition,
  categories: categories.map((c) => ({ ...drop(c, 'categories'), markers: c.markers.map((m) => drop(m, 'category markers')) })),
  rows: rows.map((r) => drop(r, 'rows')),
  ledger: ledger.map((l) => drop(l, 'ledger')),
  limits,
  watchlist: watchlist.map((w) => drop(w, 'watchlist')),
  // Sources whose ID is a bracket code (1a, 12c…) back only the Specific Markers' Sources column, which stays in the workbook.
  sources: sources.filter((x) => !/^\d+[a-z]+$/.test(x.id)).map((x) => drop(x, 'sources')),
  notes,
  pairings: pairings.map((x) => drop(x, 'pairings')),
  removedMarkers,
  checks
};
const schema = JSON.parse(readFileSync(join(ROOT, 'schema/datapack-2.schema.json'), 'utf8'));
const ajv = new Ajv({ allErrors: true, strict: false });
if (!ajv.validate(schema, pack)) for (const e of ajv.errors.slice(0, 20)) err(`Schema: ${e.instancePath || '/'} ${e.message}`);

finish();

function finish() {
  const reportDir = join(ROOT, 'reports');
  mkdirSync(reportDir, { recursive: true });
  const ok = errors.length === 0 && pack !== null;
  let packFile = null;
  let sha = null;
  let bytes = 0;
  if (ok) {
    const json = JSON.stringify(pack);
    bytes = Buffer.byteLength(json);
    sha = createHash('sha256').update(json).digest('hex');
    packFile = `datapack-${packVersion}.json`;
    mkdirSync(outDir, { recursive: true });
    writeFileSync(join(outDir, packFile), json);
    writeFileSync(join(outDir, 'pack.json'), JSON.stringify({ pack: packVersion, file: packFile, sha256: sha, schema: SCHEMA_VERSION }, null, 2) + '\n');
  }
  writeFileSync(join(reportDir, `datapack-${packVersion}.md`), report(ok, packFile, sha, bytes));
  console.log(`${ok ? 'OK' : 'FAILED'}: ${errors.length} errors, ${warnings.length} warnings. Report: reports/datapack-${packVersion}.md`);
  for (const e of errors.slice(0, 30)) console.log('  error:', e);
  if (errors.length > 30) console.log(`  … ${errors.length - 30} more in the report`);
  process.exit(ok ? 0 : 1);
}

function report(ok, packFile, sha, bytes) {
  const prevPath = join(ROOT, 'public/data', `datapack-${prevVersion}.json`);
  const lines = [
    `# Data pack ${packVersion} (schema ${SCHEMA_VERSION})`,
    '',
    `Workbook: \`${basename(workbookPath)}\` (SHA-256 ${workbookSha.slice(0, 16)}…), built by \`tools/build-datapack-v2.mjs\`.`,
    '',
    ok ? `Result: **built** \`public/data/${packFile}\` (SHA-256 ${sha.slice(0, 16)}…, ${Math.round(bytes / 1024)} KB before gzip)` : '**Result: not built** (errors below)',
    ''
  ];
  if (counts) {
    lines.push('## Counts', '', '| Section | Count |', '|---|---|');
    for (const [k, v] of Object.entries(counts)) lines.push(`| ${k} | ${typeof v === 'object' ? Object.entries(v).map(([a, b]) => `${a} ${b}`).join(' · ') : v} |`);
    lines.push('');
  }
  lines.push('## Checks', '');
  lines.push('- Every formula in the sheets read had a calculated value; no cell showed an error.');
  lines.push('- Each ingredient\u2019s 61 per-day nutrient columns in Ingredient Master equal Composition per g (its chosen preparation) × daily amount.');
  lines.push(`- Stack parity: ${parityCount} totals (nutrients × core/full × with/without the NSF gate) recomputed from composition × amount; largest relative difference from Excel ${maxDev.toExponential(2)}.`);
  lines.push('- Stack flags against stack role and NSF status; supplements\u2019 role against verdict; every verdict but Insufficient evidence against the ≥5 counted sources rule; IDs, names, types, grades, tiers, validity and NSF statuses; the JSON schema.');
  lines.push(`- Fields left out of the phone's pack (kept in the workbook): ${Object.entries(LEFT_OUT).map(([k, v]) => `${k}: ${v.join(', ')}`).join('; ')}. The Evidence Ledger keeps the ${passedTotal} rows that pass the screen, of ${screenedTotal} screened.`);
  lines.push('- Not carried into the pack: Food Preparation (183 rows), Sourcing & Contaminants, Organic vs Conventional and the other preparations\u2019 composition rows. The graded rows carry each item\u2019s assumed preparation and main sourcing risk.');
  lines.push('');
  if (info.length) lines.push(`## Notes (${info.length})`, '', ...info.map((m) => `- ${m}`), '');
  lines.push(`## Errors (${errors.length})`, '', ...(errors.length ? errors.map((e) => `- ${e}`) : ['None.']), '');
  lines.push(`## Warnings (${warnings.length})`, '', ...(warnings.length ? warnings.map((w) => `- ${w}`) : ['None.']), '');
  lines.push(`## Changes from pack ${prevVersion}`, '');
  if (!existsSync(prevPath)) lines.push('No previous pack to compare with.');
  else if (ok) {
    const prev = JSON.parse(readFileSync(prevPath, 'utf8'));
    const pMap = new Map(prev.ingredients.map((i) => [i.id, i]));
    const nMap = new Map(pack.ingredients.map((i) => [i.id, i]));
    const added = [...nMap.values()].filter((i) => !pMap.has(i.id));
    lines.push(`- Added ${added.length} items: ${Object.entries(countBy(added, (i) => i.type)).map(([t, n]) => `${t} ${n}`).join(', ')}.`);
    for (const [id, i] of pMap) if (!nMap.has(id)) lines.push(`- **Removed ${id} ${i.name}**: stack items using it are flagged in the app`);
    const role = (i) => (i.stack.core ? 'core' : i.stack.full ? 'full' : 'none');
    for (const [id, i] of nMap) {
      const p = pMap.get(id);
      if (!p) continue;
      for (const k of ['name', 'verdict', 'grade', 'doseG', 'timing', 'nsf']) if (p[k] !== i[k]) lines.push(`- ${id} ${i.name}: ${k} ${p[k]} → ${i[k]}`);
      if (role(p) !== role(i)) lines.push(`- ${id} ${i.name}: stack ${role(p)} → ${role(i)}`);
    }
    for (const k of Object.keys(pack.counts)) if (k in prev.counts && JSON.stringify(prev.counts[k]) !== JSON.stringify(pack.counts[k])) lines.push(`- Count ${k}: ${JSON.stringify(prev.counts[k])} → ${JSON.stringify(pack.counts[k])}`);
  }
  lines.push('');
  return lines.join('\n');
}
