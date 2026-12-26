/**
 * Welcome screen 1 in 3D (1.10.0-alpha.60, a trial build): the same map as the drawn one (board 68) — the capacities
 * on top, the cell systems they rest on, the biomarker categories that measure those — as three rings in space,
 * drawn with WebGL2 and no library. The links are the app's own (src/health/capacities.ts, capacity-links.ts and the
 * system-to-category table in src/markers/network.ts), so the 3D map can never say more than the drawn one.
 *
 * Pure rendering: the screen (Welcome.tsx) owns the buttons' meaning and the chosen capacity. Shown only where WebGL2
 * exists and Reduce Motion is off; otherwise the screen keeps the drawn picture.
 */
import { CAPACITIES } from '../../health/capacities';
import { capacityLinks } from '../../health/capacity-links';
import { SYSTEM_CATEGORY } from '../../markers/network';

/** The six capacities the welcome shows, in its order. */
export const CAPS3D = ['strength', 'recovery', 'power', 'aerobic', 'injury', 'metabolic'] as const;
export type Cap3d = (typeof CAPS3D)[number];

/** Names as the drawn map prints them. */
export const SYS_LABEL: Record<string, string> = {
  calcium: 'Calcium signalling', hormones: 'Hormonal milieu', mito: 'Mitochondrial dynamics', mapk: 'MAPK/ERK', mtor: 'mTOR',
  pi3k: 'PI3K/AKT', nfkb: 'NF-κB', autophagy: 'Autophagy', sirtuins: 'Sirtuins', nrf2: 'Nrf2', foxo: 'FOXO', nad: 'NAD⁺ metabolism',
  hif: 'HIF', redox: 'Redox balance', ampk: 'AMPK', telomeres: 'Telomeres', p53: 'p53 / DNA damage', epigenome: 'Epigenetic regulation'
};
export const CAT_LABEL: Record<number, string> = {
  1: 'Energy metabolism', 2: 'Hormonal', 3: 'Inflammation', 9: 'Cell homeostasis', 10: 'Myokines', 19: 'Epigenetic', 22: 'Neuromuscular',
  23: 'Mito & aerobic', 24: 'Tendon & cartilage', 25: 'Autonomic & recovery', 27: 'Muscle protein', 28: 'Glycaemic control',
  29: 'Vascular', 30: 'Antioxidant', 31: 'Senescence'
};
export const CAP_WORD: Record<Cap3d, string> = { strength: 'Strength', recovery: 'Recovery', power: 'Athletic Drive', aerobic: 'Aerobic', injury: 'Injury', metabolic: 'Metabolic' };

export interface CapGraph {
  id: Cap3d;
  name: string;
  systems: string[];
  cats: number[];
  /** [from, to]: 'c' the capacity, 's:<id>' a system, 'k:<id>' a category. */
  edges: [string, string][];
}

export function capGraph(id: Cap3d): CapGraph {
  const c = CAPACITIES.find((x) => x.id === id)!;
  const links = capacityLinks(c);
  const cats = links.map((l) => l.id);
  const systems = c.systems.filter((s) => s in SYS_LABEL);
  const edges: [string, string][] = systems.map((s) => ['c', `s:${s}`]);
  for (const s of systems) if (cats.includes(SYSTEM_CATEGORY[s]!)) edges.push([`s:${s}`, `k:${SYSTEM_CATEGORY[s]}`]);
  // A category the capacity is measured by directly, with no system leading to it, links to the capacity itself.
  for (const k of cats) if (!edges.some(([, to]) => to === `k:${k}`)) edges.push(['c', `k:${k}`]);
  return { id, name: c.name, systems, cats, edges };
}

export function supports3d(): boolean {
  try {
    if (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
    const c = document.createElement('canvas');
    return !!c.getContext('webgl2');
  } catch {
    return false;
  }
}

// ---------- maths ----------
type V3 = [number, number, number];
const TAU = Math.PI * 2;
const ease = (u: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, u)), 3);

function perspective(fov: number, aspect: number, near: number, far: number): Float32Array {
  const f = 1 / Math.tan(fov / 2), nf = 1 / (near - far);
  return new Float32Array([f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) * nf, -1, 0, 0, 2 * far * near * nf, 0]);
}
function mul(a: Float32Array, b: Float32Array): Float32Array {
  const o = new Float32Array(16);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + j]! * b[i * 4 + k]!; o[i * 4 + j] = s; }
  return o;
}
const rotY = (a: number) => new Float32Array([Math.cos(a), 0, -Math.sin(a), 0, 0, 1, 0, 0, Math.sin(a), 0, Math.cos(a), 0, 0, 0, 0, 1]);
const rotX = (a: number) => new Float32Array([1, 0, 0, 0, 0, Math.cos(a), Math.sin(a), 0, 0, -Math.sin(a), Math.cos(a), 0, 0, 0, 0, 1]);
const move3 = (x: number, y: number, z: number) => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1]);
/** Camera above and in front, looking at the middle ring, the scene turned by `yaw`. */
function view(yaw: number): Float32Array {
  return mul(move3(0, 0.12, -5.1), mul(rotX(0.24), rotY(yaw)));
}
function project(m: Float32Array, p: V3): [number, number, number] {
  const x = m[0]! * p[0] + m[4]! * p[1] + m[8]! * p[2] + m[12]!;
  const y = m[1]! * p[0] + m[5]! * p[1] + m[9]! * p[2] + m[13]!;
  const w = m[3]! * p[0] + m[7]! * p[1] + m[11]! * p[2] + m[15]!;
  return [x / w, y / w, w];
}

// ---------- layout ----------
const TIER = { cap: { y: 1.02, r: 1.0 }, sys: { y: 0.08, r: 1.38 }, cat: { y: -0.86, r: 1.52 } };
interface Node { key: string; tier: 'cap' | 'sys' | 'cat'; label: string; a: number; from: number; lit: boolean }

/** Every node of the six capacities; the chosen capacity's systems and categories fanned out in front of it. */
function layout(g: CapGraph, prev: Map<string, Node> | null): Map<string, Node> {
  const out = new Map<string, Node>();
  const capA = (i: number) => (i / CAPS3D.length) * TAU;
  const ci = CAPS3D.indexOf(g.id);
  CAPS3D.forEach((id, i) => out.set(`cap:${id}`, { key: `cap:${id}`, tier: 'cap', label: CAP_WORD[id], a: capA(i), from: prev?.get(`cap:${id}`)?.a ?? capA(i), lit: id === g.id }));
  const allSys = [...new Set(CAPS3D.flatMap((id) => capGraph(id).systems))];
  const allCat = [...new Set(CAPS3D.flatMap((id) => capGraph(id).cats))];
  const fan = (lit: string[], all: string[], spread: number, tier: 'sys' | 'cat', label: (k: string) => string, key: (k: string) => string) => {
    const centre = capA(ci);
    lit.forEach((k, i) => {
      const a = centre + (lit.length === 1 ? 0 : (i / (lit.length - 1) - 0.5) * spread);
      out.set(key(k), { key: key(k), tier, label: label(k), a, from: prev?.get(key(k))?.a ?? a, lit: true });
    });
    const rest = all.filter((k) => !lit.includes(k));
    rest.forEach((k, i) => {
      const a = centre + spread / 2 + ((i + 1) / (rest.length + 1)) * (TAU - spread);
      out.set(key(k), { key: key(k), tier, label: label(k), a, from: prev?.get(key(k))?.a ?? a, lit: false });
    });
  };
  // the systems in the order the categories they lead to sit, so their links do not cross
  const sysOrder = [...g.systems].sort((x, y) => {
    const ix = g.cats.indexOf(SYSTEM_CATEGORY[x]!), iy = g.cats.indexOf(SYSTEM_CATEGORY[y]!);
    return (ix < 0 ? 99 : ix) - (iy < 0 ? 99 : iy);
  });
  fan(sysOrder, allSys, 2.1, 'sys', (k) => SYS_LABEL[k] ?? k, (k) => `sys:${k}`);
  fan(g.cats.map(String), allCat.map(String), 2.3, 'cat', (k) => CAT_LABEL[+k] ?? k, (k) => `cat:${k}`);
  return out;
}

function posOf(n: Node, u: number): V3 {
  // shortest way round from the old angle to the new
  let d = n.a - n.from;
  d = ((d + Math.PI) % TAU + TAU) % TAU - Math.PI;
  const a = n.from + d * ease(u);
  const t = TIER[n.tier];
  return [Math.sin(a) * t.r, t.y, Math.cos(a) * t.r];
}

// ---------- WebGL ----------
const VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 p; layout(location=1) in vec4 c; layout(location=2) in vec2 s;
uniform mat4 M; uniform float dpr, time, grow;
out vec4 C; out float F;
void main(){
  vec4 q = M * vec4(p, 1.);
  gl_Position = q;
  float depth = clamp((q.w - 4.0) / 3.0, 0., 1.);   // 0 near, 1 far
  float pulse = s.y < 0. ? 1. : .45 + 1.6 * exp(-24. * pow(fract(time * .28 - s.y) - .5, 2.));
  float show = s.y < 0. ? grow : smoothstep(s.y * .55, s.y * .55 + .08, grow * .9);
  gl_PointSize = s.x * dpr * (5.8 / q.w);
  C = vec4(c.rgb, c.a * mix(1., .35, depth) * pulse * show);
  F = s.x;
}`;
const FS = `#version 300 es
precision highp float;
in vec4 C; in float F; out vec4 o;
void main(){
  float d = length(gl_PointCoord - .5) * 2.;
  if (d > 1.) discard;
  float core = smoothstep(.55, .0, d), halo = pow(1. - d, 2.2) * .55;
  float k = F > 9. ? core + halo : core * .9 + halo * .4;
  float a = clamp(k * C.a * 1.5, 0., 1.);
  o = vec4(C.rgb * a, a);
}`;

const GOLD: [number, number, number] = [0.96, 0.7, 0.26];
const CYAN: [number, number, number] = [0.23, 0.83, 0.85];
const DIM: [number, number, number] = [0.42, 0.56, 0.68];

export interface Map3d {
  setCap(id: Cap3d): void;
  stop(): void;
}

export function startMap3d(canvas: HTMLCanvasElement, labels: HTMLElement, first: Cap3d): Map3d | null {
  const gl = canvas.getContext('webgl2', { antialias: true, alpha: true });
  if (!gl) return null;
  const sh = (t: number, src: string) => {
    const o = gl.createShader(t)!;
    gl.shaderSource(o, src);
    gl.compileShader(o);
    if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o) ?? 'shader');
    return o;
  };
  const prog = gl.createProgram()!;
  gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS));
  gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
  const U = (n: string) => gl.getUniformLocation(prog, n);
  const uM = U('M'), uDpr = U('dpr'), uTime = U('time'), uGrow = U('grow');
  const buf = gl.createBuffer();
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  const STRIDE = 9 * 4;
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, STRIDE, 0);
  gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, STRIDE, 12);
  gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 2, gl.FLOAT, false, STRIDE, 28);

  let graph = capGraph(first);
  let nodes = layout(graph, null);
  let since = performance.now();
  let start = -1;
  let yaw = -(CAPS3D.indexOf(first) / CAPS3D.length) * TAU, yawFrom = yaw;
  let drag = 0, dragX: number | null = null;
  let raf = 0, running = true, visible = true;
  const spans = new Map<string, HTMLSpanElement>();
  const sizes = new Map<HTMLElement, [number, number]>();
  let data: Float32Array | null = null, count = 0, built = -1, last = 0;
  const pos = new Map<string, V3>();

  const syncLabels = () => {
    for (const [k, el] of spans) if (!nodes.get(k)?.lit) { el.remove(); spans.delete(k); sizes.delete(el); }
    for (const n of nodes.values()) {
      if (!n.lit || n.tier === 'cap' || spans.has(n.key)) continue;
      const el = document.createElement('span');
      el.className = `w3d__lab w3d__lab--${n.tier}`;
      el.textContent = n.label;
      labels.append(el);
      spans.set(n.key, el);
      sizes.set(el, [el.offsetWidth, el.offsetHeight || 14]);
    }
  };
  syncLabels();

  const frame = (now: number) => {
    raf = 0;
    if (!running) return;
    // at most 30 frames a second; 15 once it has grown in and nothing moves but the slow turn
    const calm = start >= 0 && now - start > 8000 && now - since > 2000 && dragX === null;
    if (now - last < (calm ? 66 : 32)) { if (visible) raf = requestAnimationFrame(frame); return; }
    last = now;
    if (start < 0) { start = now; since = now; }
    const t = (now - start) / 1000, u = Math.min(1, (now - since) / 900), grow = Math.min(1, (now - start) / 1600);
    const w = canvas.clientWidth, h = canvas.clientHeight, dpr = Math.min(2, window.devicePixelRatio || 1);
    if (canvas.width !== Math.round(w * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
    gl.viewport(0, 0, canvas.width, canvas.height);
    const target = -(CAPS3D.indexOf(graph.id) / CAPS3D.length) * TAU;
    let dy = target - yawFrom;
    dy = ((dy + Math.PI) % TAU + TAU) % TAU - Math.PI;
    if (dragX === null) drag *= 0.96;
    yaw = yawFrom + dy * ease(u) + 0.16 * Math.sin(t * 0.22) + drag;
    const M = mul(perspective(0.72, w / h, 0.1, 20), view(yaw));

    // points: rings, links sampled along gentle arcs, nodes. Built again only while the nodes move; turning is the matrix.
    const pts: number[] = [];
    const rebuild = built < 1 || u < 1;
    if (rebuild) for (const n of nodes.values()) pos.set(n.key, posOf(n, u));
    const push = (p: V3, c: [number, number, number], a: number, size: number, phase: number) => pts.push(p[0], p[1], p[2], c[0], c[1], c[2], a, size, phase);
    if (rebuild) {
    // faint rings
    for (const tier of ['cap', 'sys', 'cat'] as const) for (let i = 0; i < 72; i++) {
      const a = (i / 72) * TAU, r = TIER[tier].r;
      push([Math.sin(a) * r, TIER[tier].y, Math.cos(a) * r], DIM, 0.22, 2.2, -1);
    }
    const key = (e: string) => (e === 'c' ? `cap:${graph.id}` : e.startsWith('s:') ? `sys:${e.slice(2)}` : `cat:${e.slice(2)}`);
    graph.edges.forEach(([a, b], ei) => {
      const p0 = pos.get(key(a)), p1 = pos.get(key(b));
      if (!p0 || !p1) return;
      const gold = a === 'c';
      const mid: V3 = [(p0[0] + p1[0]) * 0.62, (p0[1] + p1[1]) / 2, (p0[2] + p1[2]) * 0.62];
      const N = 34;
      for (let i = 0; i <= N; i++) {
        const s = i / N, q = 1 - s;
        const p: V3 = [q * q * p0[0] + 2 * q * s * mid[0] + s * s * p1[0], q * q * p0[1] + 2 * q * s * mid[1] + s * s * p1[1], q * q * p0[2] + 2 * q * s * mid[2] + s * s * p1[2]];
        push(p, gold ? GOLD : CYAN, gold ? 0.6 : 0.5, 4.6, (s + ei * 0.07) % 1);
      }
    });
    for (const n of nodes.values()) {
      const p = pos.get(n.key)!;
      const c = n.tier === 'cap' ? (n.lit ? GOLD : DIM) : n.lit ? (n.tier === 'cat' ? GOLD : CYAN) : DIM;
      push(p, c, n.lit ? 1 : 0.4, n.lit ? (n.tier === 'cap' ? 40 : 20) : 9, -1);
    }
    data = new Float32Array(pts);
    count = pts.length / 9;
    built = u;
    }
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.useProgram(prog);
    gl.uniformMatrix4fv(uM, false, M);
    gl.uniform1f(uDpr, dpr);
    gl.uniform1f(uTime, t);
    gl.uniform1f(uGrow, grow);
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    if (rebuild && data) gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
    gl.drawArrays(gl.POINTS, 0, count);

    // the chosen capacity's labels, where their points are (the capacity buttons stay still, above the drawing)
    // labels under their point, or above it when that would overlap one already placed; faded if both would
    const placed: { l: number; r: number; t: number; b: number }[] = [];
    const hit = (q: { l: number; r: number; t: number; b: number }) => placed.some((o) => q.l < o.r && q.r > o.l && q.t < o.b && q.b > o.t);
    const items = [...spans].map(([k, el]) => ({ el, p: project(M, pos.get(k)!) })).sort((a, b) => a.p[2] - b.p[2]);
    for (const { el, p } of items) {
      const [x, y, wq] = p;
      const depth = Math.min(1, Math.max(0, (wq - 4.0) / 3));
      const [bw, bh] = sizes.get(el) ?? [60, 14];
      const cx = Math.min(w - bw / 2 - 4, Math.max(bw / 2 + 4, ((x + 1) / 2) * w)), cy = ((1 - y) / 2) * h;
      const below = { l: cx - bw / 2, r: cx + bw / 2, t: cy + 8, b: cy + 8 + bh };
      const above = { l: below.l, r: below.r, t: cy - 8 - bh, b: cy - 8 };
      const rect = !hit(below) ? below : !hit(above) ? above : below;
      const clash = rect === below && hit(below);
      placed.push(rect);
      el.style.transform = `translate(${rect.l}px, ${rect.t}px)`;
      el.style.opacity = String((clash ? 0.3 : 1 - depth * 0.75) * grow);
    }
    if (running && visible) raf = requestAnimationFrame(frame);
  };

  const io = new IntersectionObserver(([e]) => {
    visible = !!e?.isIntersecting && !document.hidden;
    if (visible && !raf) raf = requestAnimationFrame(frame);
  });
  io.observe(canvas);
  const onVis = () => {
    visible = !document.hidden;
    if (visible && !raf) raf = requestAnimationFrame(frame);
  };
  document.addEventListener('visibilitychange', onVis);
  const down = (e: PointerEvent) => { dragX = e.clientX; };
  const move = (e: PointerEvent) => { if (dragX === null) return; drag = Math.max(-1.6, Math.min(1.6, drag + (e.clientX - dragX) * 0.008)); dragX = e.clientX; };
  const up = () => { dragX = null; };
  canvas.addEventListener('pointerdown', down);
  window.addEventListener('pointermove', move);
  window.addEventListener('pointerup', up);
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); running = false; });
  // start once the page has settled, so the first screen paints first
  const begin = () => { if (running && !raf) raf = requestAnimationFrame(frame); };
  const idle = (window as Window & { requestIdleCallback?: (f: () => void, o?: { timeout: number }) => number }).requestIdleCallback;
  if (idle) idle(begin, { timeout: 800 });
  else setTimeout(begin, 300);

  return {
    setCap(id) {
      if (id === graph.id) return;
      const target = -(CAPS3D.indexOf(graph.id) / CAPS3D.length) * TAU;
      yawFrom = target;
      graph = capGraph(id);
      // move from where every node is drawn now
      const u = Math.min(1, (performance.now() - since) / 900);
      const now = new Map<string, Node>();
      for (const n of nodes.values()) now.set(n.key, { ...n, a: lerpAngle(n, u) });
      nodes = layout(graph, now);
      since = performance.now();
      built = -1;
      syncLabels();
      if (!raf && running) raf = requestAnimationFrame(frame);
    },
    stop() {
      running = false;
      cancelAnimationFrame(raf);
      io.disconnect();
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      for (const el of spans.values()) el.remove();
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    }
  };
}

function lerpAngle(n: Node, u: number): number {
  let d = n.a - n.from;
  d = ((d + Math.PI) % TAU + TAU) % TAU - Math.PI;
  return n.from + d * ease(u);
}
