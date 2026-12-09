// In-memory IndexedDB for Node, loaded before Dexie in every test file.
import 'fake-indexeddb/auto';

// dexie-export-import reads the browser global `self`.
(globalThis as { self?: unknown }).self ??= globalThis;

// dexie-export-import reads files with FileReader, which Node lacks: a minimal stand-in.
if (typeof (globalThis as { FileReader?: unknown }).FileReader === 'undefined') {
  class NodeFileReader {
    result: unknown = null;
    error: unknown = null;
    onload: ((e: { target: NodeFileReader }) => void) | null = null;
    onerror: ((e: { target: NodeFileReader }) => void) | null = null;
    private done(p: Promise<unknown>) {
      p.then(
        (r) => {
          this.result = r;
          this.onload?.({ target: this });
        },
        (e) => {
          this.error = e;
          this.onerror?.({ target: this });
        }
      );
    }
    readAsText(b: Blob) {
      this.done(b.text());
    }
    readAsArrayBuffer(b: Blob) {
      this.done(b.arrayBuffer());
    }
    addEventListener(type: string, fn: (e: { target: NodeFileReader }) => void) {
      if (type === 'load') this.onload = fn;
      if (type === 'error') this.onerror = fn;
    }
  }
  (globalThis as { FileReader?: unknown }).FileReader = NodeFileReader;
}
