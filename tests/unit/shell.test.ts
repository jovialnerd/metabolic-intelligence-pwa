import { afterEach, describe, expect, it } from 'vitest';
import {
  acceptsShellOrigin,
  parseShellMessage,
  pingShell,
  resetShellForTests,
  shell,
  shellRefusedOrigin,
  shellRequest,
  startShellBridge,
  toShellStatus
} from '../../src/app/shell';

const ORIGIN = 'https://mi.example.org';
/** What Chrome sends the Android app's messages from, once it has checked assetlinks.json. */
const APP_ORIGIN = 'android-app://mi.example.org';
const HELLO = { v: 1, op: 'hello', shell: '0.1.0', hc: 'available', history: true, background: false, granted: ['SLEEP', 'EXERCISE'], asked: 21 };

/** A window that only has what the bridge uses. */
function fakeWindow(): Window & { send(data: unknown, origin: string, port?: MessagePort): void } {
  const target = new EventTarget() as EventTarget & { location: { origin: string } };
  target.location = { origin: ORIGIN };
  return Object.assign(target, {
    send(data: unknown, origin: string, port?: MessagePort) {
      const ev = new Event('message');
      Object.assign(ev, { data, origin, ports: port ? [port] : [] });
      target.dispatchEvent(ev);
    }
  }) as unknown as Window & { send(data: unknown, origin: string, port?: MessagePort): void };
}

/** The Android side: answers ping and status the way the spike app does. */
function fakeShell(port: MessagePort) {
  port.onmessage = (e) => {
    const m = JSON.parse(String(e.data));
    if (m.op === 'ping') port.postMessage(JSON.stringify({ v: 1, op: 'pong', id: m.id, at: '2026-12-10T12:00:00Z' }));
    else if (m.op === 'status') port.postMessage(JSON.stringify({ ...HELLO, op: 'status', id: m.id, granted: ['SLEEP'] }));
    else port.postMessage(JSON.stringify({ v: 1, op: 'error', id: m.id, code: 'unknownOp' }));
  };
}

const ports: MessagePort[] = [];
afterEach(() => {
  resetShellForTests();
  for (const p of ports.splice(0)) p.close();
});

describe('shell bridge protocol', () => {
  it('accepts only v1 JSON with an op, and a string id if any', () => {
    expect(parseShellMessage(JSON.stringify({ v: 1, op: 'pong', id: 'w1' }))?.op).toBe('pong');
    expect(parseShellMessage(JSON.stringify({ v: 2, op: 'pong' }))?.op).toBe('pong'); // protocol v2 (the app that syncs)
    expect(parseShellMessage(JSON.stringify({ v: 3, op: 'pong' }))).toBeNull();
    expect(parseShellMessage(JSON.stringify({ v: 1 }))).toBeNull();
    expect(parseShellMessage(JSON.stringify({ v: 1, op: 'x', id: 3 }))).toBeNull();
    expect(parseShellMessage('not json')).toBeNull();
    expect(parseShellMessage({ v: 1, op: 'hello' })).toBeNull(); // only strings cross the channel
    expect(parseShellMessage(JSON.stringify([1, 2]))).toBeNull();
  });

  it('reads a status and keeps only string permissions', () => {
    const s = toShellStatus({ ...HELLO, granted: ['SLEEP', 7, 'WEIGHT'] } as never);
    expect(s).toEqual({ shell: '0.1.0', hc: 'available', history: true, background: false, granted: ['SLEEP', 'WEIGHT'], asked: 21, ops: [], features: [] });
    expect(toShellStatus({ ...HELLO, v: 2, ops: ['sync', 3, 'ack'] } as never)?.ops).toEqual(['sync', 'ack']);
    expect(toShellStatus({ v: 1, op: 'hello', hc: 'available', granted: [] })).toBeNull(); // no shell version
  });

  it('trusts this site and the Android app, nothing else', () => {
    expect(acceptsShellOrigin(ORIGIN, ORIGIN)).toBe(true);
    expect(acceptsShellOrigin(APP_ORIGIN, ORIGIN)).toBe(true);
    // seen on the phone on 2026-12-11 for the staging site
    expect(acceptsShellOrigin('android-app://pwastaging.intelisoftconsulting.com', 'https://pwastaging.intelisoftconsulting.com')).toBe(true);
    // a package name proves nothing: any app can take one
    expect(acceptsShellOrigin('android-app://com.intelisoftconsulting.mi.spike', ORIGIN)).toBe(false);
    expect(acceptsShellOrigin('android-app://mi.example.org.evil.example', ORIGIN)).toBe(false);
    expect(acceptsShellOrigin('android-app://evil.example', ORIGIN)).toBe(false);
    expect(acceptsShellOrigin('https://evil.example', ORIGIN)).toBe(false);
    expect(acceptsShellOrigin('', ORIGIN)).toBe(false);
    expect(acceptsShellOrigin('android-app://', 'null')).toBe(false);
  });
});

describe('shell bridge over a real MessageChannel', () => {
  it('connects on the first message, then pings and refreshes over the port', async () => {
    const win = fakeWindow();
    startShellBridge(win);
    expect(shell.value).toBeNull();
    const ch = new MessageChannel();
    ports.push(ch.port1, ch.port2);
    fakeShell(ch.port1);
    win.send(JSON.stringify(HELLO), APP_ORIGIN, ch.port2);
    expect(shell.value?.status?.granted).toEqual(['SLEEP', 'EXERCISE']);
    const ms = await pingShell();
    expect(ms).toBeGreaterThanOrEqual(0);
    expect(shell.value?.lastPingMs).toBe(ms);
    await shellRequest('status');
    expect(shell.value?.status?.granted).toEqual(['SLEEP']);
    await expect(shellRequest('nope')).rejects.toThrow('refused: unknownOp');
  });

  it('ignores messages without a port, and refuses a port from another origin', () => {
    const win = fakeWindow();
    startShellBridge(win);
    win.send(JSON.stringify(HELLO), ORIGIN);
    expect(shell.value).toBeNull();
    const ch = new MessageChannel();
    ports.push(ch.port1, ch.port2);
    win.send(JSON.stringify(HELLO), 'https://evil.example', ch.port2);
    expect(shell.value).toBeNull();
    expect(shellRefusedOrigin.value).toBe('https://evil.example');
    win.send(JSON.stringify(HELLO), 'android-app://com.intelisoftconsulting.mi.spike', ch.port2);
    expect(shell.value).toBeNull();
    expect(shellRefusedOrigin.value).toBe('android-app://com.intelisoftconsulting.mi.spike');
  });

  it('a request with no connection fails at once, and a silent shell times out', async () => {
    await expect(shellRequest('ping')).rejects.toThrow('not connected');
    const win = fakeWindow();
    startShellBridge(win);
    const ch = new MessageChannel();
    ports.push(ch.port1, ch.port2);
    ch.port1.onmessage = () => undefined; // never answers
    win.send(JSON.stringify(HELLO), ORIGIN, ch.port2);
    await expect(shellRequest('ping', {}, 50)).rejects.toThrow('did not answer');
  });
});
