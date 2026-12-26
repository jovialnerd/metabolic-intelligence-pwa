import { inflateSync } from 'fflate';

/**
 * Random-access ZIP reader over a Blob (a File in the browser, fs.openAsBlob in Node).
 * It reads only the central directory and then each requested entry, so a large
 * archive (Polar's export is hundreds of MB) is never read or unpacked whole.
 * Supports stored and deflated entries; ZIP64 archives are refused with a clear message.
 */
export interface ZipEntry {
  name: string;
  method: number;
  compressedSize: number;
  size: number;
  offset: number;
}

const EOCD = 0x06054b50;
const CEN = 0x02014b50;
const LOC = 0x04034b50;

async function bytes(blob: Blob, start: number, end: number): Promise<Uint8Array> {
  return new Uint8Array(await blob.slice(start, end).arrayBuffer());
}

export async function isZip(blob: Blob): Promise<boolean> {
  if (blob.size < 22) return false;
  const b = await bytes(blob, 0, 4);
  return b[0] === 0x50 && b[1] === 0x4b && (b[2] === 3 || b[2] === 5) && (b[3] === 4 || b[3] === 6);
}

export async function readZipIndex(blob: Blob): Promise<ZipEntry[]> {
  const tailLen = Math.min(blob.size, 22 + 0xffff);
  const tail = await bytes(blob, blob.size - tailLen, blob.size);
  const dv = new DataView(tail.buffer, tail.byteOffset, tail.byteLength);
  let p = -1;
  for (let i = tail.length - 22; i >= 0; i--) {
    if (dv.getUint32(i, true) === EOCD) {
      p = i;
      break;
    }
  }
  if (p < 0) throw new Error('Not a ZIP archive (no end-of-directory record).');
  const count = dv.getUint16(p + 10, true);
  const cdSize = dv.getUint32(p + 12, true);
  const cdOffset = dv.getUint32(p + 16, true);
  if (count === 0xffff || cdSize === 0xffffffff || cdOffset === 0xffffffff) {
    throw new Error('This archive uses ZIP64, which the importer does not read yet. Unzip it and import the files inside.');
  }
  const cd = await bytes(blob, cdOffset, cdOffset + cdSize);
  const cv = new DataView(cd.buffer, cd.byteOffset, cd.byteLength);
  const utf8 = new TextDecoder('utf-8');
  const out: ZipEntry[] = [];
  let q = 0;
  for (let k = 0; k < count; k++) {
    if (cv.getUint32(q, true) !== CEN) throw new Error('Damaged ZIP central directory.');
    const method = cv.getUint16(q + 10, true);
    const compressedSize = cv.getUint32(q + 20, true);
    const size = cv.getUint32(q + 24, true);
    const nameLen = cv.getUint16(q + 28, true);
    const extraLen = cv.getUint16(q + 30, true);
    const commentLen = cv.getUint16(q + 32, true);
    const offset = cv.getUint32(q + 42, true);
    const name = utf8.decode(cd.subarray(q + 46, q + 46 + nameLen));
    if (!name.endsWith('/')) out.push({ name, method, compressedSize, size, offset });
    q += 46 + nameLen + extraLen + commentLen;
  }
  return out;
}

export async function readZipEntry(blob: Blob, e: ZipEntry): Promise<Uint8Array> {
  const head = await bytes(blob, e.offset, e.offset + 30);
  const hv = new DataView(head.buffer, head.byteOffset, head.byteLength);
  if (hv.getUint32(0, true) !== LOC) throw new Error(`Damaged ZIP entry: ${e.name}`);
  const start = e.offset + 30 + hv.getUint16(26, true) + hv.getUint16(28, true);
  const raw = await bytes(blob, start, start + e.compressedSize);
  let data: Uint8Array;
  if (e.method === 0) data = raw;
  else if (e.method === 8) data = inflateSync(raw, { out: new Uint8Array(e.size) });
  else throw new Error(`${e.name}: compression method ${e.method} is not supported.`);
  if (data.length !== e.size) throw new Error(`${e.name}: unpacked ${data.length} bytes, expected ${e.size}.`);
  return data;
}

const decoder = new TextDecoder('utf-8');

export function decodeText(b: Uint8Array): string {
  const s = decoder.decode(b);
  return s.charCodeAt(0) === 0xfeff ? s.slice(1) : s;
}

/**
 * One entry's bytes as a stream, unpacked as they arrive: for an entry too large to hold twice in memory
 * (Health Connect's export database is hundreds of MB). Deflate uses the platform's DecompressionStream.
 */
export async function zipEntryStream(blob: Blob, e: ZipEntry): Promise<ReadableStream<Uint8Array>> {
  const head = await bytes(blob, e.offset, e.offset + 30);
  const hv = new DataView(head.buffer, head.byteOffset, head.byteLength);
  if (hv.getUint32(0, true) !== LOC) throw new Error(`Damaged ZIP entry: ${e.name}`);
  const start = e.offset + 30 + hv.getUint16(26, true) + hv.getUint16(28, true);
  const raw = blob.slice(start, start + e.compressedSize).stream() as ReadableStream<Uint8Array>;
  if (e.method === 0) return raw;
  if (e.method !== 8) throw new Error(`${e.name}: compression method ${e.method} is not supported.`);
  if (typeof DecompressionStream === 'undefined') throw new Error('This browser cannot unpack large ZIP files. Update it, or use Chrome.');
  return raw.pipeThrough(new DecompressionStream('deflate-raw') as unknown as TransformStream<Uint8Array, Uint8Array>);
}
