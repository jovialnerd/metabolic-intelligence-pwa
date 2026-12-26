import { useEffect, useRef, useState } from 'preact/hooks';
import type { SkinCheck as Check, SkinDrivers, SkinSession, SunBand } from '../data/db';
import { personalDb } from '../data/personal';
import { touch } from '../data/settings';
import { MODEL_PATH, ModelMissing, openFace, type FaceSource } from '../skin/face';
import { allPass, alignTransform, baselineState, CROP, GATE, gates, median, type FaceResult, type GateResult } from '../skin/gates';
import { blobPixels } from '../skin/pixels';
import { NOISE, noiseBand, REGIONS, SIGN_FMT, SIGN_KEYS, SIGN_LABEL, SIGN_RULES, SIGN_STEP, signsOf, type SignKey } from '../skin/signs';
import { baselineOf, deleteCheck, latestSession, listChecks, photoOf, saveCheck, saveSession, setDrivers, setSigns } from '../skin/store';
import { Icon } from './TodayCards';
import { HeadIcon } from '../ui/head-icons';

/**
 * Markers › Bio-age › Skin check (Skin, Phases 1 and 2, staging): the capture protocol, a live camera with quality
 * gates that take the photo when every one passes, the aligned face crop, the first three checks as your baseline,
 * the four sign measures, the weekly three taps, and a repeat-capture session that measures your noise. No cards
 * or age yet (Phases 3 and 4). Everything stays on this phone.
 */

type Stage = 'intro' | 'loading' | 'live' | 'review' | 'taps' | 'error';
type Mode = 'check' | 'repeat';
/**
 * Spike measures. warmMs: the first detection call, where a browser may compile its GPU programs. faceMs: from the
 * camera's first frame to the first face found. detectMs and slowMs: median and slowest detection over the last 60
 * frames with a face (warm-up left out). frameMs: median of the whole frame's work (detection, light and sharpness).
 */
interface Measures {
  detector: string; delegate?: string; loadMs?: number; warmMs?: number; faceMs?: number;
  detectMs?: number; slowMs?: number; frameMs?: number; frame?: string; modelCached?: boolean;
}
/** A detection call slower than this is the detector still warming up, not a missing face. */
const WARMING_MS = 400;
/** Repeat mode: frames with a check failing (face away, phone lowered) before the next photo may be taken. */
const AWAY_FRAMES = 15;
const SESSION_MS = 30 * 60 * 1000;

const SUN: { id: SunBand; label: string }[] = [
  { id: '0', label: 'None' },
  { id: 'lt1', label: 'Under 1 h' },
  { id: '1-3', label: '1–3 h' },
  { id: '3-6', label: '3–6 h' },
  { id: 'gt6', label: 'Over 6 h' }
];
const SYMPTOMS = ['dry', 'oily', 'irritated'];

const pad = (n: number) => String(n).padStart(2, '0');
const nowLocal = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`; };
const when = (s: string) => new Date(s).toLocaleString(undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const ms = (x?: number) => (x === undefined ? '—' : `${x} ms`);
const FMT = SIGN_FMT;
const STEP = SIGN_STEP;
const signLine = (c: Check) => (c.signs ? SIGN_KEYS.map((k) => `${SIGN_LABEL[k]} ${FMT[k](c.signs![k])}`).join(' · ') : 'Reading the signs…');
const driverLine = (d?: SkinDrivers) => {
  if (!d) return '';
  const out = [];
  if (d.sun) out.push(`Sun ${SUN.find((s) => s.id === d.sun)!.label}`);
  if (d.spfDays !== undefined) out.push(`SPF ${d.spfDays} of 7`);
  if (d.symptoms.length) out.push(d.symptoms.join(', '));
  return out.join(' · ');
};
const OK = 'M5 12.5l4.5 4.5L19 7.5';
const DOT = 'M12 8v5M12 16.5v.1';

function GateList({ list, live }: { list: GateResult[]; live: string }) {
  return (
    <>
      <ul class="skin-gates" data-testid="skin-gates">
        {list.map((g) => (
          <li key={g.id} class={g.ok ? 'skin-gate skin-gate--ok' : 'skin-gate'} data-testid={`gate-${g.id}`}>
            <Icon d={g.ok ? OK : DOT} size={18} /><span>{g.ok ? '' : 'To fix: '}{g.say}</span>
          </li>
        ))}
      </ul>
      <p class="sr-only" aria-live="polite">{live}</p>
    </>
  );
}

function Thumb({ check }: { check: Check }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let u: string | null = null;
    void photoOf(personalDb(), check).then((b) => { if (b) { u = URL.createObjectURL(b); setUrl(u); } });
    return () => { if (u) URL.revokeObjectURL(u); };
  }, [check.id]);
  return url ? <img class="skin-thumb" src={url} alt={`Face crop, ${when(check.date)}`} width={64} height={64} /> : <span class="skin-thumb" aria-hidden="true" />;
}

/** Where each sign is read, drawn over the crop. */
function Regions() {
  return (
    <svg class="skin-regions" viewBox="0 0 1 1" preserveAspectRatio="none" aria-hidden="true" data-testid="skin-regions">
      {Object.entries(REGIONS).map(([id, [x0, y0, x1, y1]]) => <rect key={id} x={x0} y={y0} width={x1 - x0} height={y1 - y0} vector-effect="non-scaling-stroke" />)}
    </svg>
  );
}

function NoiseCard({ session, baseline, onStart }: { session: SkinSession | null; baseline: Record<SignKey, number> | null; onStart: () => void }) {
  return (
    <section class="card fcard" data-testid="skin-noise">
      <span class="fcard__head">
        <span class="fcard__title"><HeadIcon f="age" />Your Noise</span>
        <span class="fcard__more">{session ? `${session.values.length} photos, ${when(session.startedAt)}` : 'not measured yet'}</span>
      </span>
      {!session && (
        <span class="small">
          How much do the signs move between photos taken minutes apart? Take {NOISE.sessionCaptures} in a row, lowering the phone between
          each. The spread sets the smallest change worth reporting, and drops any sign too noisy to follow. About 5 minutes, in your usual place and light.
        </span>
      )}
      {session && (
        <div class="tablewrap">
          <table class="skin-noise">
            <thead><tr><th scope="col">Sign</th><th scope="col">Typical</th><th scope="col">Smallest change</th><th scope="col">Followed</th></tr></thead>
            <tbody>
              {SIGN_KEYS.map((k) => {
                const b = noiseBand(k, session.values.map((v) => v[k]));
                return (
                  <tr key={k} data-testid={`noise-${k}`}>
                    <th scope="row">{SIGN_LABEL[k]}</th>
                    <td>{Number.isFinite(b.mean) ? FMT[k](b.mean) : '—'}</td>
                    <td>{Number.isFinite(b.step) ? STEP[k](b.step) : '—'}</td>
                    <td>{b.keep ? 'Yes' : 'No'}<span class="small skin-why">{b.why}</span></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {baseline && (
        <p class="small" data-testid="skin-baseline-values">
          Baseline, your first 3 checks: {SIGN_KEYS.map((k) => `${SIGN_LABEL[k]} ${FMT[k](baseline[k])}`).join(' · ')}
        </p>
      )}
      <button class="btn btn--block" type="button" onClick={onStart} data-testid="skin-repeat">{session ? 'Measure again' : 'Measure your noise'}</button>
    </section>
  );
}

export function SkinCheck() {
  const [stage, setStage] = useState<Stage>('intro');
  const [mode, setMode] = useState<Mode>('check');
  const [error, setError] = useState('');
  const [list, setList] = useState<GateResult[]>([]);
  const [live, setLive] = useState('');
  const [hold, setHold] = useState(0);
  const [crop, setCrop] = useState<{ url: string; blob: Blob; gates: GateResult[]; w: number; h: number } | null>(null);
  const [showRegions, setShowRegions] = useState(false);
  const [checks, setChecks] = useState<Check[] | null>(null);
  const [session, setSession] = useState<SkinSession | null>(null);
  const [confirm, setConfirm] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [tapsFor, setTapsFor] = useState<number | null>(null);
  const [taps, setTaps] = useState<SkinDrivers>({ symptoms: [] });
  const [repeatN, setRepeatN] = useState(0);
  const [m, setM] = useState<Measures>({ detector: '' });
  const video = useRef<HTMLVideoElement>(null);
  const run = useRef<{ stream?: MediaStream; face?: FaceSource; raf?: number; stop?: boolean }>({});
  const modeRef = useRef<Mode>('check');
  const sess = useRef<{ start: string; t0: number; values: Record<SignKey, number>[] } | null>(null);
  const backfilled = useRef(false);

  const reload = async () => {
    const db = personalDb();
    const [cs, s] = await Promise.all([listChecks(db), latestSession(db, SIGN_RULES)]);
    setChecks(cs);
    setSession(s);
    // Checks from before Phase 2, or read under older rules: read their signs from the stored crop once.
    if (!backfilled.current) {
      backfilled.current = true;
      let n = 0;
      for (const c of cs) {
        if (c.signs?.rules === SIGN_RULES || c.id === undefined) continue;
        const blob = await photoOf(db, c);
        if (!blob) continue;
        await setSigns(db, c.id, signsOf(await blobPixels(blob)));
        n++;
      }
      if (n) { setChecks(await listChecks(db)); touch(); }
    }
  };
  // ignoreVary: a host that sends a Vary header (Accept-Encoding, User-Agent) would otherwise hide the saved copy
  // from this lookup, though the service worker still finds it offline.
  const checkSaved = () => {
    if (typeof caches === 'undefined') return;
    void caches.match(MODEL_PATH, { ignoreVary: true, ignoreSearch: true })
      .then((r) => setM((x) => ({ ...x, modelCached: !!r }))).catch(() => {});
  };
  useEffect(() => {
    void reload();
    checkSaved();
    return stop;
  }, []);

  function stop() {
    const r = run.current;
    r.stop = true;
    if (r.raf) cancelAnimationFrame(r.raf);
    r.stream?.getTracks().forEach((t) => t.stop());
    r.face?.close();
    run.current = {};
  }

  async function start(next: Mode) {
    modeRef.current = next;
    setMode(next);
    if (next === 'repeat') { sess.current = { start: nowLocal(), t0: Date.now(), values: [] }; setRepeatN(0); }
    setStage('loading');
    setError('');
    let face: FaceSource;
    try {
      face = await openFace();
    } catch (e) {
      setError(e instanceof ModelMissing ? 'The face model is not on this site yet, so the check cannot start. Upload face_landmarker.task to the site’s models folder (see the release notes).'
        : `The face detector could not start in this browser (${(e as Error).message || 'error'}).`);
      setStage('error');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 960 } }, audio: false });
      run.current = { stream, face };
      setM((x) => ({ ...x, detector: face.info.kind, delegate: face.info.delegate, loadMs: face.info.loadMs }));
      checkSaved();
      setStage('live');
    } catch (e) {
      face.close();
      stop();
      const name = (e as { name?: string }).name;
      setError(name === 'NotAllowedError' ? 'Camera access is off. Allow the camera for this site in your browser’s settings, then tap Start camera again.'
        : name === 'NotFoundError' ? 'No front camera was found on this device.'
        : `The camera could not start (${name ?? 'error'}).`);
      setStage('error');
    }
  }

  // The live loop: detect, run the gates on the same frame, and take the photo after GATE.holdFrames passes in a row.
  // In repeat mode the camera stays on: after each photo the phone must be lowered (AWAY_FRAMES failing) before the next.
  useEffect(() => {
    if (stage !== 'live') return;
    const v = video.current!;
    const r = run.current;
    r.stop = false;
    v.srcObject = r.stream!;
    void v.play().catch(() => {});
    const small = document.createElement('canvas');
    const sctx = small.getContext('2d', { willReadFrequently: true })!;
    setM((x) => ({ ...x, warmMs: undefined, faceMs: undefined, detectMs: undefined, slowMs: undefined, frameMs: undefined }));
    let n = 0, held = 0, said = '', t0 = 0, warm = 0, faceAt = 0, faces = 0, armed = true, away = 0;
    const det: number[] = [], whole: number[] = [];
    const keep = (a: number[], x: number) => { a.push(x); if (a.length > 60) a.shift(); };
    const tick = () => {
      if (r.stop) return;
      const repeat = modeRef.current === 'repeat';
      if (repeat && sess.current && Date.now() - sess.current.t0 > SESSION_MS) { void finishRepeat(); return; }
      if (v.readyState >= 2 && v.videoWidth) {
        const t = performance.now();
        if (!t0) t0 = t;
        const face = r.face!.detect(v, t);
        const d = performance.now() - t;
        n++;
        if (n === 1) warm = Math.round(d);
        if (face && !faceAt) faceAt = Math.round(performance.now() - t0);
        const w = 480, h = Math.round((v.videoHeight / v.videoWidth) * w);
        small.width = w; small.height = h;
        sctx.drawImage(v, 0, 0, w, h);
        const g = gates(face, sctx.getImageData(0, 0, w, h));
        setList(g);
        const pass = allPass(g);
        if (repeat && !armed) {
          away = pass ? 0 : away + 1;
          if (away >= AWAY_FRAMES) armed = true;
        }
        held = pass && armed ? held + 1 : 0;
        setHold(held);
        const bad = g.find((x) => !x.ok);
        const say = d > WARMING_MS ? 'Getting the face detector ready…'
          : !armed ? 'Got it. Lower the phone, then aim again'
          : bad ? bad.say : 'Hold still';
        if (say !== said) { said = say; setLive(say); }
        // The first frame with a face is left out too: the landmark model first runs, and may warm up, there.
        if (face && ++faces > 1) { keep(det, d); keep(whole, performance.now() - t); }
        const done = held >= GATE.holdFrames && !!face;
        if (n === 1 || n % 15 === 0 || (face && faces <= 2) || done) {
          setM((x) => ({
            ...x, warmMs: warm, faceMs: faceAt || undefined, frame: `${v.videoWidth}×${v.videoHeight}`,
            ...(det.length ? { detectMs: Math.round(median(det)), slowMs: Math.round(Math.max(...det)), frameMs: Math.round(median(whole)) } : {})
          }));
        }
        if (done && !repeat) { void take(v, face!); return; }
        if (done) { armed = false; away = 0; held = 0; void addRepeat(v, face!); }
      }
      r.raf = requestAnimationFrame(tick);
    };
    r.raf = requestAnimationFrame(tick);
    return () => { r.stop = true; if (r.raf) cancelAnimationFrame(r.raf); };
  }, [stage]);

  /** The aligned 512 × 512 crop of this frame as a JPEG, and (for a weekly check) the gates on the full frame. */
  async function cropOf(v: HTMLVideoElement, face: FaceResult, withGates: boolean) {
    const W = v.videoWidth, H = v.videoHeight;
    const full = document.createElement('canvas');
    full.width = W; full.height = H;
    const fctx = full.getContext('2d', { willReadFrequently: true })!;
    fctx.drawImage(v, 0, 0, W, H);
    const g = withGates ? gates(face, fctx.getImageData(0, 0, W, H)) : [];
    const out = document.createElement('canvas');
    out.width = out.height = CROP.size;
    const octx = out.getContext('2d')!;
    octx.setTransform(...alignTransform(face.landmarks, W, H));
    octx.drawImage(full, 0, 0);
    const blob = await new Promise<Blob>((res, rej) => out.toBlob((b) => (b ? res(b) : rej(new Error('encode'))), 'image/jpeg', 0.92));
    return { blob, g, W, H };
  }

  async function take(v: HTMLVideoElement, face: FaceResult) {
    const { blob, g, W, H } = await cropOf(v, face, true);
    stop();
    setCrop({ url: URL.createObjectURL(blob), blob, gates: g, w: W, h: H });
    setStage('review');
  }

  /** Repeat mode: read the signs from this photo's crop (the same JPEG path as a weekly check), keep only the numbers. */
  async function addRepeat(v: HTMLVideoElement, face: FaceResult) {
    const s = sess.current;
    if (!s) return;
    const { blob } = await cropOf(v, face, false);
    const sg = signsOf(await blobPixels(blob));
    if (sess.current !== s) return;
    s.values.push({ lines: sg.lines, texture: sg.texture, spots: sg.spots, redness: sg.redness });
    setRepeatN(s.values.length);
    if (s.values.length >= NOISE.sessionCaptures) await finishRepeat();
  }

  async function finishRepeat() {
    const s = sess.current;
    sess.current = null;
    stop();
    if (s && s.values.length >= NOISE.minCaptures) {
      await saveSession(personalDb(), { startedAt: s.start, endedAt: nowLocal(), rules: SIGN_RULES, values: s.values, app: __APP_VERSION__ });
      touch();
    }
    modeRef.current = 'check';
    setMode('check');
    setStage('intro');
    await reload();
  }

  async function keep() {
    if (!crop || busy) return;
    setBusy(true);
    const val = (id: string) => Number((crop.gates.find((x) => x.id === id)?.value ?? 0).toFixed(3));
    const signs = signsOf(await blobPixels(crop.blob));
    const id = await saveCheck(personalDb(), {
      date: nowLocal(),
      gates: { eyeSpan: val('distance'), turn: val('pose'), lightRatio: val('light'), sharpness: val('sharpness') },
      frame: { w: crop.w, h: crop.h },
      detector: m.detector === 'mediapipe' ? `mediapipe ${m.delegate ?? ''}`.trim() : m.detector,
      app: __APP_VERSION__,
      signs
    }, crop.blob);
    touch();
    URL.revokeObjectURL(crop.url);
    setCrop(null);
    setBusy(false);
    setTaps({ symptoms: [] });
    setTapsFor(id);
    setStage('taps');
  }

  async function saveTaps(skip: boolean) {
    if (tapsFor !== null && !skip) { await setDrivers(personalDb(), tapsFor, taps); touch(); }
    setTapsFor(null);
    setStage('intro');
    await reload();
  }

  function retake() {
    if (crop) URL.revokeObjectURL(crop.url);
    setCrop(null);
    void start('check');
  }

  const base = baselineState(checks?.length ?? 0);
  const baseline = checks ? baselineOf(checks, SIGN_RULES) : null;
  const n = repeatN;
  return (
    <main class="screen" data-testid="skin-check">
      <header class="subhead">
        <a class="iconbtn" href="#/markers/bioage/skin" aria-label="Back to Skin"><Icon d="M15 5l-7 7 7 7" size={22} /></a>
      </header>
      <h1 class="picktitle">Skin check</h1>
      <p class="small">In development: your weekly check, your noise and every check so far. The Skin page shows where your skin stands. The photo never leaves this phone.</p>

      {stage === 'intro' || stage === 'error' ? (
        <>
          <section class="card fcard" data-testid="skin-protocol">
            <span class="fcard__title"><HeadIcon f="age" />The Same Way Every Week</span>
            <ol class="skin-steps">
              <li>Same place and time of day, with the light falling square on your face: a window in front of you, or the same lamp.</li>
              <li>Glasses off, hair off your forehead, no cream for an hour before.</li>
              <li>Shaved or not, the same way each week.</li>
              <li>Phone at eye level, at arm’s length. The photo is taken when every check below passes.</li>
            </ol>
            {error && <p class="alertbox" role="alert" data-testid="skin-error">{error}</p>}
            <button class="btn btn--primary btn--block" type="button" onClick={() => void start('check')} data-testid="skin-start">Start camera</button>
          </section>
          <NoiseCard session={session} baseline={baseline} onStart={() => void start('repeat')} />
          <section class="card fcard" data-testid="skin-history">
            <span class="fcard__head">
              <span class="fcard__title"><HeadIcon f="age" />Your Checks</span>
              <span class="fcard__more" data-testid="skin-baseline">{base.done ? 'Baseline set' : `Baseline: ${base.have} of ${base.need}`}</span>
            </span>
            {checks && checks.length === 0 && <span class="small">No checks yet. Your first three form the baseline that later checks are compared with.</span>}
            <ul class="skin-list">
              {(checks ?? []).map((c) => (
                <li key={c.id} data-testid="skin-item">
                  <Thumb check={c} />
                  <span class="skin-list__text">
                    <b>{when(c.date)}</b>
                    <span class="small" data-testid="skin-signs">{signLine(c)}</span>
                    {c.drivers && driverLine(c.drivers) && <span class="small" data-testid="skin-drivers">{driverLine(c.drivers)}</span>}
                  </span>
                  {confirm === c.id ? (
                    <span class="skin-list__confirm">
                      <button type="button" class="linkbtn" onClick={() => void deleteCheck(personalDb(), c.id!).then(() => { touch(); setConfirm(null); void reload(); })} data-testid="skin-delete-yes">Delete</button>
                      <button type="button" class="linkbtn" onClick={() => setConfirm(null)}>Keep</button>
                    </span>
                  ) : (
                    <button type="button" class="linkbtn" onClick={() => setConfirm(c.id!)} aria-label={`Delete the check of ${when(c.date)}`} data-testid="skin-delete">Delete</button>
                  )}
                </li>
              ))}
            </ul>
            <span class="small">Deleting a check deletes its photo. Photos stay out of your backup file.</span>
          </section>
        </>
      ) : null}

      {stage === 'loading' && <section class="card fcard" aria-busy="true" data-testid="skin-loading"><span class="small">Starting the camera and the face model…</span></section>}

      {stage === 'live' && (
        <section class="card fcard" data-testid="skin-live">
          {mode === 'repeat' && (
            <p class="skin-count" data-testid="skin-repeat-count">
              Noise session: photo {Math.min(n + 1, NOISE.sessionCaptures)} of {NOISE.sessionCaptures}. Lower the phone after each one.
            </p>
          )}
          <div class="skin-cam">
            <video ref={video} playsInline muted aria-label="Front camera" />
            <svg class="skin-oval" viewBox="0 0 300 400" preserveAspectRatio="none" aria-hidden="true"><ellipse cx="150" cy="190" rx="102" ry="138" /></svg>
            <span class="skin-say" aria-hidden="true" data-testid="skin-say">{live}</span>
            <span class="skin-hold" aria-hidden="true" style={{ width: `${Math.min(100, (hold / GATE.holdFrames) * 100)}%` }} />
          </div>
          <GateList list={list} live={live} />
          {mode === 'repeat' ? (
            <button class="btn btn--block" type="button" onClick={() => void finishRepeat()} data-testid="skin-cancel">
              {n >= NOISE.minCaptures ? `Stop and keep ${n} photos` : 'Stop'}
            </button>
          ) : (
            <button class="btn btn--block" type="button" onClick={() => { stop(); setStage('intro'); }} data-testid="skin-cancel">Cancel</button>
          )}
        </section>
      )}

      {stage === 'review' && crop && (
        <section class="card fcard" data-testid="skin-review">
          <span class="fcard__title"><HeadIcon f="age" />Your Face Crop</span>
          <div class="skin-cropwrap">
            <img class="skin-crop" src={crop.url} alt="The aligned face crop of this check" width={CROP.size} height={CROP.size} data-testid="skin-crop" />
            {showRegions && <Regions />}
          </div>
          <span class="small">Cut so your eyes land in the same place every week. The boxes show where the four signs are read.</span>
          <button class="btn btn--small" type="button" aria-pressed={showRegions} onClick={() => setShowRegions(!showRegions)} data-testid="skin-show-regions">
            {showRegions ? 'Hide the boxes' : 'Show where the signs are read'}
          </button>
          <button class="btn btn--primary btn--block" type="button" disabled={busy} onClick={() => void keep()} data-testid="skin-keep">{busy ? 'Reading the signs…' : 'Keep this check'}</button>
          <button class="btn btn--block" type="button" disabled={busy} onClick={retake} data-testid="skin-retake">Retake</button>
        </section>
      )}

      {stage === 'taps' && (
        <section class="card fcard" data-testid="skin-taps">
          <span class="fcard__title"><HeadIcon f="age" />This Week</span>
          <span class="small">Three taps, kept beside the signs. Skip any you are unsure of.</span>
          <div class="field">
            <span id="skin-sun">Hours in the sun this week</span>
            <div class="choice choice--3" role="group" aria-labelledby="skin-sun">
              {SUN.map((s) => (
                <button key={s.id} type="button" aria-pressed={taps.sun === s.id} onClick={() => setTaps({ ...taps, sun: taps.sun === s.id ? undefined : s.id })} data-testid={`sun-${s.id}`}>{s.label}</button>
              ))}
            </div>
          </div>
          <div class="field">
            <span id="skin-spf">Days with sunscreen, of 7</span>
            <div class="choice choice--4" role="group" aria-labelledby="skin-spf">
              {[0, 1, 2, 3, 4, 5, 6, 7].map((d) => (
                <button key={d} type="button" aria-pressed={taps.spfDays === d} onClick={() => setTaps({ ...taps, spfDays: taps.spfDays === d ? undefined : d })} data-testid={`spf-${d}`}>{d}</button>
              ))}
            </div>
          </div>
          <div class="field">
            <span id="skin-sym">Your skin this week (any)</span>
            <div class="choice choice--3" role="group" aria-labelledby="skin-sym">
              {SYMPTOMS.map((s) => {
                const on = taps.symptoms.includes(s);
                return (
                  <button key={s} type="button" aria-pressed={on} onClick={() => setTaps({ ...taps, symptoms: on ? taps.symptoms.filter((x) => x !== s) : [...taps.symptoms, s] })} data-testid={`sym-${s}`}>
                    {s[0]!.toUpperCase() + s.slice(1)}
                  </button>
                );
              })}
            </div>
          </div>
          <button class="btn btn--primary btn--block" type="button" onClick={() => void saveTaps(false)} data-testid="skin-taps-save">Save</button>
          <button class="btn btn--block" type="button" onClick={() => void saveTaps(true)} data-testid="skin-taps-skip">Skip</button>
        </section>
      )}

      <details class="card fcard skin-measures" data-testid="skin-measures" onToggle={(e) => { if ((e.currentTarget as HTMLDetailsElement).open) checkSaved(); }}>
        <summary>Spike measures</summary>
        <div class="facts">
          <span>Detector</span><span>{m.detector ? `${m.detector}${m.delegate ? ` (${m.delegate})` : ''}` : 'not started'}</span>
          <span>Model load</span><span>{ms(m.loadMs)}</span>
          <span>First detection</span><span>{ms(m.warmMs)}</span>
          <span>Face found after</span><span>{ms(m.faceMs)}</span>
          <span>Per frame, typical</span><span>{ms(m.detectMs)}</span>
          <span>Slowest recent frame</span><span>{ms(m.slowMs)}</span>
          <span>Whole frame, typical</span><span>{ms(m.frameMs)}</span>
          <span>Camera</span><span>{m.frame ?? '—'}</span>
          <span>Offline copy</span><span>{m.modelCached === undefined ? '—' : m.modelCached ? 'model saved on this phone' : 'not yet: open once online'}</span>
        </div>
      </details>
    </main>
  );
}
