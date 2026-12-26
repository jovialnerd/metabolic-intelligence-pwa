import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { strToU8, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
// @ts-expect-error: plain JavaScript tool module
import { readFormulas, shiftFormula, toR1C1 } from '../../tools/lib/xlsx-formulas.mjs';

/** The converter's formula reader (lifestyle phase 1): Excel's shared formulas, as Excel saves them, read in full. */
function tinyWorkbook(sheetXml: string): string {
  const files = {
    '[Content_Types].xml': '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"/>',
    'xl/workbook.xml':
      '<?xml version="1.0"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Engine" sheetId="1" r:id="rId1"/></sheets></workbook>',
    'xl/_rels/workbook.xml.rels':
      '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="worksheet" Target="worksheets/sheet1.xml"/></Relationships>',
    'xl/worksheets/sheet1.xml': `<?xml version="1.0"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${sheetXml}</sheetData></worksheet>`
  };
  const dir = mkdtempSync(join(tmpdir(), 'xf-'));
  const path = join(dir, 'tiny.xlsx');
  writeFileSync(path, zipSync(Object.fromEntries(Object.entries(files).map(([k, v]) => [k, strToU8(v)]))));
  return path;
}

describe('xlsx formulas', () => {
  it('shifts relative references and keeps absolute ones', () => {
    expect(shiftFormula('A1+$B$2+C$3+$D4', 2, 1)).toBe('B3+$B$2+D$3+$D6');
    expect(shiftFormula('SUM(F7:AL7)*$Y$5', 3, 0)).toBe('SUM(F10:AL10)*$Y$5');
  });

  it('leaves text, quoted sheet names and function names alone', () => {
    expect(shiftFormula('IF(A1="B2",LOG10(C3),0)', 1, 0)).toBe('IF(A2="B2",LOG10(C4),0)');
    expect(shiftFormula("'Profile Cut-offs'!F47*2", 1, 0)).toBe("'Profile Cut-offs'!F48*2");
  });

  it('gives the same R1C1 text down a copied column', () => {
    expect(toR1C1('B7*$C$1', 7, 4)).toBe(toR1C1('B8*$C$1', 8, 4));
    expect(toR1C1('B7*$C$1', 7, 4)).toBe('R[0]C[-2]*R1C3');
  });

  it('expands a shared formula block as Excel saves it', () => {
    const path = tinyWorkbook(
      '<row r="7"><c r="D7"><f t="shared" ref="D7:D9" si="0">B7*$C$1</f><v>1</v></c></row>' +
        '<row r="8"><c r="D8"><f t="shared" si="0"/><v>2</v></c></row>' +
        '<row r="9"><c r="D9"><f t="shared" si="0"/><v>3</v></c><c r="E9"><f>"a&amp;b"&amp;D9</f><v>x</v></c></row>'
    );
    const f = readFormulas(path, 'Engine') as Map<string, string>;
    expect(f.get('7:4')).toBe('B7*$C$1');
    expect(f.get('8:4')).toBe('B8*$C$1');
    expect(f.get('9:4')).toBe('B9*$C$1');
    expect(f.get('9:5')).toBe('"a&b"&D9');
    expect(readFormulas(path, 'Missing')).toBeNull();
  });
});
