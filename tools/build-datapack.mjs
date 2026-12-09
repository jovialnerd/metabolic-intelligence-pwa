#!/usr/bin/env node
// Data-pack converter: MetabolicMarkers_and_SuperFoodsSupplements_vNN.xlsx
// → public/data/datapack-vNN.json + public/data/pack.json + reports/datapack-vNN.md
//
//   npm run datapack -- --workbook "C:\path\to\MetabolicMarkers_and_SuperFoodsSupplements_v08.xlsx"
//
// It reads cached values (what Excel last calculated), never writes to the
// workbook, checks consistency and stops on any error. It does not re-judge
// evidence: verdicts, grades and doses come from the workbook as they are.
// See the mi-datapack-release skill for the full procedure.

import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import Ajv from 'ajv/dist/2020.js';
import { readXlsx, colToNum, numToCol } from './lib/xlsx-read.mjs';

const ROOT = resolve(import.meta.dirname, '..');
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
  console.error('Usage: npm run datapack -- --workbook <path to MetabolicMarkers_and_SuperFoodsSupplements_vNN.xlsx> [--pack vNN]');
  process.exit(2);
}
const workbookPath = resolve(String(args.workbook));
const packVersion = String(args.pack ?? /_(v\d+)\.xlsx$/i.exec(workbookPath)?.[1] ?? '').toLowerCase();
if (!/^v\d+$/.test(packVersion)) {
  console.error('Could not tell the pack version from the file name; pass --pack vNN.');
  process.exit(2);
}

const errors = [];
const warnings = [];
const err = (m) => errors.push(m);
const warn = (m) => warnings.push(m);
let counts = null;
let parityCount = 0;
let maxDev = 0;
let pack = null;

// ---------- workbook ----------
const wb = readXlsx(workbookPath);
const workbookSha = createHash('sha256').update(readFileSync(workbookPath)).digest('hex');

const EXPECTED_SHEETS = ['README', 'Metabolic Markers & Nutrients', 'Marker Categories', 'Ingredient Master', 'Evidence Ledger', 'Composition per g', 'Stack Totals & Limits', 'Research Watch-list', 'Change Log', 'Sources'];
for (const s of EXPECTED_SHEETS) if (!wb.sheetNames.includes(s)) err(`Sheet missing or renamed: "${s}"`);
if (errors.length) finish();

// Every formula must carry a value Excel calculated; errors stop the build.
for (const name of wb.sheetNames) {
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

/** Maps header names on `headerRow` to columns. A spec matches exactly, by prefix ({prefix}) or by regex. */
function headers(sheet, headerRow, specs) {
  const found = new Map();
  for (let c = 1; c <= sheet.maxCol; c++) {
    const h = str(sheet.cell(headerRow, c).value);
    if (h) found.set(c, h);
  }
  const cols = {};
  for (const [key, spec] of Object.entries(specs)) {
    const match = [...found.entries()].filter(([, h]) => (spec instanceof RegExp ? spec.test(h) : typeof spec === 'object' ? h.startsWith(spec.prefix) : h === spec));
    if (match.length === 0) err(`${sheet.name}: header not found: ${spec instanceof RegExp ? spec : typeof spec === 'object' ? `"${spec.prefix}…"` : `"${spec}"`}`);
    else cols[key] = match[0][0];
  }
  return { cols, all: found };
}

function rowsOf(sheet, firstRow, isRow) {
  const out = [];
  for (let r = firstRow; r <= sheet.maxRow; r++) if (isRow(r)) out.push(r);
  return out;
}

/** Splits on ';' that are not inside brackets. */
function splitTop(text) {
  const out = [];
  let depth = 0;
  let cur = '';
  for (const ch of text) {
    if (ch === '(' || ch === '[') depth++;
    if (ch === ')' || ch === ']') depth = Math.max(0, depth - 1);
    if (ch === ';' && depth === 0) {
      out.push(cur.trim());
      cur = '';
    } else cur += ch;
  }
  out.push(cur.trim());
  return out.filter(Boolean);
}

const slug = (s) => s.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');

// ---------- README ----------
const readme = wb.sheet('README');
const meta = { title: str(readme.cell(1, 1).value), summary: str(readme.cell(2, 1).value) };

// ---------- Composition per g → nutrients + composition ----------
const comp = wb.sheet('Composition per g');
const compHead = headers(comp, 4, { id: 'ID', name: 'Ingredient', source: 'Data source / confidence' });
const nutrients = [];
let group = null;
for (let c = compHead.cols.source + 1; c <= comp.maxCol; c++) {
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

const compRows = rowsOf(comp, 5, (r) => /^I\d+$/.test(str(comp.cell(r, compHead.cols.id).value) ?? ''));
const composition = {};
const compSource = {};
for (const r of compRows) {
  const id = str(comp.cell(r, compHead.cols.id).value);
  if (composition[id]) err(`Composition per g: duplicate ID ${id}`);
  composition[id] = {};
  compSource[id] = str(comp.cell(r, compHead.cols.source).value);
  for (const n of nutrients) {
    const raw = comp.cell(r, n.col).value;
    if (raw === null || raw === '') continue;
    const v = num(raw);
    if (v === null) err(`Composition per g!${numToCol(n.col)}${r}: "${raw}" is not a number`);
    else if (v < 0) err(`Composition per g!${numToCol(n.col)}${r}: negative value ${v}`);
    else if (v !== 0) composition[id][n.id] = v;
  }
}

// ---------- Ingredient Master ----------
const im = wb.sheet('Ingredient Master');
const doseHeaders = [...headers(im, 4, {}).all.entries()]
  .map(([c, h]) => [c, /^v(\d+) dose \(g\/day\)$/.exec(h)])
  .filter(([, m]) => m)
  .sort((a, b) => Number(b[1][1]) - Number(a[1][1]));
if (!doseHeaders.length) err('Ingredient Master: no "vNN dose (g/day)" column');
const doseCol = doseHeaders[0]?.[0];
const imHead = headers(im, 4, {
  id: 'ID', name: 'Ingredient', v04Names: 'v04 name(s)', verdict: 'Verdict', grade: 'Best evidence grade',
  cls: 'Ingredient class', role: { prefix: 'Strongest supported role' }, doseBasis: 'Dose basis / specification',
  timing: 'Timing', safety: 'Safety flags', interactions: 'Interactions', monitor: 'Monitor', sources: 'Sources',
  qualifying: { prefix: 'Qualifying sources' }, evidenceSummary: { prefix: '2024–26 evidence summary' },
  nsf: 'NSF Certified for Sport status', nsfProducts: { prefix: 'NSF example product' }, nsfLink: 'NSF verification link',
  coreGated: 'Core stack, NSF gate (1/0)', fullGated: 'Full stack, NSF gate (1/0)',
  core: 'Core stack, no NSF gate (1/0)', full: 'Full stack, no NSF gate (1/0)'
});
const VERDICTS = ['Keep', 'Keep, fix dose', 'Conditional', 'Insufficient evidence', 'Drop'];
const GRADES = ['A', 'B', 'C', 'D'];
const NSF = ['Yes', 'Exempt (food)', 'Partial', 'Not found', 'Not checked'];
const imRows = rowsOf(im, 5, (r) => /^I\d+$/.test(str(im.cell(r, imHead.cols.id).value) ?? ''));
const ingredients = [];
const idByName = new Map();
for (const r of imRows) {
  const g = (k) => im.cell(r, imHead.cols[k]).value;
  const id = str(g('id'));
  const name = str(g('name'));
  const verdict = str(g('verdict'));
  const grade = str(g('grade'));
  const nsf = str(g('nsf'));
  if (idByName.has(name)) err(`Ingredient Master: duplicate name "${name}"`);
  if (ingredients.some((i) => i.id === id)) err(`Ingredient Master: duplicate ID ${id}`);
  idByName.set(name, id);
  if (!VERDICTS.includes(verdict)) err(`Ingredient Master row ${r} (${name}): unknown verdict "${verdict}"`);
  if (!GRADES.includes(grade)) err(`Ingredient Master row ${r} (${name}): unknown grade "${grade}"`);
  if (!NSF.includes(nsf)) err(`Ingredient Master row ${r} (${name}): unknown NSF status "${nsf}"`);
  const dose = num(im.cell(r, doseCol).value);
  if (dose !== null && dose < 0) err(`Ingredient Master row ${r} (${name}): negative dose`);
  const flag = (k) => num(g(k)) === 1;
  const stack = { coreGated: flag('coreGated'), fullGated: flag('fullGated'), core: flag('core'), full: flag('full') };
  // Recompute the flags from verdict and NSF status, exactly as the workbook's formulas do.
  const inCore = verdict === 'Keep' || verdict === 'Keep, fix dose';
  const inFull = inCore || verdict === 'Conditional';
  const passes = nsf === 'Yes' || nsf === 'Exempt (food)';
  const expected = { coreGated: inCore && passes, fullGated: inFull && passes, core: inCore, full: inFull };
  for (const k of Object.keys(expected)) if (expected[k] !== stack[k]) err(`Ingredient Master row ${r} (${name}): ${k} flag is ${stack[k]} but verdict "${verdict}" and NSF "${nsf}" give ${expected[k]}`);
  if (stack.full && dose === null) err(`Ingredient Master row ${r} (${name}): in a stack but has no dose`);
  if (!composition[id]) err(`Ingredient Master row ${r} (${name}): no row in Composition per g`);
  ingredients.push({
    id, name, v04Names: str(g('v04Names')), verdict, grade, class: str(g('cls')), role: str(g('role')),
    doseG: dose, doseBasis: str(g('doseBasis')), timing: str(g('timing')), safety: str(g('safety')),
    interactions: str(g('interactions')), monitor: str(g('monitor')), sources: str(g('sources')),
    qualifyingSources: num(g('qualifying')), evidenceSummary: str(g('evidenceSummary')),
    nsf, nsfProducts: str(g('nsfProducts')), nsfLink: str(g('nsfLink')),
    compositionSource: compSource[id] ?? null, stack
  });
}
for (const id of Object.keys(composition)) if (!ingredients.some((i) => i.id === id)) err(`Composition per g: ${id} is not in Ingredient Master`);
const resolveName = (name, where) => {
  const id = idByName.get(name);
  if (!id) err(`${where}: ingredient "${name}" is not in Ingredient Master`);
  return id ?? null;
};

// ---------- Marker Categories ----------
const mc = wb.sheet('Marker Categories');
const mcHead = headers(mc, 4, {
  id: 'Cat. ID', name: 'Marker category', v04Name: 'v04 name', panel: 'Panel', status: 'Status', definition: 'Definition',
  markers: { prefix: 'Specific markers' }, bestTier: 'Best tier', bestGrade: 'Best evidence grade',
  recommended: { prefix: 'Recommended nutrition' }, changes: { prefix: 'Key changes vs' }
});
const TIERS = ['R', 'S', 'F', 'X'];
const categories = rowsOf(mc, 5, (r) => num(mc.cell(r, mcHead.cols.id).value) !== null).map((r) => {
  const g = (k) => mc.cell(r, mcHead.cols[k]).value;
  const markers = splitTop(str(g('markers')) ?? '').map((s) => {
    const m = /^(.*?)\s*\[([RSFX](?:\/[RSFX])*)\]\s*(?:\((.*)\))?\s*$/.exec(s);
    if (!m) {
      warn(`Marker Categories row ${r}: marker without a tier: "${s}"`);
      return { name: s, tier: null };
    }
    const tiers = m[2].split('/');
    return { name: m[1], tier: tiers[0], ...(tiers.length > 1 ? { altTiers: tiers.slice(1) } : {}), ...(m[3] ? { note: m[3] } : {}) };
  });
  const bestTier = str(g('bestTier'));
  if (bestTier && !TIERS.includes(bestTier)) err(`Marker Categories row ${r}: unknown best tier "${bestTier}"`);
  return {
    id: num(g('id')), name: str(g('name')), v04Name: str(g('v04Name')), panel: str(g('panel')), status: str(g('status')),
    definition: str(g('definition')), markers, bestTier, bestGrade: str(g('bestGrade')), recommended: str(g('recommended')), changes: str(g('changes'))
  };
});
const catIds = new Set();
for (const c of categories) {
  if (catIds.has(c.id)) err(`Marker Categories: duplicate Cat. ID ${c.id}`);
  catIds.add(c.id);
}

// ---------- Metabolic Markers & Nutrients (graded rows) ----------
const mm = wb.sheet('Metabolic Markers & Nutrients');
const mmHead = headers(mm, 4, {
  catId: 'Cat. ID', ingredient: 'Ingredient', grade: 'Evidence grade (this role)', mechanism: { prefix: 'Proposed mechanism' },
  rationale: 'Evidence rationale (this role)', v04Row: 'v04 row', betterOption: { prefix: 'Better-graded NSF-compliant option' }
});
const rows = rowsOf(mm, 5, (r) => num(mm.cell(r, mmHead.cols.catId).value) !== null).map((r) => {
  const g = (k) => mm.cell(r, mmHead.cols[k]).value;
  const categoryId = num(g('catId'));
  const grade = str(g('grade'));
  if (!catIds.has(categoryId)) err(`Metabolic Markers & Nutrients row ${r}: Cat. ID ${categoryId} is not in Marker Categories`);
  if (!GRADES.includes(grade)) err(`Metabolic Markers & Nutrients row ${r}: unknown grade "${grade}"`);
  return {
    categoryId, ingredientId: resolveName(str(g('ingredient')), `Metabolic Markers & Nutrients row ${r}`), grade,
    mechanism: str(g('mechanism')), rationale: str(g('rationale')), v04Row: num(g('v04Row')), betterNsfOption: str(g('betterOption'))
  };
});

// ---------- Evidence Ledger ----------
const L = wb.sheet('Evidence Ledger');
const lHead = headers(L, 4, {
  ingredient: 'Ingredient', citation: 'Citation', year: 'Year', type: 'Type', leadCountry: 'Lead country', countryBasis: 'Country basis',
  funding: 'Funding / COI', finding: 'Finding', link: { prefix: 'Link' }, qualifies: 'Qualifies (Y/N)', note: 'Note'
});
const ledger = rowsOf(L, 5, (r) => str(L.cell(r, lHead.cols.ingredient).value) !== null).map((r) => {
  const g = (k) => L.cell(r, lHead.cols[k]).value;
  const q = str(g('qualifies'));
  if (q !== 'Y' && q !== 'N') err(`Evidence Ledger row ${r}: Qualifies must be Y or N, found "${q}"`);
  const yearRaw = g('year') === null ? null : String(g('year')).trim();
  const ym = /^(\d{4})/.exec(yearRaw ?? '');
  const year = ym ? Number(ym[1]) : null;
  if (q === 'Y' && (year === null || year < 2024 || year > 2026)) warn(`Evidence Ledger row ${r}: qualifies but year is "${yearRaw}"`);
  return {
    ingredientId: resolveName(str(g('ingredient')), `Evidence Ledger row ${r}`), citation: str(g('citation')), year, yearText: yearRaw,
    type: str(g('type')), leadCountry: str(g('leadCountry')), countryBasis: str(g('countryBasis')), funding: str(g('funding')),
    finding: str(g('finding')), link: str(g('link')), qualifies: q === 'Y', note: str(g('note'))
  };
});

// Verdict vs qualifying sources (the ≥5 rule).
const qualifyingBy = new Map();
for (const l of ledger) if (l.qualifies && l.ingredientId) qualifyingBy.set(l.ingredientId, (qualifyingBy.get(l.ingredientId) ?? 0) + 1);
for (const i of ingredients) {
  const n = qualifyingBy.get(i.id) ?? 0;
  if (i.qualifyingSources !== null && i.qualifyingSources !== n) err(`${i.name}: Ingredient Master says ${i.qualifyingSources} qualifying sources, the ledger has ${n}`);
  if (['Keep', 'Keep, fix dose', 'Conditional'].includes(i.verdict) && n < 5) err(`${i.name}: verdict "${i.verdict}" with only ${n} qualifying 2024–26 sources (rule: at least 5)`);
  if (i.verdict === 'Insufficient evidence' && n >= 5) warn(`${i.name}: "Insufficient evidence" although the ledger has ${n} qualifying sources (check the reason in the workbook)`);
}

// ---------- Stack Totals & Limits ----------
const st = wb.sheet('Stack Totals & Limits');
const stHead = headers(st, 6, {
  nutrient: 'Nutrient', unit: 'Unit', coreGated: 'Core stack (NSF gate)', fullGated: 'Full stack (NSF gate)', usUl: 'US UL', efsaUl: 'EFSA UL',
  strictestUl: 'Strictest UL', appliesTo: 'UL applies to', dv: 'FDA Daily Value', note: 'Note', source: 'Source',
  core: 'Core stack (no NSF gate)', full: 'Full stack (no NSF gate)', statusCoreGated: 'Status: core (NSF gate) + diet',
  statusFullGated: 'Status: full (NSF gate) + diet', statusCore: 'Status: core (no NSF gate) + diet', statusFull: 'Status: full (no NSF gate) + diet'
});
const imColHeader = (letter) => str(im.cell(4, colToNum(letter)).value);
const limits = [];
const rowIds = new Map();
const componentsOf = {};
const checks = { stackTotals: {}, stackStatus: {} };
for (let r = 7; r <= st.maxRow; r++) {
  const label = str(st.cell(r, stHead.cols.nutrient).value);
  if (!label) break;
  const f = st.cell(r, stHead.cols.coreGated).formula ?? '';
  const ref = /SUMPRODUCT\('Ingredient Master'!\$([A-Z]+)\$/.exec(f)?.[1];
  // A combined row adds other rows of this sheet, e.g. "EPA + DHA combined" = C13+C14.
  const sumOf = /^\s*C\d+(\s*\+\s*C\d+)+\s*$/.test(f) ? [...f.matchAll(/C(\d+)/g)].map((m) => rowIds.get(Number(m[1]))) : null;
  let id = null;
  let components = null;
  if (sumOf) {
    if (sumOf.some((x) => !x)) err(`Stack Totals & Limits row ${r}: "${label}" adds rows that are not nutrients`);
    id = slug(label);
    components = sumOf;
  } else if (ref && ref === numToCol(doseCol)) id = 'product_mass';
  else if (ref) id = byLabel.get((imColHeader(ref) ?? '').replace(/\s\([^()]+\)$/, '').toLowerCase())?.id ?? null;
  id ??= byLabel.get(label.toLowerCase())?.id ?? null;
  if (!id) {
    err(`Stack Totals & Limits row ${r}: cannot tell which nutrient "${label}" is`);
    continue;
  }
  rowIds.set(r, id);
  if (components) componentsOf[id] = components;
  const g = (k) => st.cell(r, stHead.cols[k]).value;
  limits.push({
    nutrientId: id, ...(components ? { components } : {}), label, unit: str(g('unit')), usUl: num(g('usUl')), efsaUl: num(g('efsaUl')), strictestUl: num(g('strictestUl')),
    ulAppliesTo: str(g('appliesTo')), dv: num(g('dv')), note: str(g('note')), source: str(g('source'))
  });
  checks.stackTotals[id] = { coreGated: num(g('coreGated')) ?? 0, fullGated: num(g('fullGated')) ?? 0, core: num(g('core')) ?? 0, full: num(g('full')) ?? 0 };
  checks.stackStatus[id] = { coreGated: str(g('statusCoreGated')), fullGated: str(g('statusFullGated')), core: str(g('statusCore')), full: str(g('statusFull')) };
}

// Stack parity: composition × dose over each stack must equal Excel's totals.
for (const [id, excel] of Object.entries(checks.stackTotals)) {
  for (const k of ['coreGated', 'fullGated', 'core', 'full']) {
    let total = 0;
    for (const i of ingredients) {
      if (!i.stack[k] || i.doseG === null) continue;
      const parts = componentsOf[id] ?? [id];
      total += id === 'product_mass' ? i.doseG : parts.reduce((t, n) => t + (composition[i.id]?.[n] ?? 0), 0) * i.doseG;
    }
    const dev = Math.abs(total - excel[k]);
    const tol = Math.max(1e-9, 1e-6 * Math.abs(excel[k]));
    if (excel[k] !== 0) maxDev = Math.max(maxDev, dev / Math.abs(excel[k]));
    if (dev > tol) err(`Stack parity: ${id} ${k} computed ${total} but Excel has ${excel[k]}`);
    parityCount++;
  }
}

// ---------- Research Watch-list ----------
const wl = wb.sheet('Research Watch-list');
const wlHead = headers(wl, 4, {
  v04Row: 'v04 row', catId: 'Cat. ID', ingredient: 'Ingredient', grade: 'Evidence grade (this role)', v04Role: 'v04 role',
  v04Mechanism: 'v04 mechanism', reason: 'Reason moved', revisitIf: 'Revisit if', betterOption: { prefix: 'Better-graded NSF-compliant option' }
});
const watchlist = rowsOf(wl, 5, (r) => str(wl.cell(r, wlHead.cols.ingredient).value) !== null).map((r) => {
  const g = (k) => wl.cell(r, wlHead.cols[k]).value;
  const name = str(g('ingredient'));
  const ingredientId = idByName.get(name) ?? null;
  if (!ingredientId) warn(`Research Watch-list row ${r}: "${name}" is not in Ingredient Master (kept by name)`);
  return {
    v04Row: num(g('v04Row')), categoryId: num(g('catId')), ingredientId, ingredientName: name, grade: str(g('grade')), v04Role: str(g('v04Role')),
    v04Mechanism: str(g('v04Mechanism')), reason: str(g('reason')), revisitIf: str(g('revisitIf')), betterNsfOption: str(g('betterOption'))
  };
});

// ---------- Change Log and Sources ----------
const cl = wb.sheet('Change Log');
const clHead = headers(cl, 4, { id: 'ID', area: 'Area', change: 'Change', before: 'Before', after: 'After', source: 'Source' });
const notes = rowsOf(cl, 5, (r) => str(cl.cell(r, clHead.cols.id).value) !== null).map((r) => {
  const g = (k) => cl.cell(r, clHead.cols[k]).value;
  return { id: String(clean(g('id'))), area: str(g('area')), change: str(g('change')), before: str(g('before')), after: str(g('after')), source: str(g('source')) };
});
const major = packVersion.replace(/^v0*/, '');
const screened = notes.filter((n) => n.id.startsWith(`${major}.`)).map((n) => /(\d+) screened, (\d+) qualify/.exec(n.after ?? '')).find(Boolean);
const qualifyingTotal = ledger.filter((l) => l.qualifies).length;
if (screened) {
  if (Number(screened[1]) !== ledger.length) warn(`Change Log says ${screened[1]} sources screened; the Evidence Ledger has ${ledger.length} rows`);
  if (Number(screened[2]) !== qualifyingTotal) warn(`Change Log says ${screened[2]} qualify; the Evidence Ledger has ${qualifyingTotal}`);
}

const so = wb.sheet('Sources');
const soHead = headers(so, 4, { id: 'ID', citation: 'Citation', year: 'Year', type: 'Type', usedFor: 'Used for', link: 'Link', status: / status$/ });
const sources = rowsOf(so, 5, (r) => str(so.cell(r, soHead.cols.id).value) !== null).map((r) => {
  const g = (k) => so.cell(r, soHead.cols[k]).value;
  return { id: String(clean(g('id'))), citation: str(g('citation')), year: g('year') === null ? null : String(g('year')).trim(), type: str(g('type')), usedFor: str(g('usedFor')), link: str(g('link')), status: str(g('status')) };
});

// ---------- assemble, validate, write ----------
counts = {
  ingredients: ingredients.length, verdicts: Object.fromEntries(VERDICTS.map((v) => [v, ingredients.filter((i) => i.verdict === v).length])),
  nutrients: nutrients.length, categories: categories.length, rows: rows.length, ledger: ledger.length, ledgerQualifying: qualifyingTotal,
  limits: limits.length, watchlist: watchlist.length, sources: sources.length, notes: notes.length
};
pack = {
  schema: SCHEMA_VERSION,
  pack: packVersion,
  source: { workbook: basename(workbookPath), sha256: workbookSha, title: meta.title, summary: meta.summary },
  counts,
  nutrients: nutrients.map(({ col, ...n }) => n),
  ingredients, composition, categories, rows, ledger, limits, watchlist, sources, notes, checks
};

const schema = JSON.parse(readFileSync(join(ROOT, 'schema/datapack.schema.json'), 'utf8'));
const ajv = new Ajv({ allErrors: true, strict: false });
if (!ajv.validate(schema, pack)) for (const e of ajv.errors.slice(0, 20)) err(`Schema: ${e.instancePath || '/'} ${e.message}`);

finish();

function finish() {
  const reportDir = join(ROOT, 'reports');
  mkdirSync(reportDir, { recursive: true });
  const ok = errors.length === 0 && pack !== null;
  let packFile = null;
  let sha = null;
  if (ok) {
    const json = JSON.stringify(pack);
    sha = createHash('sha256').update(json).digest('hex');
    packFile = `datapack-${packVersion}.json`;
    writeFileSync(join(ROOT, 'public/data', packFile), json);
    writeFileSync(join(ROOT, 'public/data/pack.json'), JSON.stringify({ pack: packVersion, file: packFile, sha256: sha, schema: SCHEMA_VERSION }, null, 2) + '\n');
  }
  writeFileSync(join(reportDir, `datapack-${packVersion}.md`), report(ok, packFile, sha));
  console.log(`${ok ? 'OK' : 'FAILED'}: ${errors.length} errors, ${warnings.length} warnings. Report: reports/datapack-${packVersion}.md`);
  for (const e of errors.slice(0, 30)) console.log('  error:', e);
  if (errors.length > 30) console.log(`  … ${errors.length - 30} more in the report`);
  process.exit(ok ? 0 : 1);
}

function report(ok, packFile, sha) {
  const prevN = Number(packVersion.slice(1)) - 1;
  const prevPath = join(ROOT, 'public/data', `datapack-v${String(prevN).padStart(2, '0')}.json`);
  const lines = [
    `# Data pack ${packVersion}`,
    '',
    `Workbook: \`${basename(workbookPath)}\` (SHA-256 ${workbookSha.slice(0, 16)}…)`,
    '',
    ok ? `Result: **built** \`public/data/${packFile}\` (SHA-256 ${sha.slice(0, 16)}…, schema ${SCHEMA_VERSION})` : '**Result: not built** (errors below)',
    ''
  ];
  if (counts) {
    lines.push('## Counts', '', '| Section | Count |', '|---|---|');
    for (const [k, v] of Object.entries(counts)) lines.push(`| ${k} | ${typeof v === 'object' ? Object.entries(v).map(([a, b]) => `${a} ${b}`).join(' · ') : v} |`);
    lines.push('');
  }
  lines.push('## Checks', '');
  lines.push('- Every formula had a calculated value; no cell showed an error.');
  lines.push(`- Stack parity: ${parityCount} totals (nutrients × core/full × with/without the NSF gate) recomputed from composition × dose; largest relative difference from Excel ${maxDev.toExponential(2)}.`);
  lines.push('- Verdicts against the ≥5 qualifying-sources rule; IDs, names, grades, tiers and NSF statuses; the JSON schema.');
  lines.push('');
  lines.push(`## Errors (${errors.length})`, '', ...(errors.length ? errors.map((e) => `- ${e}`) : ['None.']), '');
  lines.push(`## Warnings (${warnings.length})`, '', ...(warnings.length ? warnings.map((w) => `- ${w}`) : ['None.']), '');
  lines.push('## Changes from the previous pack', '');
  if (!existsSync(prevPath)) lines.push('First data pack: nothing to compare with.');
  else if (ok) {
    const prev = JSON.parse(readFileSync(prevPath, 'utf8'));
    const pMap = new Map(prev.ingredients.map((i) => [i.id, i]));
    const nMap = new Map(pack.ingredients.map((i) => [i.id, i]));
    for (const [id, i] of nMap) if (!pMap.has(id)) lines.push(`- Added ${id} ${i.name}`);
    for (const [id, i] of pMap) if (!nMap.has(id)) lines.push(`- **Removed ${id} ${i.name}**: stack items using it will be flagged in the app`);
    for (const [id, i] of nMap) {
      const p = pMap.get(id);
      if (!p) continue;
      for (const k of ['name', 'verdict', 'grade', 'doseG', 'timing', 'nsf']) if (p[k] !== i[k]) lines.push(`- ${id} ${i.name}: ${k} ${p[k]} → ${i[k]}`);
    }
    for (const k of Object.keys(pack.counts)) if (JSON.stringify(prev.counts[k]) !== JSON.stringify(pack.counts[k])) lines.push(`- Count ${k}: ${JSON.stringify(prev.counts[k])} → ${JSON.stringify(pack.counts[k])}`);
  }
  lines.push('');
  return lines.join('\n');
}
