import { describe, expect, it } from 'vitest';
import { recogniseFile } from '../../src/import/run';
import { BIOAGE_HTML, WITHINGS_FILES, zipBlob } from './import-fixtures';

/**
 * A file picked from a cloud folder that is not on the phone can reach the browser empty,
 * as a placeholder, as something that is not the archive, or unreadable. Each case must
 * say to download the file first, never just "not a file this app reads".
 */
const DOWNLOAD = /download it to the phone first/;

async function err(file: File): Promise<string> {
  const r = await recogniseFile(file);
  if (!('error' in r)) throw new Error('expected an error');
  return r.error;
}

describe('files that are still in the cloud', () => {
  it('an empty file', async () => {
    expect(await err(new File([], 'Polar-data.zip'))).toMatch(/arrived empty/);
    expect(await err(new File([], 'Polar-data.zip'))).toMatch(DOWNLOAD);
  });
  it('an iCloud placeholder', async () => {
    expect(await err(new File(['bplist00'], '.Polar-data.zip.icloud'))).toMatch(/placeholder for a file in iCloud/);
  });
  it('something named .zip that is not a ZIP', async () => {
    const e = await err(new File(['<html>Sign in to Drive</html>'], 'Withings_data.zip'));
    expect(e).toMatch(/named like a ZIP/);
    expect(e).toMatch(DOWNLOAD);
  });
  it('a file the browser cannot read', async () => {
    const unreadable = {
      name: 'Polar-data.zip',
      size: 331_000_000,
      slice: () => ({ arrayBuffer: () => Promise.reject(new DOMException('The requested file could not be read', 'NotReadableError')) })
    } as unknown as File;
    const e = await err(unreadable);
    expect(e).toMatch(/could not read Polar-data.zip/);
    expect(e).toMatch(DOWNLOAD);
  });
  it('a file on the phone is still recognised, and an unrelated file gets the plain message', async () => {
    const ok = await recogniseFile(new File([zipBlob(WITHINGS_FILES)], 'Withings_data.zip'));
    expect('adapter' in ok && ok.adapter.id).toBe('withings');
    expect(await err(new File(['a,b\n1,2\n'], 'notes.csv'))).toMatch(/^Not a file this app reads/);
    expect(await err(new File(['a,b\n1,2\n'], 'notes.csv'))).toMatch(/old dashboard pages \(\.html\)/);
  });
  it('a dashboard page is recognised; one re-saved by a browser gets its own message', async () => {
    const ok = await recogniseFile(new File([BIOAGE_HTML], 'Personalized_BioAge_CellHomeostasis.html', { type: 'text/html' }));
    expect('adapter' in ok && ok.adapter.id).toBe('dashboard');
    expect('summary' in ok && ok.summary.title).toBe('BioAge dashboard');
    for (const name of ['dashboard.mhtml', 'dashboard.mht', 'dashboard.webarchive']) {
      expect(await err(new File([BIOAGE_HTML], name))).toMatch(/re-saved by a browser.*original \.html file/);
    }
  });
});
