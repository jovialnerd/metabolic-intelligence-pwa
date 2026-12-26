import { signal } from '@preact/signals';
import { useEffect, useRef, useState } from 'preact/hooks';
import { profile } from '../markers/profile';
import { defaultReviewMonday } from '../today/review-day';
import { useReview } from '../today/review-store';
import { easeOutCubic, shouldPlaySplash, SPLASH, SPLASH_OFF_KEY, SPLASH_SEEN_KEY, splashContext, splashPhase, type SplashPhase } from '../today/splash';
import { mondayOf, weekdayOf } from '../train/plan';
import { localDay } from '../ui/day';
import { lazyPart } from '../app/lazy';

// The credit above Tap to skip (Phase 17; 1.10.0-alpha.76), out of the start-up bundle: precached, it is there at once.
const Credit = lazyPart(() => import('../ui/Credit').then((m) => m.Credit), { quiet: true });
import { firstOpen, snapshotStatus, useDayType } from './TodayCards';

function initial(): boolean {
  try {
    return shouldPlaySplash(
      location.hash,
      matchMedia('(prefers-reduced-motion: reduce)').matches,
      localStorage.getItem(SPLASH_OFF_KEY) === 'off',
      sessionStorage.getItem(SPLASH_SEEN_KEY) !== null
    );
  } catch {
    return false;
  }
}

/** True while the opening splash is on screen. Set once at start; Today › Data can replay it. */
export const splashOn = signal(initial());

export function replaySplash(): void {
  location.hash = '#/today';
  splashOn.value = true;
}

export function splashEnabled(): boolean {
  try {
    return localStorage.getItem(SPLASH_OFF_KEY) !== 'off';
  } catch {
    return true;
  }
}

export function setSplashEnabled(on: boolean): void {
  try {
    if (on) localStorage.removeItem(SPLASH_OFF_KEY);
    else localStorage.setItem(SPLASH_OFF_KEY, 'off');
  } catch {
    /* storage unavailable: the choice lasts this session only */
  }
}

export function Splash() {
  if (!splashOn.value) return null;
  return <SplashRun onDone={() => (splashOn.value = false)} />;
}

const CYAN = '94, 224, 236';
const GOLD = '242, 177, 60';
const NAVY = '#0B1626';
/** Where the waveform docks: the row of Today's header. */
const DOCK_Y = 58;

function SplashRun({ onDone }: { onDone: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const skipRef = useRef<() => void>(() => {});
  const [stage, setStage] = useState<'intro' | 'lock' | 'exit'>('intro');
  const today = localDay();
  const day = useDayType();
  const wd = weekdayOf(today);
  const reviewMon = defaultReviewMonday(today);
  const rv = useReview(reviewMon);
  const review = rv.ready && !rv.rec && (wd === 'sun' || wd === 'mon') ? (reviewMon === mondayOf(today) ? 'sun' : 'mon') : null;
  const words = splashContext({ name: profile.value.name, status: snapshotStatus(), day, hour: new Date().getHours(), firstOpen, review });

  useEffect(() => {
    const html = document.documentElement;
    const theme = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    const themeWas = theme?.content;
    try {
      sessionStorage.setItem(SPLASH_SEEN_KEY, '1');
    } catch {
      /* no session storage: it may replay on reload */
    }
    html.classList.add('splash-on');
    if (theme) theme.content = NAVY;

    const el = canvas.current!;
    const ctx = el.getContext('2d');
    const size = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      el.width = Math.round(window.innerWidth * dpr);
      el.height = Math.round(window.innerHeight * dpr);
      ctx?.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    size();
    window.addEventListener('resize', size);

    let start = performance.now();
    let shown: 'intro' | 'lock' | 'exit' = 'intro';
    let raf = 0;
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      onDone();
    };
    const skip = () => {
      if ((performance.now() - start) / 1000 < SPLASH.exit) start = performance.now() - SPLASH.exit * 1000;
    };
    skipRef.current = skip;
    const onKey = () => skip();
    window.addEventListener('keydown', onKey);

    const frame = (now: number) => {
      const t = (now - start) / 1000;
      const ph = splashPhase(t);
      if (ph.locked && shown === 'intro') { shown = 'lock'; setStage('lock'); }
      if (ph.exit > 0 && shown !== 'exit') { shown = 'exit'; setStage('exit'); html.classList.remove('splash-on'); if (theme && themeWas) theme.content = themeWas; }
      if (ctx) draw(ctx, window.innerWidth, window.innerHeight, t, ph);
      if (ph.done) return finish();
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    // If frames stop (a background tab), never leave the splash over the app.
    const safety = window.setTimeout(finish, (SPLASH.exit + SPLASH.exitDur) * 1000 + 2500);

    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(safety);
      window.removeEventListener('resize', size);
      window.removeEventListener('keydown', onKey);
      html.classList.remove('splash-on');
      if (theme && themeWas) theme.content = themeWas;
    };
  }, []);

  return (
    <div class={`splash splash--${stage}`} aria-hidden="true" onClick={() => skipRef.current()} data-testid="splash" data-state={words.id}>
      <canvas ref={canvas} class="splash__wave" />
      <div class="splash__text">
        <p class="splash__eyebrow" data-testid="splash-eyebrow">{words.eyebrow}</p>
        <p class="splash__title" data-testid="splash-title"><b class="splash__line">Science, modeled for your life.</b><b class="splash__line">Goals, built for your <span>future.</span></b></p>
        <p class="splash__sub" data-testid="splash-sub">{words.sub}</p>
      </div>
      <Credit where="splash" />
      <span class="splash__skip">Tap to skip</span>
    </div>
  );
}

/** One frame of the waveform: organic double helix → geometric lock → glide into Today's header. */
function draw(ctx: CanvasRenderingContext2D, w: number, h: number, t: number, ph: SplashPhase): void {
  ctx.clearRect(0, 0, w, h);
  const cy = h * 0.34 + (DOCK_Y - h * 0.34) * ph.exit;
  const span = Math.min(w * 0.56, 340) + (w - 40 - Math.min(w * 0.56, 340)) * ph.exit;
  const x0 = (w - span) / 2;
  const amp = 26 * (1 - ph.exit * 0.72);

  // The lock: two pulse rings, 120 ms apart, like a double heartbeat.
  if (t >= SPLASH.lock && ph.exit < 0.2) {
    const ring = (age: number, r0: number, grow: number, rgb: string, a0: number, lw: number) => {
      if (age < 0 || age > 0.75) return;
      ctx.beginPath();
      ctx.arc(w / 2, cy, r0 + easeOutCubic(age / 0.75) * grow, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(${rgb}, ${(1 - age / 0.75) * a0})`;
      ctx.lineWidth = lw;
      ctx.stroke();
    };
    ring(t - SPLASH.lock, 18, 95, CYAN, 0.45, 1.5);
    ring(t - SPLASH.tap2, 14, 78, GOLD, 0.38, 1.25);
  }

  // Calibration ticks appear as the waveform locks.
  if (ph.morph > 0.1) {
    ctx.strokeStyle = `rgba(160, 176, 196, ${ph.morph * (1 - ph.exit * 0.5) * 0.3})`;
    ctx.lineWidth = 1;
    for (let i = 0; i <= 9; i++) {
      const x = x0 + (span / 9) * i;
      ctx.beginPath();
      ctx.moveTo(x, cy - amp - 10);
      ctx.lineTo(x, cy - amp - 10 - (i % 2 === 0 ? 6 : 3));
      ctx.stroke();
    }
  }

  const wave = (nx: number, second: boolean) => {
    const organic = Math.sin(nx * Math.PI * 2.4 - t * 4.2 + (second ? Math.PI : 0)) * amp * Math.sin(nx * Math.PI);
    const g = nx * 4 - t * 0.85;
    const tri = 2 * Math.abs(2 * (g - Math.floor(g + 0.5))) - 1;
    const geometric = (second ? -tri * 0.45 : tri * 0.95) * amp * Math.pow(Math.sin(nx * Math.PI), 1.35);
    return organic * (1 - ph.morph) + geometric * ph.morph;
  };
  // The glow is a wide, faint stroke under the crisp one: canvas shadowBlur looks the same but costs a phone
  // several milliseconds a frame.
  const strand = (rgb: string, second: boolean, alpha: number, lw: number, glow: number) => {
    const path = new Path2D();
    for (let i = 0; i <= 96; i++) {
      const nx = i / 96;
      const x = x0 + nx * span;
      const y = cy + wave(nx, second);
      if (i === 0) path.moveTo(x, y);
      else path.lineTo(x, y);
    }
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.strokeStyle = `rgba(${rgb}, ${alpha * 0.09})`;
    ctx.lineWidth = lw + glow;
    ctx.stroke(path);
    ctx.strokeStyle = `rgba(${rgb}, ${alpha * 0.2})`;
    ctx.lineWidth = lw + glow / 3.5;
    ctx.stroke(path);
    ctx.strokeStyle = `rgba(${rgb}, ${alpha})`;
    ctx.lineWidth = lw;
    ctx.stroke(path);
  };
  strand(GOLD, true, 0.85 - ph.exit * 0.25, 2 - ph.exit * 0.5, 9 * (1 - ph.exit * 0.5));
  strand(CYAN, false, 0.95 - ph.exit * 0.15, 2.4 - ph.exit * 0.6, 12 * (1 - ph.exit * 0.4));

  if (ph.morph > 0.5) {
    const a = (ph.morph - 0.5) * 2 * (1 - ph.exit * 0.4);
    [0.25, 0.5, 0.75].forEach((nx, k) => {
      ctx.beginPath();
      ctx.arc(x0 + nx * span, cy + wave(nx, false), k === 1 ? 3.2 : 2.2, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(${k === 1 ? GOLD : CYAN}, ${a})`;
      ctx.fill();
    });
  }
}
