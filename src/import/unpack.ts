import { memoryFile, type ByteFile } from './sqlite';

/**
 * Unpacks a large archive entry somewhere it can be read back page by page. In the import worker that is the
 * browser's private file storage (the Origin Private File System), through a synchronous access handle, so a
 * database of hundreds of MB never sits in memory; the file is deleted when the import has read it. Without that
 * storage (an older browser, the main thread, Node in tests) the entry is unpacked into memory, up to a limit.
 * Nothing leaves the phone either way.
 */

export interface TempFile extends ByteFile {
  /** Frees the memory or deletes the file. Safe to call twice. */
  close(): void;
}

/** Above this, an entry is not unpacked into memory. */
export const MEMORY_LIMIT = 600 * 1024 * 1024;

const PREFIX = 'mi-unpack-';
const MB = 1024 * 1024;

interface SyncHandle {
  write(b: Uint8Array, o: { at: number }): number;
  read(b: Uint8Array, o: { at: number }): number;
  truncate(n: number): void;
  flush(): void;
  close(): void;
}

type Dir = FileSystemDirectoryHandle & { entries?: () => AsyncIterable<[string, FileSystemHandle]> };

function canUseOpfs(): boolean {
  return (
    typeof navigator !== 'undefined' &&
    typeof navigator.storage?.getDirectory === 'function' &&
    typeof FileSystemFileHandle !== 'undefined' &&
    'createSyncAccessHandle' in FileSystemFileHandle.prototype
  );
}

function tooBig(size: number): Error {
  return new Error(`The file inside the ZIP is ${Math.round(size / MB)} MB, more than this browser can unpack here. Open the app in an up-to-date Chrome and try again.`);
}

function noRoom(size: number): Error {
  return new Error(`The phone has no room to unpack the export: it needs about ${Math.round(size / MB)} MB free for a moment.`);
}

export async function unpackToFile(stream: ReadableStream<Uint8Array>, size: number, onBytes?: (done: number) => void): Promise<TempFile> {
  if (canUseOpfs()) {
    try {
      return await toOpfs(stream, size, onBytes);
    } catch (e) {
      if (e instanceof Error && e.name === 'QuotaExceededError') throw noRoom(size);
      throw e;
    }
  }
  return toMemory(stream, size, onBytes);
}

async function drain(stream: ReadableStream<Uint8Array>, size: number, put: (chunk: Uint8Array, at: number) => void, onBytes?: (done: number) => void): Promise<void> {
  const reader = stream.getReader();
  let at = 0;
  let told = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (at + value.length > size) throw new Error('The file inside the ZIP is larger than the archive says: the ZIP may be damaged.');
    put(value, at);
    at += value.length;
    if (at - told >= 4 * MB) {
      told = at;
      onBytes?.(at);
    }
  }
  onBytes?.(at);
  if (at !== size) throw new Error(`The file inside the ZIP unpacked to ${at.toLocaleString()} bytes, not ${size.toLocaleString()}: the download may be incomplete.`);
}

async function toMemory(stream: ReadableStream<Uint8Array>, size: number, onBytes?: (done: number) => void): Promise<TempFile> {
  if (size > MEMORY_LIMIT) throw tooBig(size);
  let buf: Uint8Array | null = new Uint8Array(size);
  await drain(stream, size, (c, at) => buf!.set(c, at), onBytes);
  const f = memoryFile(buf);
  return {
    size,
    read: (o, n) => {
      if (!buf) throw new Error('The unpacked file was already closed.');
      return f.read(o, n);
    },
    close: () => {
      buf = null;
    }
  };
}

async function toOpfs(stream: ReadableStream<Uint8Array>, size: number, onBytes?: (done: number) => void): Promise<TempFile> {
  const root = (await navigator.storage.getDirectory()) as Dir;
  // An import stopped part-way (the tab closed) may have left its file behind: take it out first.
  try {
    for await (const [name] of root.entries?.() ?? []) if (name.startsWith(PREFIX)) await root.removeEntry(name).catch(() => undefined);
  } catch {
    // Listing is a courtesy; a locked file is taken out next time.
  }
  const name = `${PREFIX}${Date.now()}.db`;
  const fh = await root.getFileHandle(name, { create: true });
  const h = (await (fh as unknown as { createSyncAccessHandle(): Promise<SyncHandle> }).createSyncAccessHandle()) as SyncHandle;
  let open = true;
  const close = () => {
    if (!open) return;
    open = false;
    try {
      h.close();
    } catch {
      // already closed
    }
    void root.removeEntry(name).catch(() => undefined);
  };
  try {
    h.truncate(0);
    await drain(stream, size, (c, at) => h.write(c, { at }), onBytes);
    h.flush();
  } catch (e) {
    close();
    throw e;
  }
  return {
    size,
    read(offset, length) {
      if (!open) throw new Error('The unpacked file was already closed.');
      const b = new Uint8Array(length);
      const n = h.read(b, { at: offset });
      if (n !== length) throw new Error('The unpacked file ended early: the export may be damaged.');
      return b;
    },
    close
  };
}
