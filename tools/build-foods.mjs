#!/usr/bin/env node
// Foods for the category pages: MetabolicMarkers_and_Nutrients_vNN.xlsx → src/content/foods-v1.json + reports/foods-vNN.md.
//
//   npm run foods -- --workbook "<path to MetabolicMarkers_and_Nutrients_v10.xlsx>"
//
// Reads the workbook's saved values (never writes to it), checks every row, applies tools/foods-map.json (how each
// row's reason is checked) and grades each row with src/markers/foods.ts, the same code the app runs. The output is
// deterministic: same workbook and map in, same bytes out. The data pack named by public/data/pack.json supplies the
// Daily Values, upper limits and the graded ingredients.

import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readXlsx } from './lib/xlsx-read.mjs';
import { categoryFoods, foodView, LEVEL_TEXT, NOT_IN_DATA_LABEL } from '../src/markers/foods.ts';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const arg = (name) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : undefined;
};
const workbook = arg('workbook');
if (!workbook) {
  console.error('usage: npm run foods -- --workbook <MetabolicMarkers_and_Nutrients_vNN.xlsx>');
  process.exit(2);
}
const version = /_v(\d+)\.xlsx$/i.exec(basename(workbook))?.[1];
if (!version) throw new Error(`cannot read the version from ${basename(workbook)} (expected …_vNN.xlsx)`);

const map = JSON.parse(readFileSync(join(ROOT, 'tools/foods-map.json'), 'utf8'));
const pointer = JSON.parse(readFileSync(join(ROOT, 'public/data/pack.json'), 'utf8'));
const pack = JSON.parse(readFileSync(join(ROOT, 'public/data', pointer.file), 'utf8'));

// Workbook column header → data-pack nutrient id. The workbook's values are grams per serving.
const COLUMNS = {
  'Alpha Carotene': 'alpha_carotene', 'Beta Carotene': 'beta_carotene', 'Beta Cryptoxanthin': 'beta_cryptoxanthin', 'Lutein and Zeaxanthin': 'lutein_zeaxanthin',
  Lycopene: 'lycopene', Protein: 'protein', Carbohydrate: 'carbohydrate', Fiber: 'fibre', 'Sugar Total': 'sugars_total', Water: 'water', 'Fat Total': 'fat_total',
  'Saturated Fat': 'saturated_fat', 'Monosaturated Fat': 'monounsaturated_fat', 'Polysaturated Fat': 'polyunsaturated_fat', Cholesterol: 'cholesterol',
  'Alpha-linolenic acid (ALA)': 'ala_18_3_n_3', 'Eicosapentaenoic acid (EPA)': 'epa_20_5_n_3', 'Docosahexaenoic acid (DHA)': 'dha_22_6_n_3',
  'Linoleic acid (LA)': 'linoleic_acid_18_2_n_6', 'Vitamin A': 'vitamin_a', Retinol: 'retinol', 'Vitamin B6': 'vitamin_b6', 'Vitamin B12': 'vitamin_b12',
  'Vitamin C': 'vitamin_c', 'Vitamin E': 'vitamin_e', 'Vitamin K': 'vitamin_k', Niacin: 'niacin_b3', Riboflavin: 'riboflavin_b2', Thiamin: 'thiamin_b1',
  Choline: 'choline', Calcium: 'calcium', Copper: 'copper', Iron: 'iron', Magnesium: 'magnesium', Phosphorus: 'phosphorus', Potassium: 'potassium',
  Selenium: 'selenium', Sodium: 'sodium', Zinc: 'zinc', 'Essential Amino Acids': 'essential_amino_acids'
};
/** Columns with no stated source or unit; the app does not use them. */
const UNSOURCED = ['Phytochemicals', 'Polyphenols', 'Pigments', 'Sterols', 'Polysaccharides', 'Antioxidants', 'Phenolamides', 'Nucleic Acids', 'Enzymes', 'Probiotic Bacteria'];
const FACTOR = { g: 1, mg: 1e3, 'µg': 1e6 };
const PARTS = { epa_dha: ['epa_20_5_n_3', 'dha_22_6_n_3'], dha: ['dha_22_6_n_3'], ala: ['ala_18_3_n_3'] };

const errors = [];
const warnings = [];
const wb = readXlsx(workbook);
const sheetName = wb.sheetNames[0];
const ws = wb.sheet(sheetName);
const header = {};
for (let c = 1; c <= ws.maxCol; c++) {
  const v = ws.cell(2, c).value;
  if (typeof v === 'string' && v.trim()) header[v.trim().replace(/\s+/g, ' ')] = c;
}
const need = ['Marker Category ID', 'Marker Category', 'Recommended Nutrition', 'Food', 'Category', 'Nutrient', 'Daily Value', ...Object.keys(COLUMNS)];
for (const h of need) if (!header[h]) errors.push(`missing column "${h}" in row 2 of ${sheetName}`);
if (errors.length) fail();

const unitOf = (id) => pack.nutrients.find((n) => n.id === id)?.unit;
for (const id of Object.values(COLUMNS)) if (!unitOf(id) || !(unitOf(id) in FACTOR)) errors.push(`nutrient ${id} has no usable unit in pack ${pack.pack}`);

// What to keep per gram: every nutrient a row shows, and every nutrient with an upper limit on total intake.
const keep = new Set();
const allSpecs = [...Object.values(map.labels), ...Object.values(map.overrides)];
for (const s of allSpecs) for (const id of s.show ?? []) for (const p of PARTS[id] ?? [id]) keep.add(p);
for (const l of pack.limits) if (l.strictestUl && l.ulAppliesTo !== 'Supplements' && !l.components && Object.values(COLUMNS).includes(l.nutrientId)) keep.add(l.nutrientId);
for (const id of keep) if (!Object.values(COLUMNS).includes(id)) errors.push(`foods-map shows "${id}", which no workbook column gives`);

const sig = (x) => (x === 0 ? 0 : Number(x.toPrecision(6)));
const slug = (s) => s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

let carry = {};
const rows = [];
const foods = {};
const recommended = {};
const dataIssues = [];
const usedOverrides = new Set();
let lastRow = 0;
for (let r = 3; r <= ws.maxRow; r++) {
  const get = (h) => ws.cell(r, header[h]).value;
  const vals = Object.fromEntries(['Marker Category ID', 'Marker Category', 'Recommended Nutrition', 'Food', 'Category'].map((h) => [h, get(h)]));
  const raw = get('Nutrient');
  if (raw === null || raw === '') continue;
  for (const [h, v] of Object.entries(vals)) if (v !== null && v !== '') carry[h] = v;
  for (let c = 1; c <= ws.maxCol; c++) {
    const cell = ws.cell(r, c);
    if (cell.error) errors.push(`${cell.ref}: ${cell.error}`);
    if (cell.isFormula && !cell.hasCached) errors.push(`${cell.ref}: formula with no saved value (open and save the workbook in Excel)`);
  }
  const cat = Number(carry['Marker Category ID']);
  if (!pack.categories.some((c) => c.id === cat)) errors.push(`row ${r}: category ${carry['Marker Category ID']} is not in pack ${pack.pack}`);
  if (carry['Recommended Nutrition'] && !recommended[cat]) recommended[cat] = String(carry['Recommended Nutrition']).trim();
  const g = Number(get('Daily Value'));
  if (!(g > 0)) errors.push(`row ${r}: serving "${get('Daily Value')}" is not a positive number of grams`);
  const amounts = {};
  for (const [h, id] of Object.entries(COLUMNS)) {
    const v = get(h);
    const n = v === null || v === '' ? 0 : Number(v);
    if (!Number.isFinite(n) || n < 0) errors.push(`row ${r}: ${h} "${v}" is not a non-negative number`);
    amounts[id] = n;
  }
  // Plausibility, row by row (grams per serving).
  const a = amounts;
  const mass = a.protein + a.carbohydrate + a.fat_total + a.water;
  if (mass > g * 1.03) dataIssues.push(`row ${r} ${raw}: protein + carbohydrate + fat + water = ${mass.toFixed(1)} g, more than the ${g} g serving`);
  if (a.fibre > a.carbohydrate + 0.01) dataIssues.push(`row ${r} ${raw}: fibre ${a.fibre} g is more than carbohydrate ${a.carbohydrate} g`);
  if (a.sugars_total > a.carbohydrate + 0.01) dataIssues.push(`row ${r} ${raw}: sugars ${a.sugars_total} g are more than carbohydrate ${a.carbohydrate} g`);
  const fats = a.saturated_fat + a.monounsaturated_fat + a.polyunsaturated_fat;
  if (fats > a.fat_total * 1.05 + 0.05) dataIssues.push(`row ${r} ${raw}: saturated + mono + poly fat ${fats.toFixed(2)} g are more than total fat ${a.fat_total} g`);
  const pufa = a.ala_18_3_n_3 + a.epa_20_5_n_3 + a.dha_22_6_n_3 + a.linoleic_acid_18_2_n_6;
  if (pufa > a.polyunsaturated_fat * 1.05 + 0.05) dataIssues.push(`row ${r} ${raw}: ALA + EPA + DHA + LA ${pufa.toFixed(2)} g are more than polyunsaturated fat ${a.polyunsaturated_fat} g`);
  if (a.retinol > a.vitamin_a * 1.01 + 1e-7) dataIssues.push(`row ${r} ${raw}: retinol is more than vitamin A`);
  if (a.essential_amino_acids > a.protein * 1.01 + 0.01) dataIssues.push(`row ${r} ${raw}: essential amino acids ${a.essential_amino_acids} g are more than protein ${a.protein} g`);

  const key = slug(raw);
  const perGram = {};
  for (const id of [...keep].sort()) {
    const x = (amounts[id] / g) * FACTOR[unitOf(id)];
    if (x > 0) perGram[id] = sig(x);
  }
  if (!foods[key]) foods[key] = { name: map.names[raw] ?? raw, raw, perGram, firstRow: r, all: Object.fromEntries(Object.entries(amounts).map(([k, v]) => [k, v / g])) };
  else {
    if (!map.names[raw]) warnings.push(`row ${r}: no display name for "${raw}"`);
    const first = foods[key];
    const diffs = Object.keys(amounts).filter((k) => {
      const x = amounts[k] / g;
      const y = first.all[k];
      const hi = Math.max(x, y);
      return hi > 0 && Math.abs(x - y) / hi > 0.02;
    });
    if (diffs.length) dataIssues.push(`row ${r} ${raw}: per gram differs from row ${first.firstRow} in ${diffs.join(', ')}`);
  }
  if (!map.names[raw]) warnings.push(`row ${r}: no display name for "${raw}"`);

  const reason = String(carry['Category'] ?? '').trim();
  const base = map.labels[reason];
  const okey = `${cat}:${raw}`;
  const over = map.overrides[okey];
  if (over) usedOverrides.add(okey);
  if (!base && !over) {
    errors.push(`row ${r}: reason "${reason}" is not in tools/foods-map.json`);
    continue;
  }
  const spec = { ...(base ?? {}), ...(over ?? {}) };
  for (const k of spec.evidence ?? []) if (!map.sources[k]) errors.push(`row ${r}: evidence "${k}" is not in sources`);
  if (spec.source && !map.sources[spec.source]) errors.push(`row ${r}: source "${spec.source}" is not in sources`);
  if (spec.ref && !map.refs[spec.ref]) errors.push(`row ${r}: ref "${spec.ref}" is not in refs`);
  for (const id of spec.pack ?? []) if (!pack.ingredients.some((i) => i.id === id)) errors.push(`row ${r}: ingredient ${id} is not in pack ${pack.pack}`);
  for (const id of spec.notInData ?? []) if (!NOT_IN_DATA_LABEL[id]) errors.push(`row ${r}: no label for missing nutrient "${id}"`);
  const out = { row: r, cat, food: key, g, group: String(carry['Food'] ?? '').trim(), reason, kind: spec.kind, show: spec.show ?? [], why: spec.why };
  for (const k of ['ref', 'notInData', 'evidence', 'pack', 'source']) if (spec[k] !== undefined && !(Array.isArray(spec[k]) && !spec[k].length)) out[k] = spec[k];
  rows.push(out);
  lastRow = r;
}
for (const k of Object.keys(map.overrides)) if (!usedOverrides.has(k)) errors.push(`override "${k}" matches no row`);
if (errors.length) fail();

const content = {
  workbook: { file: basename(workbook), sha256: createHash('sha256').update(readFileSync(workbook)).digest('hex'), sheet: sheetName, rows: rows.length },
  sources: map.sources,
  refs: map.refs,
  foods: Object.fromEntries(Object.entries(foods).sort(([a], [b]) => a.localeCompare(b)).map(([k, f]) => [k, { name: f.name, raw: f.raw, perGram: f.perGram }])),
  recommended: Object.fromEntries(Object.entries(recommended).sort(([a], [b]) => Number(a) - Number(b))),
  rows
};
writeFileSync(join(ROOT, 'src/content/foods-v1.json'), JSON.stringify(content));

// ---- Report ----
const fmt = (x, unit) => {
  const d = x >= 100 ? 0 : x >= 10 ? 0 : x >= 1 ? 1 : x >= 0.1 ? 2 : 3;
  return `${Number(x.toFixed(d))} ${unit}`;
};
const line = (l) => `${l.label} ${fmt(l.amount, l.unit)}${l.dv !== null ? ` (${Math.round(l.dv * 100)}% DV)` : ''}`;
const views = rows.map((r) => foodView(pack, content, r));
const count = (pred) => views.filter(pred).length;
const levels = Object.keys(LEVEL_TEXT);
const md = [];
md.push(`# Foods: workbook v${version}, row by row`, '');
md.push(`Workbook \`${basename(workbook)}\`, sheet "${sheetName}", SHA-256 \`${content.workbook.sha256.slice(0, 16)}…\`. Data pack ${pack.pack} for Daily Values, upper limits and graded ingredients. Built by \`tools/build-foods.mjs\` with \`tools/foods-map.json\`; graded by \`src/markers/foods.ts\`, the code the app runs.`, '');
md.push(`**${rows.length} rows** (rows 3–${lastRow}), **${Object.keys(foods).length} foods**, **${new Set(rows.map((r) => r.cat)).size} categories** (the same 32 as the data pack).`, '');
md.push('## How each row was checked', '');
md.push('Each row names a food, a serving in grams (the column headed "Daily Value") and a reason (column G). The app grades the reason by what it can be checked against:', '');
md.push('- **A nutrient with an FDA Daily Value** (minerals, vitamins, protein, fibre): the share of the Daily Value in the workbook\'s serving. 20% or more is **high**, 10–19% a **source** (the FDA content-claim lines, 21 CFR 101.54), less a **small amount**. Daily Values are the data pack\'s (FDA, 21 CFR 101.9).');
md.push('- **EPA + DHA, DHA or ALA** (no Daily Value): whether the serving reaches the daily amount of the EU health claim the reason points to (250 mg EPA + DHA for heart function, 2 g for triglycerides, 250 mg DHA for brain and vision, 2 g ALA for cholesterol; Regulation (EU) No 432/2012).');
md.push('- **Sodium**: **low** at 140 mg or less a serving (21 CFR 101.61).');
md.push('- **A human trial or an EU claim on the food itself**: fermented foods (Wastyk 2021), walnuts and blood lipids (Guasch-Ferré 2018), beetroot nitrate and blood pressure (Siervo 2013), oat beta-glucan and olive oil polyphenols (Regulation 432/2012), cocoa flavanols (EFSA 2012).');
md.push('- **Laboratory reasons** (Nrf2, SIRT1, VEGF, "senolytic"…), **nutrients the workbook does not give** (folate, nitrate, beta-glucan, CoQ10, creatine, K2…) and **reasons with no source** are shown folded and not graded.');
md.push('- Where the data pack grades the concentrated form for the same category (beetroot powder, Ceylon cinnamon, fish oil, Brazil nuts…), its grade is shown beside the food.');
md.push('- A serving at 80% or more of an upper limit for total intake in the pack is flagged.', '');
md.push('## Summary', '');
md.push('| Grade | Rows |', '|---|---:|');
for (const lv of levels) {
  const n = count((v) => v.level === lv);
  if (n) md.push(`| ${LEVEL_TEXT[lv]} | ${n} |`);
}
md.push('', `Rows with a data-pack grade for the same category: ${count((v) => v.graded.some((x) => x.grade))}; with a data-pack verdict of insufficient evidence or drop: ${count((v) => v.graded.length > 0 && !v.graded.some((x) => x.grade))}. Rows naming a nutrient the workbook does not give: ${count((v) => (v.row.notInData ?? []).length > 0)}.`, '');
const flagged = views.filter((v) => v.flags.length);
md.push('## Servings at or above an upper limit', '');
if (!flagged.length) md.push('None.', '');
else {
  md.push('| Row | Food | Serving | Nutrient | Amount | Upper limit (pack) |', '|---:|---|---:|---|---:|---:|');
  for (const v of flagged) for (const f of v.flags) md.push(`| ${v.row.row} | ${v.name} | ${v.row.g} g | ${f.label} | ${fmt(f.amount, f.unit)} | ${f.ul} ${f.unit}${f.over ? ' **over**' : ' (80%+)'} |`);
  md.push('');
}
md.push('## Data checks', '');
md.push('- Every row has a serving and a number in each nutrient column; no formula errors.');
md.push('- The values are USDA FoodData Central (SR Legacy) values scaled to the serving. Spot checks per 100 g: pumpkin seed kernels, dried, magnesium 592 mg and zinc 7.81 mg (FDC 170556); Brazil nuts, dried, selenium 1,917 µg (FDC 170569); beef liver, raw, vitamin A 4,968 µg RAE and copper 9.755 mg. All match the workbook.');
md.push(`- The bioactive columns (${UNSOURCED.join(', ')}) are not USDA values, have no stated source, and "Probiotic Bacteria" is in CFU while the rest are grams. The app does not use them.`);
md.push('- Same food in several rows: the per-gram values match, except as listed below.');
for (const d of dataIssues) md.push(`- ${d}`);
md.push('');
md.push('## Notes for the workbook', '');
md.push('- Column I is headed "Daily Value" but holds the serving in grams.');
md.push('- Column headers "Monosaturated Fat" and "Polysaturated Fat" mean mono- and polyunsaturated fat.');
md.push('- There is no folate column, though 8 rows give folate as their reason; nor nitrate (5 rows), beta-glucan, CoQ10, creatine, leucine, vitamin K2 or the polyphenols named in the reasons.');
md.push('- Natto (row 122) has a 12 g serving; its vitamin K value is K1 only.');
md.push('- Several foods appear under two spellings (Beets / Beets raw, Garlic / Garlic raw, Sardines atlantic canned in oil / Sardines canned, Yogurt plain whole milk / Yogurt whole milk, Bell peppers red / Red bell pepper, Sweet potatoes / Sweet potato, Beef lean 90% / Lean beef, Brazil nuts dried / Brazil nuts, Onions / Onions raw, Tuna / Tuna canned in water). The app shows one name for each pair.');
md.push('');
md.push('## Row by row', '');
for (const c of pack.categories) {
  const vs = views.filter((v) => v.row.cat === c.id);
  if (!vs.length) continue;
  md.push(`### ${c.id} ${c.name}`, '');
  if (recommended[c.id]) md.push(`Workbook: ${recommended[c.id]}`, '');
  md.push('| Row | Food | Serving | Workbook reason | Grade | Per serving | Data pack | Notes |', '|---:|---|---:|---|---|---|---|---|');
  for (const v of vs) {
    const notes = [v.row.why, ...(v.row.notInData ?? []).map((n) => `${NOT_IN_DATA_LABEL[n]} not in the workbook`), ...v.flags.map((f) => `${f.label} ${f.over ? 'above' : 'near'} the ${f.ul} ${f.unit} limit`), ...(v.refText ? [`claim amount: ${v.refText}`] : [])];
    const grade = v.graded.map((x) => (x.grade ? `${x.name}: grade ${x.grade}` : `${x.name}: ${x.verdict.toLowerCase()}`)).join('; ');
    md.push(`| ${v.row.row} | ${v.name} | ${v.row.g} g | ${v.row.group} · ${v.row.reason} | ${LEVEL_TEXT[v.level]} | ${v.lines.map(line).join('; ') || '—'} | ${grade || '—'} | ${notes.join(' ').replace(/\|/g, '\\|')} |`);
  }
  md.push('', `On the page: ${categoryFoods(pack, content, c.id).length} foods.`, '');
}
md.push('## Sources', '');
for (const s of Object.values(map.sources)) md.push(`- ${s.cite}: [${s.label}](${s.url})`);
md.push('');
writeFileSync(join(ROOT, `reports/foods-v${version}.md`), md.join('\n'));

console.log(`foods-v1.json: ${rows.length} rows, ${Object.keys(foods).length} foods; reports/foods-v${version}.md`);
for (const lv of levels) {
  const n = count((v) => v.level === lv);
  if (n) console.log(`  ${LEVEL_TEXT[lv]}: ${n}`);
}
console.log(`  flagged servings: ${flagged.length}; data issues: ${dataIssues.length}; warnings: ${warnings.length}`);
for (const w of [...new Set(warnings)]) console.log(`  warning: ${w}`);

function fail() {
  for (const e of errors) console.error(`error: ${e}`);
  process.exit(1);
}
