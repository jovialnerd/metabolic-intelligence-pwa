import { describe, expect, it } from 'vitest';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { columnsOf, DamagedDatabase, memoryFile, SqliteFile, type SqlValue } from '../../src/import/sqlite';

/** Builds a database file with Node's own SQLite and returns its bytes. */
function build(sql: string, fill?: (db: DatabaseSync) => void, pageSize = 4096): Uint8Array {
  const dir = mkdtempSync(join(tmpdir(), 'mi-sqlite-'));
  const path = join(dir, 'test.db');
  try {
    const db = new DatabaseSync(path);
    db.exec(`PRAGMA page_size = ${pageSize}; PRAGMA journal_mode = DELETE;`);
    db.exec(sql);
    fill?.(db);
    db.close();
    return new Uint8Array(readFileSync(path));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

function rows(f: SqliteFile, table: string, cols: string[]): SqlValue[][] {
  const out: SqlValue[][] = [];
  f.scan(table, cols, (r) => out.push(r.map((v) => (v instanceof Uint8Array ? Uint8Array.from(v) : v))));
  return out;
}

describe('SQLite reader', () => {
  it('reads every storage class, the rowid alias and negative numbers', () => {
    const values: [number, number | null, string | null, Uint8Array | null][] = [
      [0, 0, 'zero', null],
      [1, 1, 'one', new Uint8Array([1, 2, 3])],
      [2, 127, '', new Uint8Array([])],
      [3, -1, 'héllo · 漢字', null],
      [4, 300, null, null],
      [5, -300, 'x', null],
      [6, 70000, 'y', null],
      [7, 2 ** 31, 'z', null],
      [8, -(2 ** 40), 'w', null],
      [9, 1765000000123, 'epoch ms', null],
      [10, null, null, null]
    ];
    const bytes = build('CREATE TABLE t (row_id INTEGER PRIMARY KEY, n INTEGER, s TEXT, b BLOB, r REAL);', (db) => {
      const ins = db.prepare('INSERT INTO t (row_id, n, s, b, r) VALUES (?, ?, ?, ?, ?)');
      for (const [id, n, s, b] of values) ins.run(id, n, s, b, id === 10 ? null : id + 0.25);
    });
    const f = new SqliteFile(memoryFile(bytes));
    const got = rows(f, 't', ['row_id', 'n', 's', 'b', 'r', 'missing']);
    expect(got).toEqual(values.map(([id, n, s, b]) => [id, n, s, b, id === 10 ? null : id + 0.25, null]));
  });

  it('reads tables over many pages in rowid order (interior pages, a small page size)', () => {
    const bytes = build(
      'CREATE TABLE s (parent_key INTEGER, beats_per_minute INTEGER, epoch_millis INTEGER);',
      (db) => {
        db.exec('BEGIN');
        const ins = db.prepare('INSERT INTO s VALUES (?, ?, ?)');
        for (let i = 0; i < 30_000; i++) ins.run(Math.floor(i / 1000), 60 + (i % 100), 1_765_000_000_000 + i * 1000);
        db.exec('COMMIT');
      },
      1024
    );
    const f = new SqliteFile(memoryFile(bytes));
    let n = 0;
    let lastT = 0;
    let sum = 0;
    f.scan('s', ['epoch_millis', 'beats_per_minute'], ([t, bpm]) => {
      expect(t as number).toBeGreaterThan(lastT);
      lastT = t as number;
      sum += bpm as number;
      n++;
    });
    expect(n).toBe(30_000);
    expect(sum).toBe(30_000 * 60 + 300 * 4950);
  });

  it('joins overflow pages for large blobs and text', () => {
    const big = new Uint8Array(100_000).map((_, i) => (i * 7) % 251);
    const long = 'abc·'.repeat(9000);
    const bytes = build(
      'CREATE TABLE a (row_id INTEGER PRIMARY KEY, package_name TEXT, app_icon BLOB, after TEXT);',
      (db) => {
        db.prepare('INSERT INTO a VALUES (1, ?, ?, ?)').run('fi.polar.polarflow', big, 'tail');
        db.prepare('INSERT INTO a VALUES (2, ?, ?, ?)').run(long, null, 'tail2');
      },
      1024
    );
    const got = rows(new SqliteFile(memoryFile(bytes)), 'a', ['row_id', 'package_name', 'app_icon', 'after']);
    expect(got[0]).toEqual([1, 'fi.polar.polarflow', big, 'tail']);
    expect(got[1]).toEqual([2, long, null, 'tail2']);
  });

  it('skips VIRTUAL generated columns, which the row does not store, also in the middle of the list', () => {
    const bytes = build(
      'CREATE TABLE e (row_id INTEGER PRIMARY KEY AUTOINCREMENT, start_time INTEGER, start_zone_offset INTEGER, local_start INTEGER AS (start_time + 1000 * start_zone_offset), title TEXT, kept INTEGER GENERATED ALWAYS AS (start_time + 1) STORED, last REAL);',
      (db) => db.prepare('INSERT INTO e (start_time, start_zone_offset, title, last) VALUES (?, ?, ?, ?)').run(1000, -18000, 'Beach volley', 2.5)
    );
    const f = new SqliteFile(memoryFile(bytes));
    expect(f.tables().get('e')!.columns).toEqual(['row_id', 'start_time', 'start_zone_offset', 'title', 'kept', 'last']);
    expect(rows(f, 'e', ['row_id', 'title', 'kept', 'last', 'local_start'])).toEqual([[1, 'Beach volley', 1001, 2.5, null]]);
  });

  it('reads rows written before a column was added as null in that column', () => {
    const bytes = build('CREATE TABLE w (row_id INTEGER PRIMARY KEY, weight REAL);', (db) => {
      db.prepare('INSERT INTO w (weight) VALUES (?)').run(85000);
      db.exec('ALTER TABLE w ADD COLUMN note TEXT');
      db.prepare('INSERT INTO w (weight, note) VALUES (?, ?)').run(84000, 'later');
    });
    expect(rows(new SqliteFile(memoryFile(bytes)), 'w', ['row_id', 'weight', 'note'])).toEqual([
      [1, 85000, null],
      [2, 84000, 'later']
    ]);
  });

  it('reads the Health Connect export layout as SQLite itself does', () => {
    const schema = readFileSync(join(__dirname, '../fixtures/hc-export-schema.sql'), 'utf8');
    const bytes = build(schema, (db) => {
      db.prepare('INSERT INTO device_info_table (row_id, manufacturer, model, device_type) VALUES (3, ?, ?, 1)').run('Watchmaker', 'Model 2');
      db.prepare('INSERT INTO application_info_table (row_id, package_name, app_name, app_icon) VALUES (5, ?, ?, ?)').run('fi.polar.polarflow', 'Polar Flow', new Uint8Array(6000).fill(9));
      db.prepare(
        'INSERT INTO exercise_session_record_table (uuid, last_modified_time, device_info_id, app_info_id, recording_method, start_time, start_zone_offset, end_time, end_zone_offset, exercise_type, title, planned_exercise_session_id, session_rate_of_perceived_exertion) VALUES (?, ?, 3, 5, 1, ?, ?, ?, ?, 52, ?, NULL, ?)'
      ).run(new Uint8Array(16).fill(0xab), 1_700_000_000_000, 1_765_000_000_000, -18000, 1_765_005_400_000, -18000, 'Beach volley', 7.5);
    });
    const f = new SqliteFile(memoryFile(bytes));
    expect(rows(f, 'exercise_session_record_table', ['row_id', 'app_info_id', 'start_time', 'start_zone_offset', 'exercise_type', 'title', 'session_rate_of_perceived_exertion'])).toEqual([
      [1, 5, 1_765_000_000_000, -18000, 52, 'Beach volley', 7.5]
    ]);
    expect(rows(f, 'application_info_table', ['row_id', 'package_name'])).toEqual([[5, 'fi.polar.polarflow']]);
    expect(f.has('heart_rate_record_series_table')).toBe(true);
    expect(f.scan('not_a_table', ['x'], () => undefined)).toBe(0);
  });

  it('refuses files that are not SQLite, and damaged ones, with a clear message', () => {
    expect(() => new SqliteFile(memoryFile(new TextEncoder().encode('PK\u0003\u0004'.padEnd(200, 'x'))))).toThrow('This is not a SQLite database.');
    const bytes = build('CREATE TABLE t (a INTEGER);', (db) => {
      // one transaction, as the other tests here: 5,000 separate commits each wait for the disk (over 5 s on a slow one, 1.10.0-alpha.60)
      db.exec('BEGIN');
      const ins = db.prepare('INSERT INTO t VALUES (?)');
      for (let i = 0; i < 5000; i++) ins.run(i);
      db.exec('COMMIT');
    }, 1024);
    const cut = new SqliteFile(memoryFile(bytes.subarray(0, 4 * 1024)));
    expect(() => cut.scan('t', ['a'], () => undefined)).toThrow(DamagedDatabase);
  });

  it('parses column lists with constraints, quotes and table-level keys', () => {
    expect(columnsOf('CREATE TABLE x ("a b" TEXT, [c] INT, `d` REAL, PRIMARY KEY (a), FOREIGN KEY (c) REFERENCES y(id))')).toEqual({ columns: ['a b', 'c', 'd'], rowidColumn: -1 });
    expect(columnsOf('CREATE TABLE x (id INTEGER, v TEXT, PRIMARY KEY (id))')).toEqual({ columns: ['id', 'v'], rowidColumn: 0 });
    expect(columnsOf('CREATE TABLE x (id INTEGER PRIMARY KEY DESC, v TEXT)').rowidColumn).toBe(-1);
    expect(columnsOf('CREATE TABLE x (v TEXT, id integer primary key autoincrement)').rowidColumn).toBe(1);
  });
});
