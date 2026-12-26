import { decodeText, isZip, readZipEntry, readZipIndex, zipEntryStream } from './zip';
import type { FileSource } from './types';

/** Open a picked file: a ZIP archive is indexed (nothing unpacked yet); anything else is read as one CSV. */
export async function openSource(file: Blob, fileName: string): Promise<FileSource> {
  if (await isZip(file)) {
    const entries = await readZipIndex(file);
    const byName = new Map(entries.map((e) => [e.name, e]));
    return {
      kind: 'zip',
      fileName,
      names: entries.map((e) => e.name),
      firstLines: {},
      sizeOf: (name) => byName.get(name)?.size,
      async readText(name) {
        const e = byName.get(name);
        if (!e) throw new Error(`${name} is not in the archive.`);
        return decodeText(await readZipEntry(file, e));
      },
      async openStream(name) {
        const e = byName.get(name);
        if (!e) throw new Error(`${name} is not in the archive.`);
        return zipEntryStream(file, e);
      }
    };
  }
  const text = await file.text();
  const body = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  const nl = body.search(/\r?\n/);
  return {
    kind: 'csv',
    fileName,
    names: [fileName],
    firstLines: { [fileName]: nl < 0 ? body : body.slice(0, nl) },
    head: body.slice(0, 8192),
    sizeOf: () => file.size,
    async readText(name) {
      if (name !== fileName) throw new Error(`${name} is not this file.`);
      return body;
    }
  };
}
