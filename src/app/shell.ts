import { signal } from '@preact/signals';

/**
 * The link to the Android app (the Health Connect spike), over Chrome's postMessage channel.
 *
 * The Android app opens this site as a Trusted Web Activity and, once the page has loaded, sends
 * a first message that carries a MessagePort. Everything after that goes over the port. In a
 * browser tab, an installed web app or on an iPhone nothing arrives, and nothing here shows.
 *
 * Protocol v1: each message is a JSON string with "v": 1 and an "op". A request from this side
 * carries an "id" that the reply repeats. Ops: hello and status (app → web), ping/pong, status,
 * requestPermissions → permissions, error.
 *
 * Protocol v2 (the Metabolic Intelligence app; the spike speaks v1 only) adds the sync. Its hello and
 * status list "ops"; this side offers a sync only when "sync" is among them.
 *   web → app  {"v":2,"op":"sync","id":"w7","full":false}
 *   app → web  {"v":2,"op":"records","sync":"w7","seq":0,"records":[…]}   0 or more, at most 500 records each
 *   app → web  {"v":2,"op":"syncDone","id":"w7","count":1234,"deletedIds":["…"]}   or {"op":"error","id":"w7","code":"…"}
 *   web → app  {"v":2,"op":"ack","id":"w8","sync":"w7","ok":true,"batchId":42}   sent only after the import is stored
 *   app → web  {"v":2,"op":"acked","id":"w8"}   the app has moved its change token on
 * "full": true asks for everything since the first sync again (after an Undo). A record's shape is
 * HcRecord in src/import/sources/healthconnect.ts. Until "ack" with ok, the app keeps its token, so a
 * sync that breaks off is sent again in full next time, and the import skips what it already has.
 */

export interface ShellStatus {
  /** Version of the Android app. */
  shell: string;
  /** Health Connect on the phone: available, needsUpdate or unavailable. */
  hc: string;
  /** Reads older than 30 days are possible. */
  history: boolean;
  /** Background reads are possible. */
  background: boolean;
  /** Read permissions granted, as short names (SLEEP, EXERCISE…). */
  granted: string[];
  /** How many permissions the Android app asks for. */
  asked: number;
  /** Ops the app understands (protocol v2); empty for the spike. */
  ops: string[];
  /** What the app adds to records (1.0.3 on: "hrCurve", each workout's heart-rate curve); empty before. */
  features: string[];
}

export interface ShellState {
  status: ShellStatus | null;
  /** Round trip of the last ping, in ms. */
  lastPingMs: number | null;
}

export type ShellMessage = { v: 1; op: string; id?: string } & Record<string, unknown>;

/** Null until the Android app has connected. */
export const shell = signal<ShellState | null>(null);
/** Origin of the last message that carried a port but was refused; for diagnosis only. */
export const shellRefusedOrigin = signal<string | null>(null);

let port: MessagePort | null = null;
let seq = 0;
const waiting = new Map<string, (m: ShellMessage) => void>();

export function parseShellMessage(data: unknown): ShellMessage | null {
  if (typeof data !== 'string' || data.length > 100_000) return null;
  let m: unknown;
  try {
    m = JSON.parse(data);
  } catch {
    return null;
  }
  if (!m || typeof m !== 'object' || Array.isArray(m)) return null;
  const o = m as Record<string, unknown>;
  if ((o.v !== 1 && o.v !== 2) || typeof o.op !== 'string' || (o.id !== undefined && typeof o.id !== 'string')) return null;
  return o as ShellMessage;
}

export function toShellStatus(m: ShellMessage): ShellStatus | null {
  if (typeof m.shell !== 'string' || typeof m.hc !== 'string' || !Array.isArray(m.granted)) return null;
  const granted = m.granted.filter((g): g is string => typeof g === 'string');
  return {
    shell: m.shell,
    hc: m.hc,
    history: m.history === true,
    background: m.background === true,
    granted,
    asked: typeof m.asked === 'number' ? m.asked : granted.length,
    ops: Array.isArray(m.ops) ? m.ops.filter((x): x is string => typeof x === 'string') : [],
    features: Array.isArray(m.features) ? m.features.filter((x): x is string => typeof x === 'string') : []
  };
}

/** The connected app can sync Health Connect (protocol v2). */
export function shellCanSync(): boolean {
  return shell.value?.status?.ops.includes('sync') ?? false;
}

/** Records arriving for a sync in progress, by the sync's request id, with who to tell of each batch. */
const incoming = new Map<string, { records: unknown[]; onBatch?: (received: number) => void }>();
/** How to end each request still waiting for its answer, by id. */
const failers = new Map<string, (e: Error) => void>();

/** An answer that came as an error from the app: its code (noAccess, readFailed…) and message. */
export class ShellError extends Error {
  constructor(message: string, readonly code: string, readonly detail?: string) {
    super(message);
  }
}

/** Ends every request still waiting (Stop, or a sync over its time): each fails with this message. */
export function abortShellRequests(message: string, code = 'aborted'): void {
  for (const fail of [...failers.values()]) fail(new ShellError(message, code));
}
let autoSynced = false;

/**
 * Chrome opens a message channel for the Android app only after checking the app against this
 * site's /.well-known/assetlinks.json (use_as_origin), and then sends the app's messages from
 * android-app://<this site's host>. A package name is never trusted: any app can take one.
 */
export function acceptsShellOrigin(origin: string, own: string): boolean {
  if (origin === own) return true;
  let host: string;
  try {
    host = new URL(own).host;
  } catch {
    return false;
  }
  return host !== '' && origin === `android-app://${host}`;
}

function receive(data: unknown): void {
  const m = parseShellMessage(data);
  if (!m) return;
  if (m.op === 'records') {
    const into = typeof m.sync === 'string' && Array.isArray(m.records) ? incoming.get(m.sync) : undefined;
    if (into) {
      into.records.push(...(m.records as unknown[]));
      into.onBatch?.(into.records.length);
    }
    return;
  }
  if (m.op === 'hello' || m.op === 'status') {
    const status = toShellStatus(m);
    if (status) shell.value = { lastPingMs: shell.value?.lastPingMs ?? null, status };
    // The first hello from an app that can sync starts one; the sync code loads only then.
    if (m.op === 'hello' && status?.ops.includes('sync') && !autoSynced) {
      autoSynced = true;
      void import('./hcsync').then((s) => s.runSync('open'));
    }
  } else if (m.op === 'permissions' && Array.isArray(m.granted) && shell.value?.status) {
    shell.value = { ...shell.value, status: { ...shell.value.status, granted: m.granted.filter((g): g is string => typeof g === 'string') } };
  }
  if (m.id) {
    const done = waiting.get(m.id);
    waiting.delete(m.id);
    done?.(m);
  }
}

function attach(p: MessagePort): void {
  if (port && port !== p) port.close();
  port = p;
  p.onmessage = (e) => receive(e.data);
  if (!shell.value) shell.value = { status: null, lastPingMs: null };
}

/** Listens for the Android app's first message. Call before the app renders. */
export function startShellBridge(win: Window = window): void {
  win.addEventListener('message', (e: MessageEvent) => {
    const p = e.ports?.[0];
    if (!p) return;
    if (!acceptsShellOrigin(e.origin, win.location.origin)) {
      shellRefusedOrigin.value = e.origin || '(no origin)';
      return;
    }
    attach(p);
    receive(e.data);
  });
}

export function shellRequest(op: string, extra: Record<string, unknown> = {}, timeoutMs = 5000, v: 1 | 2 = 1, id = `w${++seq}`): Promise<ShellMessage> {
  const p = port;
  if (!p) return Promise.reject(new Error('The Android app is not connected.'));
  return new Promise((resolve, reject) => {
    const end = () => {
      clearTimeout(timer);
      waiting.delete(id);
      failers.delete(id);
    };
    const timer = setTimeout(() => {
      end();
      reject(new Error('The Android app did not answer.'));
    }, timeoutMs);
    failers.set(id, (e) => {
      end();
      reject(e);
    });
    waiting.set(id, (m) => {
      end();
      if (m.op === 'error') {
        const code = String(m.code ?? 'error');
        const detail = typeof m.message === 'string' ? m.message : undefined;
        reject(new ShellError(`The Android app refused: ${code}${detail ? ` (${detail})` : ''}.`, code, detail));
      } else resolve(m);
    });
    p.postMessage(JSON.stringify({ ...extra, v, id, op }));
  });
}

/** Asks the app for what changed in Health Connect; resolves once its records are all in. */
export async function requestSync(
  full = false,
  timeoutMs = 180_000,
  onBatch?: (received: number) => void,
  id = `w${++seq}`
): Promise<{ id: string; records: unknown[]; deletedIds: string[] }> {
  const records: unknown[] = [];
  incoming.set(id, { records, ...(onBatch ? { onBatch } : {}) });
  try {
    const done = await shellRequest('sync', { full }, timeoutMs, 2, id);
    // The app finished, but what arrived is not what it sent: it must keep its token (ack with ok false).
    const broken = (message: string) => Object.assign(new Error(message), { syncId: id });
    if (done.op !== 'syncDone') throw broken(`The Android app answered "${done.op}" to a sync.`);
    if (typeof done.count === 'number' && done.count !== records.length) throw broken(`Only ${records.length} of ${done.count} records arrived.`);
    const deletedIds = Array.isArray(done.deletedIds) ? done.deletedIds.filter((x): x is string => typeof x === 'string') : [];
    return { id, records, deletedIds };
  } finally {
    incoming.delete(id);
  }
}

/** Tells the app whether a sync's records are stored; with ok, it moves its change token on. */
export async function ackSync(syncId: string, ok: boolean, extra: Record<string, unknown> = {}): Promise<void> {
  await shellRequest('ack', { ...extra, sync: syncId, ok }, 30_000, 2);
}

export async function pingShell(): Promise<number> {
  const t0 = performance.now();
  await shellRequest('ping');
  const ms = Math.round(performance.now() - t0);
  shell.value = { status: shell.value?.status ?? null, lastPingMs: ms };
  return ms;
}

export async function refreshShellStatus(): Promise<void> {
  await shellRequest('status');
}

/** Asks the Android app to show Health Connect's permission screen; waits up to two minutes. */
export async function askShellForAccess(): Promise<string[]> {
  const m = await shellRequest('requestPermissions', {}, 120_000);
  return Array.isArray(m.granted) ? m.granted.filter((g): g is string => typeof g === 'string') : [];
}

/** Tests only. */
export function resetShellForTests(): void {
  port?.close();
  port = null;
  waiting.clear();
  failers.clear();
  incoming.clear();
  autoSynced = false;
  shell.value = null;
  shellRefusedOrigin.value = null;
}
