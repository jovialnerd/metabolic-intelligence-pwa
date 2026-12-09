import { describe, expect, it } from 'vitest';
import { parseCsv, parseNumber } from '../../src/import/csv';
import { readZipEntry, readZipIndex, decodeText, isZip } from '../../src/import/zip';
import { openSource } from '../../src/import/source';
import { zipBlob } from './import-fixtures';

describe('CSV reader', () => {
  it('handles quotes, commas and line breaks inside quotes, CRLF and a BOM', () => {
    const rows = parseCsv('﻿a,"b, c","say ""hi"""\r\n1,"two\nlines",3\r\n');
    expect(rows).toEqual([
      ['a', 'b, c', 'say "hi"'],
      ['1', 'two\nlines', '3']
    ]);
  });
  it('reads dot decimals and comma thousands, and refuses a comma decimal', () => {
    expect(parseNumber('85.18')).toBe(85.18);
    expect(parseNumber('1,994')).toBe(1994);
    expect(parseNumber('-0.5')).toBe(-0.5);
    expect(parseNumber('3,7')).toBeNaN();
    expect(parseNumber('')).toBeNaN();
  });
});

describe('ZIP reader', () => {
  it('lists entries and unpacks deflated and stored ones', async () => {
    for (const level of [6, 0] as const) {
      const blob = zipBlob({ 'a.csv': 'x,y\n1,2\n', 'dir/b.json': '{"k":"é"}' }, level);
      expect(await isZip(blob)).toBe(true);
      const entries = await readZipIndex(blob);
      expect(entries.map((e) => e.name).sort()).toEqual(['a.csv', 'dir/b.json']);
      const b = entries.find((e) => e.name === 'dir/b.json')!;
      expect(JSON.parse(decodeText(await readZipEntry(blob, b)))).toEqual({ k: 'é' });
    }
  });
  it('treats a non-ZIP file as one CSV', async () => {
    const src = await openSource(new Blob(['﻿date,value\n"2026-01-01 00:00:00",8.1\n']), 'pwv.csv');
    expect(src.kind).toBe('csv');
    expect(src.firstLines['pwv.csv']).toBe('date,value');
    expect(await src.readText('pwv.csv')).toContain('8.1');
  });
});
