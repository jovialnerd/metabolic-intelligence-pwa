// Minimal, dependency-light .xlsx reader for the data-pack converter.
// An .xlsx file is a zip of XML parts; this reads cell values, cached
// formula results and formula text, which is all the converter needs.
// It never writes to the workbook.

import { readFileSync } from 'node:fs';
import { unzipSync, strFromU8 } from 'fflate';
import { XMLParser } from 'fast-xml-parser';

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  textNodeName: '#text',
  parseTagValue: false,
  parseAttributeValue: false,
  trimValues: false,
  isArray: (name) => ['sheet', 'Relationship', 'si', 'r', 'row', 'c'].includes(name)
});

/** Decodes numeric character references (&#8211; &#x2013;) left in by the XML parser. */
const decode = (s) =>
  s.replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d))).replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)));

const text = (node) => {
  if (node === undefined || node === null) return '';
  if (typeof node === 'string' || typeof node === 'number') return decode(String(node));
  if (Array.isArray(node)) return node.map(text).join('');
  if (typeof node === 'object') {
    if ('#text' in node) return decode(String(node['#text']));
    return '';
  }
  return '';
};

/** Shared string: plain <t> or rich text runs <r><t>. */
const siText = (si) => (si.t !== undefined ? text(si.t) : (si.r ?? []).map((r) => text(r.t)).join(''));

export function colToNum(col) {
  let n = 0;
  for (const ch of col) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n;
}

export function numToCol(n) {
  let s = '';
  while (n > 0) {
    const m = (n - 1) % 26;
    s = String.fromCharCode(65 + m) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

/**
 * Reads a workbook. Returns { sheetNames, sheet(name) } where sheet(name)
 * gives { name, maxRow, maxCol, cell(row, col) } and each cell is
 * { value, formula, hasCached, error }.
 */
export function readXlsx(path) {
  const files = unzipSync(new Uint8Array(readFileSync(path)));
  const xml = (p) => {
    const f = files[p];
    return f ? parser.parse(strFromU8(f)) : null;
  };
  const wbXml = xml('xl/workbook.xml');
  const rels = xml('xl/_rels/workbook.xml.rels').Relationships.Relationship;
  const relTarget = new Map(rels.map((r) => [r['@_Id'], r['@_Target']]));
  const sst = xml('xl/sharedStrings.xml');
  const strings = sst ? (sst.sst.si ?? []).map(siText) : [];

  const sheets = new Map();
  for (const s of wbXml.workbook.sheets.sheet) {
    let target = relTarget.get(s['@_r:id']);
    target = target.startsWith('/') ? target.slice(1) : `xl/${target}`;
    sheets.set(s['@_name'], target);
  }

  const cache = new Map();
  function sheet(name) {
    if (cache.has(name)) return cache.get(name);
    const target = sheets.get(name);
    if (!target) return null;
    const doc = xml(target).worksheet;
    const cells = new Map();
    let maxRow = 0;
    let maxCol = 0;
    for (const row of doc.sheetData?.row ?? []) {
      for (const c of row.c ?? []) {
        const ref = c['@_r'];
        const m = /^([A-Z]+)(\d+)$/.exec(ref);
        const col = colToNum(m[1]);
        const r = Number(m[2]);
        const t = c['@_t'] ?? 'n';
        const hasF = c.f !== undefined;
        const formula = hasF ? text(c.f) || null : null;
        const hasV = c.v !== undefined || c.is !== undefined;
        let value = null;
        let error = null;
        if (t === 's') value = strings[Number(text(c.v))] ?? null;
        else if (t === 'inlineStr') value = c.is?.t !== undefined ? text(c.is.t) : (c.is?.r ?? []).map((x) => text(x.t)).join('');
        else if (t === 'str') value = text(c.v);
        else if (t === 'b') value = text(c.v) === '1';
        else if (t === 'e') {
          error = text(c.v);
          value = null;
        } else if (hasV) {
          const raw = text(c.v);
          value = raw === '' ? null : Number(raw);
        }
        cells.set(`${r}:${col}`, { value, formula, isFormula: hasF, hasCached: hasV, error, ref });
        if (r > maxRow) maxRow = r;
        if (col > maxCol) maxCol = col;
      }
    }
    const api = {
      name,
      maxRow,
      maxCol,
      cell: (r, col) => cells.get(`${r}:${typeof col === 'string' ? colToNum(col) : col}`) ?? { value: null, formula: null, isFormula: false, hasCached: false, error: null, ref: `${typeof col === 'string' ? col : numToCol(col)}${r}` },
      cells: () => cells.values()
    };
    cache.set(name, api);
    return api;
  }

  return { sheetNames: [...sheets.keys()], sheet };
}
