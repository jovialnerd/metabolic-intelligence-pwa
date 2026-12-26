// Formula text for every cell of a sheet, with Excel's shared formulas expanded.
//
// Excel stores a block of copied formulas once (the "master" cell) and marks the other cells
// as sharing it (<f t="shared" si="N"/> with no text). openpyxl writes every formula in full,
// Excel does not, so a workbook saved in Excel needs this to read the same formulas.
// The lifestyle converter uses it for the formula fingerprint; it never writes to the workbook.

import { readFileSync } from 'node:fs';
import { unzipSync, strFromU8 } from 'fflate';
import { XMLParser } from 'fast-xml-parser';
import { colToNum, numToCol } from './xlsx-read.mjs';

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  textNodeName: '#text',
  parseTagValue: false,
  parseAttributeValue: false,
  trimValues: false,
  isArray: (name) => ['sheet', 'Relationship', 'row', 'c'].includes(name)
});

const decode = (s) => s.replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d))).replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)));
const fText = (f) => (f === undefined || f === null ? '' : typeof f === 'string' ? decode(f) : decode(String(f['#text'] ?? '')));

// A cell reference outside quotes: optional sheet prefix is left alone, the A1 part is matched.
const REF = /(\$?)([A-Z]{1,3})(\$?)(\d+)(?![\d(A-Za-z_])/g;

/** Applies `fn` to every A1 reference outside string literals. */
function mapRefs(formula, fn) {
  let out = '';
  let i = 0;
  while (i < formula.length) {
    const ch = formula[i];
    if (ch === '"') {
      const j = formula.indexOf('"', i + 1);
      const end = j < 0 ? formula.length : j + 1;
      out += formula.slice(i, end);
      i = end;
      continue;
    }
    if (ch === "'") {
      // a quoted sheet name: copy it whole
      let j = i + 1;
      while (j < formula.length && !(formula[j] === "'" && formula[j + 1] !== "'")) j += formula[j] === "'" ? 2 : 1;
      out += formula.slice(i, j + 1);
      i = j + 1;
      continue;
    }
    let j = i;
    while (j < formula.length && formula[j] !== '"' && formula[j] !== "'") j++;
    const chunk = formula.slice(i, j);
    out += chunk.replace(REF, (m, dc, col, dr, row, offset) => {
      const prev = chunk[offset - 1];
      if (prev && /[A-Za-z_]/.test(prev)) return m; // part of a name such as LOG10
      return fn({ colAbs: dc === '$', col: colToNum(col), rowAbs: dr === '$', row: Number(row) });
    });
    i = j;
  }
  return out;
}

/** Moves the relative parts of every reference by (dr, dc), as Excel does when it shares a formula. */
export function shiftFormula(formula, dr, dc) {
  return mapRefs(formula, (r) => `${r.colAbs ? '$' : ''}${numToCol(r.colAbs ? r.col : r.col + dc)}${r.rowAbs ? '$' : ''}${r.rowAbs ? r.row : r.row + dr}`);
}

/** R1C1 form relative to the cell (row, col): the same formula copied down a column reads the same. */
export function toR1C1(formula, row, col) {
  return mapRefs(formula, (r) => `R${r.rowAbs ? r.row : `[${r.row - row}]`}C${r.colAbs ? r.col : `[${r.col - col}]`}`);
}

/** Map of "row:col" → formula text (without the leading "="), shared formulas expanded. */
export function readFormulas(path, sheetName) {
  const files = unzipSync(new Uint8Array(readFileSync(path)));
  const xml = (p) => (files[p] ? parser.parse(strFromU8(files[p])) : null);
  const rels = xml('xl/_rels/workbook.xml.rels').Relationships.Relationship;
  const relTarget = new Map(rels.map((r) => [r['@_Id'], r['@_Target']]));
  const sheet = xml('xl/workbook.xml').workbook.sheets.sheet.find((s) => s['@_name'] === sheetName);
  if (!sheet) return null;
  let target = relTarget.get(sheet['@_r:id']);
  target = target.startsWith('/') ? target.slice(1) : `xl/${target}`;
  const doc = xml(target).worksheet;
  const out = new Map();
  const masters = new Map();
  const pending = [];
  for (const row of doc.sheetData?.row ?? []) {
    for (const c of row.c ?? []) {
      if (c.f === undefined) continue;
      const m = /^([A-Z]+)(\d+)$/.exec(c['@_r']);
      const col = colToNum(m[1]);
      const r = Number(m[2]);
      const f = c.f;
      const isShared = typeof f === 'object' && f['@_t'] === 'shared';
      const txt = fText(f);
      if (isShared && txt) masters.set(f['@_si'], { row: r, col, text: txt });
      if (isShared && !txt) pending.push({ r, col, si: f['@_si'] });
      else out.set(`${r}:${col}`, txt);
    }
  }
  for (const p of pending) {
    const m = masters.get(p.si);
    if (m) out.set(`${p.r}:${p.col}`, shiftFormula(m.text, p.r - m.row, p.col - m.col));
  }
  return out;
}
