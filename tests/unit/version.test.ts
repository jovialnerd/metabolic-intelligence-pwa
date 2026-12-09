import { describe, expect, it } from 'vitest';
import { parseVersion } from '../../src/data/version';

describe('version.json', () => {
  it('accepts a build with no data pack yet', () => {
    const v = parseVersion({ app: '0.1.0', mode: 'production', built: '2026-12-09', pack: null });
    expect(v.pack).toBeNull();
  });

  it('accepts a build with a data pack', () => {
    const v = parseVersion({
      app: '0.2.0', mode: 'production', built: '2026-12-20',
      pack: 'v08', file: 'datapack-v08.json', sha256: 'abc', schema: 1
    });
    expect(v.file).toBe('datapack-v08.json');
  });

  it('rejects a malformed file', () => {
    expect(() => parseVersion({ app: 1 })).toThrow();
  });
});
