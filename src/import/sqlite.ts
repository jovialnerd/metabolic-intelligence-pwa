/**
 * A small read-only reader for SQLite database files (format: https://www.sqlite.org/fileformat2.html).
 * It walks the table B-trees page by page, so a database of hundreds of MB is never held in memory when its
 * pages come from a file (the browser's private file storage, or Node). It reads ordinary rowid tables only:
 * enough for Health Connect's export (src/import/sources/hc-export.ts), which is all this app needs it for.
 * No SQL, no indexes, no writing.
 */

export type SqlValue = null | number | string | Uint8Array;

/** Random access to the file's bytes. `read` must return exactly `length` bytes. */
export interface ByteFile {
  size: number;
  read(offset: number, length: number): Uint8Array;
}

export function memoryFile(bytes: Uint8Array): ByteFile {
  return {
    size: bytes.length,
    read(offset, length) {
      if (offset < 0 || offset + length > bytes.length) throw new DamagedDatabase('a page lies past the end of the file');
      return bytes.subarray(offset, offset + length);
    }
  };
}

export class DamagedDatabase extends Error {
  constructor(what: string) {
    super(`The database is damaged or incomplete (${what}).`);
    this.name = 'DamagedDatabase';
  }
}

export interface TableInfo {
  name: string;
  root: number;
  columns: string[];
  /** Index of the INTEGER PRIMARY KEY column, which the file stores as the rowid, or -1. */
  rowidColumn: number;
}

const MAGIC = 'SQLite format 3\u0000';
const LEAF_TABLE = 0x0d;
const INTERIOR_TABLE = 0x05;

const utf8 = new TextDecoder('utf-8');

/** A varint at `p`: its value and the offset after it. Values above 2^53 lose precision (not used here). */
function varint(b: Uint8Array, p: number): [number, number] {
  let v = 0;
  for (let i = 0; i < 8; i++) {
    const x = b[p + i]!;
    v = v * 128 + (x & 0x7f);
    if (x < 0x80) return [v, p + i + 1];
  }
  return [v * 256 + b[p + 8]!, p + 9];
}

/** A big-endian signed integer of `n` bytes (two's complement). Exact up to 2^53, as Health Connect's values are. */
function int(b: Uint8Array, p: number, n: number): number {
  let u = 0;
  for (let i = 0; i < n; i++) u = u * 256 + b[p + i]!;
  return b[p]! & 0x80 ? u - 2 ** (8 * n) : u;
}

/** Unsigned big-endian integer (page numbers, counts). */
function uint(b: Uint8Array, p: number, n: number): number {
  let u = 0;
  for (let i = 0; i < n; i++) u = u * 256 + b[p + i]!;
  return u;
}

function contentSize(t: number): number {
  if (t >= 12) return (t - (t % 2 === 0 ? 12 : 13)) / 2;
  return [0, 1, 2, 3, 4, 6, 8, 8, 0, 0, 0, 0][t]!;
}

function value(b: Uint8Array, p: number, t: number): SqlValue {
  switch (t) {
    case 0:
      return null;
    case 1:
    case 2:
    case 3:
    case 4:
      return int(b, p, t);
    case 5:
      return int(b, p, 6);
    case 6:
      return int(b, p, 8);
    case 7:
      return new DataView(b.buffer, b.byteOffset + p, 8).getFloat64(0, false);
    case 8:
      return 0;
    case 9:
      return 1;
    default:
      if (t < 12) throw new DamagedDatabase(`unknown serial type ${t}`);
      return t % 2 === 0 ? b.slice(p, p + (t - 12) / 2) : utf8.decode(b.subarray(p, p + (t - 13) / 2));
  }
}

/** Splits a CREATE TABLE body at top-level commas (outside brackets and quotes). */
function splitTop(s: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let quote: string | null = null;
  let cur = '';
  for (const ch of s) {
    if (quote) {
      cur += ch;
      if (ch === quote) quote = null;
    } else if (ch === '"' || ch === "'" || ch === '`' || ch === '[') {
      quote = ch === '[' ? ']' : ch;
      cur += ch;
    } else if (ch === '(') {
      depth++;
      cur += ch;
    } else if (ch === ')') {
      depth--;
      cur += ch;
    } else if (ch === ',' && depth === 0) {
      out.push(cur.trim());
      cur = '';
    } else cur += ch;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

const CONSTRAINT = /^(constraint|primary|unique|check|foreign)\b/i;

function unquote(name: string): string {
  const m = /^(["`[])(.*)["`\]]$/s.exec(name);
  return m ? m[2]! : name;
}

/** Column names of a CREATE TABLE statement, and which one is the rowid's alias. */
export function columnsOf(sql: string): { columns: string[]; rowidColumn: number } {
  const open = sql.indexOf('(');
  const close = sql.lastIndexOf(')');
  if (open < 0 || close < open) throw new DamagedDatabase('a table definition could not be read');
  if (/\)\s*(.*\bwithout\s+rowid\b)/i.test(sql.slice(close))) throw new Error('WITHOUT ROWID tables are not read.');
  const columns: string[] = [];
  let rowidColumn = -1;
  let tablePk: string | null = null;
  for (const part of splitTop(sql.slice(open + 1, close))) {
    if (CONSTRAINT.test(part)) {
      const pk = /^(?:constraint\s+\S+\s+)?primary\s+key\s*\(\s*([^,)]+?)\s*\)/i.exec(part);
      if (pk) tablePk = unquote(pk[1]!.replace(/\s+(asc|desc)$/i, ''));
      continue;
    }
    const m = /^("[^"]*"|`[^`]*`|\[[^\]]*\]|\S+)\s*(.*)$/s.exec(part);
    if (!m) continue;
    const name = unquote(m[1]!);
    const rest = m[2]!;
    // A VIRTUAL generated column (the default for "AS (…)") is not stored in the row, so it takes no place in the
    // record (https://www.sqlite.org/gencol.html). Health Connect's tables have them in the middle of the list.
    if (/\b(?:generated\s+always\s+)?as\s*\(/i.test(rest) && !/\)\s*stored\b/i.test(rest)) continue;
    // A column declared exactly "INTEGER PRIMARY KEY" is the rowid (https://www.sqlite.org/lang_createtable.html#rowid).
    if (/^integer\s+primary\s+key\b/i.test(rest) && !/^integer\s+primary\s+key\s+desc\b/i.test(rest)) rowidColumn = columns.length;
    columns.push(name);
  }
  if (rowidColumn < 0 && tablePk) {
    const i = columns.indexOf(tablePk);
    const decl = splitTop(sql.slice(open + 1, close)).find((p) => unquote(/^(\S+)/.exec(p)?.[1] ?? '') === tablePk) ?? '';
    if (i >= 0 && /^\S+\s+integer\b/i.test(decl)) rowidColumn = i;
  }
  return { columns, rowidColumn };
}

export class SqliteFile {
  readonly pageSize: number;
  readonly usable: number;
  readonly pageCount: number;
  private schema: Map<string, TableInfo> | null = null;

  constructor(private readonly file: ByteFile) {
    if (file.size < 100) throw new DamagedDatabase('the file is too short');
    const h = file.read(0, 100);
    if (utf8.decode(h.subarray(0, 16)) !== MAGIC) throw new Error('This is not a SQLite database.');
    const ps = (h[16]! << 8) | h[17]!;
    this.pageSize = ps === 1 ? 65536 : ps;
    if (this.pageSize < 512 || (this.pageSize & (this.pageSize - 1)) !== 0) throw new DamagedDatabase('the page size is invalid');
    this.usable = this.pageSize - h[20]!;
    const enc = uint(h, 56, 4);
    if (enc !== 0 && enc !== 1) throw new Error('Only UTF-8 databases are read.');
    this.pageCount = Math.floor(file.size / this.pageSize);
  }

  private page(n: number): Uint8Array {
    if (!Number.isInteger(n) || n < 1 || n > this.pageCount) throw new DamagedDatabase(`page ${n} does not exist`);
    return this.file.read((n - 1) * this.pageSize, this.pageSize);
  }

  /** The payload of a leaf cell, overflow pages joined. */
  private payload(page: Uint8Array, p: number, size: number): Uint8Array {
    const U = this.usable;
    const X = U - 35;
    if (size <= X) return page.subarray(p, p + size);
    const M = Math.floor(((U - 12) * 32) / 255) - 23;
    const K = M + ((size - M) % (U - 4));
    const local = K <= X ? K : M;
    const out = new Uint8Array(size);
    out.set(page.subarray(p, p + local), 0);
    let at = local;
    let next = uint(page, p + local, 4);
    let hops = 0;
    while (at < size) {
      if (next === 0 || ++hops > this.pageCount) throw new DamagedDatabase('an overflow chain is broken');
      const o = this.page(next);
      const n = Math.min(U - 4, size - at);
      out.set(o.subarray(4, 4 + n), at);
      at += n;
      next = uint(o, 0, 4);
    }
    return out;
  }

  /**
   * Calls `fn` for every row of the table rooted at `root`, in rowid order. `row` holds the record's values
   * (fewer than the columns for rows written before a column was added); it is reused between calls.
   */
  scanRoot(root: number, fn: (rowid: number, row: SqlValue[]) => void): number {
    const row: SqlValue[] = [];
    let rows = 0;
    let visited = 0;
    const stack: number[] = [root];
    while (stack.length) {
      const n = stack.pop()!;
      if (++visited > this.pageCount) throw new DamagedDatabase('a table refers to itself');
      const b = this.page(n);
      const h = n === 1 ? 100 : 0;
      const type = b[h]!;
      const cells = (b[h + 3]! << 8) | b[h + 4]!;
      if (type === INTERIOR_TABLE) {
        const right = uint(b, h + 8, 4);
        // Children go on the stack right to left, so the leftmost (smallest rowids) is read first.
        stack.push(right);
        for (let i = cells - 1; i >= 0; i--) {
          const cp = (b[h + 12 + 2 * i]! << 8) | b[h + 13 + 2 * i]!;
          stack.push(uint(b, cp, 4));
        }
      } else if (type === LEAF_TABLE) {
        for (let i = 0; i < cells; i++) {
          const cp = (b[h + 8 + 2 * i]! << 8) | b[h + 9 + 2 * i]!;
          const [size, p1] = varint(b, cp);
          const [rowid, p2] = varint(b, p1);
          const rec = this.payload(b, p2, size);
          const [hdr, q0] = varint(rec, 0);
          let q = q0;
          let at = hdr;
          row.length = 0;
          while (q < hdr) {
            const [t, nq] = varint(rec, q);
            q = nq;
            const len = contentSize(t);
            if (at + len > rec.length) throw new DamagedDatabase('a record runs past its end');
            row.push(value(rec, at, t));
            at += len;
          }
          rows++;
          fn(rowid, row);
        }
      } else throw new DamagedDatabase(`page ${n} is not a table page`);
    }
    return rows;
  }

  /** The tables in the file, by name. */
  tables(): Map<string, TableInfo> {
    if (this.schema) return this.schema;
    const out = new Map<string, TableInfo>();
    this.scanRoot(1, (_id, r) => {
      const [type, name, , root, sql] = r;
      if (type !== 'table' || typeof name !== 'string' || typeof root !== 'number' || typeof sql !== 'string' || root < 1) return;
      try {
        const { columns, rowidColumn } = columnsOf(sql);
        out.set(name, { name, root, columns, rowidColumn });
      } catch {
        // WITHOUT ROWID or virtual tables: not read.
      }
    });
    this.schema = out;
    return out;
  }

  /**
   * Calls `fn` for every row of a table with the asked-for columns, by name, in rowid order. A column the
   * table lacks reads as null; the INTEGER PRIMARY KEY column reads as the rowid.
   */
  scan(table: string, columns: readonly string[], fn: (row: SqlValue[]) => void): number {
    const t = this.tables().get(table);
    if (!t) return 0;
    const idx = columns.map((c) => t.columns.indexOf(c));
    const out: SqlValue[] = new Array(columns.length).fill(null);
    return this.scanRoot(t.root, (rowid, r) => {
      for (let i = 0; i < idx.length; i++) {
        const k = idx[i]!;
        out[i] = k < 0 ? null : k === t.rowidColumn ? rowid : (r[k] ?? null);
      }
      fn(out);
    });
  }

  has(table: string): boolean {
    return this.tables().has(table);
  }
}
