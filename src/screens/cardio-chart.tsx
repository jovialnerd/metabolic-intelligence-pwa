import { WORD_MEANS, type CardioDay, type LoadWord } from '../train/cardio';
import { InfoRow } from '../ui/InfoSheet';
import './cardio.css';

/**
 * The Cardio Load Buildup chart (1.10.0-alpha.54, boards 129–134), shared by the Buildup screen and the My Focus card:
 * each day's load as a stem, Strain (7 days) and Tolerance (28 days) as lines, a light band round Tolerance where the
 * words Maintaining (0.8–1.0 of Tolerance) and Productive (1.0–1.3) fall, the first of each month as a dashed line with
 * its name, and each week as a bar coloured by its word. Polar's fixed scale (Nova's choice): 0 to `top`, which is 300
 * unless a day of the history is above it (fixedTop in src/train/cardio.ts), so no stem is cut.
 * Lines and band are drawn only through days that have a word (3 workouts in 28 days), as every other screen shows
 * Strain and Tolerance only then.
 */

export const WORD_CLASS: Record<LoadWord, string> = {
  Detraining: 'cl-det',
  Recovering: 'cl-rec',
  Maintaining: 'cl-mai',
  Productive: 'cl-pro',
  Overreaching: 'cl-ovr'
};

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const ymd = (day: string) => {
  const t = new Date(`${day}T00:00:00Z`);
  return { y: t.getUTCFullYear(), m: t.getUTCMonth(), d: t.getUTCDate(), w: t.getUTCDay() };
};

/** "Wed 7 Oct 2026": the reference's "07.10.2026" reads as 10 July in Canada. */
export function dayText(day: string): string {
  const t = ymd(day);
  return `${WD[t.w]} ${t.d} ${MON[t.m]} ${t.y}`;
}

export interface Geometry {
  /** Width of one day. */
  cw: number;
  /** Space before the first day and after the last. */
  padL: number;
  padR: number;
  /** Top of the plot, its height, and the scale's top value. */
  y0: number;
  h: number;
  top: number;
}

export const yOf = (g: Geometry, v: number) => g.y0 + g.h - (Math.min(v, g.top) / g.top) * g.h;

/** Ticks every 60 up to 300, as Polar's; a fifth of the top above that. */
export const ticksOf = (top: number) => Array.from({ length: 6 }, (_, k) => (k * top) / 5);

const f = (v: number) => v.toFixed(1);

/** Runs of consecutive days that have a word: lines and band are drawn through each run. */
function runs(days: readonly CardioDay[]): [number, number][] {
  const out: [number, number][] = [];
  days.forEach((d, i) => {
    if (!d.word) return;
    const last = out.at(-1);
    if (last && last[1] === i - 1) last[1] = i;
    else out.push([i, i]);
  });
  return out;
}

/**
 * The chart's SVG for `days` (oldest first). `weeks` draws the coloured week bars with their day ranges; `later` hatches
 * the space after the last day ("still to come"); `lines` false leaves Strain, Tolerance and the band out (a heart-rate
 * setting missing).
 */
export function CardioPlot({ days, g, weeks = true, labels = true, later = false, lines = true, months = true, grid = true, heads = false }: { days: readonly CardioDay[]; g: Geometry; weeks?: boolean; labels?: boolean; later?: boolean; lines?: boolean; months?: boolean; grid?: boolean; heads?: boolean }) {
  const W = g.padL + days.length * g.cw + g.padR;
  const x = (i: number) => g.padL + g.cw * (i + 0.5);
  const base = g.y0 + g.h;
  const H = base + (weeks ? (labels ? 40 : 22) : months ? 18 : 6);
  const rs = lines ? runs(days) : [];
  const band = (a: number, b: number, cls: string) =>
    rs.filter(([s, e]) => e > s).map(([s, e]) => {
      const seg = days.slice(s, e + 1);
      const up = seg.map((d, k) => `${k ? 'L' : 'M'}${f(x(s + k))} ${f(yOf(g, d.tolerance * b))}`).join('');
      const dn = seg.map((d, k) => ({ d, k })).reverse().map(({ d, k }) => `L${f(x(s + k))} ${f(yOf(g, d.tolerance * a))}`).join('');
      return <path key={`${cls}${s}`} class={cls} d={`${up}${dn}Z`} />;
    });
  const line = (k: 'strain' | 'tolerance', cls: string) =>
    rs.map(([s, e]) => <path key={`${cls}${s}`} class={cls} d={days.slice(s, e + 1).map((d, n) => `${n ? 'L' : 'M'}${f(x(s + n))} ${f(yOf(g, d[k]))}`).join('')} />);
  // weeks, Monday to Sunday, each coloured by the word of its last day shown
  const wk: { a: number; b: number }[] = [];
  days.forEach((d, i) => {
    const last = wk.at(-1);
    if (!last || ymd(d.day).w === 1) wk.push({ a: i, b: i });
    else last.b = i;
  });
  const end = g.padL + days.length * g.cw;
  return (
    <svg class="cl-plot" viewBox={`0 0 ${f(W)} ${H}`} width={f(W)} height={H} aria-hidden="true" focusable="false">
      <defs>
        <pattern id="cl-later" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <line x1="0" x2="0" y1="0" y2="6" class="cl-hatch" />
        </pattern>
      </defs>
      {(grid ? ticksOf(g.top) : [0]).map((v) => <line key={v} class="cl-gl" x1="0" x2={f(W)} y1={f(yOf(g, v))} y2={f(yOf(g, v))} />)}
      {later && <rect class="cl-later" x={f(end)} y={g.y0 - 4} width={f(Math.max(0, W - end))} height={g.h + 4} />}
      {later && g.padR > 60 && <text class="cl-ax" x={f(end + Math.min(g.padR, 150) / 2)} y={g.y0 + 14} text-anchor="middle">still to come</text>}
      {band(0.8, 1, 'cl-zone cl-zone--mai')}
      {band(1, 1.3, 'cl-zone cl-zone--pro')}
      {months && days.map((d, i) => {
        const t = ymd(d.day);
        if (t.d !== 1) return null;
        const at = x(i) - g.cw / 2;
        return (
          <g key={d.day}>
            <line class="cl-month" x1={f(at)} x2={f(at)} y1={g.y0 - 4} y2={base + 4} />
            {labels && <text class="cl-ax cl-mon" x={f(at + 4)} y={base + 13}>{MONTHS[t.m]} {t.y}</text>}
          </g>
        );
      })}
      {days.map((d, i) => (d.load > 0 ? <line key={d.day} class="cl-stem" x1={f(x(i))} x2={f(x(i))} y1={base} y2={f(yOf(g, d.load))} /> : null))}
      {heads && days.map((d, i) => (d.load > 0 ? <circle key={`h${d.day}`} class="cl-head" cx={f(x(i))} cy={f(yOf(g, d.load))} r="2.6" /> : null))}
      {line('tolerance', 'cl-ln cl-ln--tol')}
      {line('strain', 'cl-ln cl-ln--str')}
      {weeks && wk.map(({ a, b }) => {
        const w = lines ? days[b]!.word : null;
        const s = ymd(days[a]!.day), e = ymd(days[b]!.day);
        return (
          <g key={days[a]!.day}>
            {w && <rect class={`cl-wk ${WORD_CLASS[w]}`} x={f(x(a) - g.cw / 2 + 1.5)} y={base + (labels ? 18 : 8)} width={f(Math.max(2, (b - a + 1) * g.cw - 3))} height="5" rx="2.5" />}
            {labels && b - a === 6 && <text class="cl-ax cl-wkl" x={f((x(a) + x(b)) / 2)} y={base + 35} text-anchor="middle">{s.d}–{e.d}</text>}
          </g>
        );
      })}
    </svg>
  );
}

/** The words, in the order the ⓘ sheets list them (1.10.0-alpha.55, board 138). */
export const WORDS: readonly LoadWord[] = ['Productive', 'Maintaining', 'Overreaching', 'Recovering', 'Detraining'];

/** What the chart's marks and the five words mean: shared by the Buildup's ⓘ and the My Focus card's. */
export function CardioWords() {
  return (
    <ul class="info-list cl">
      <InfoRow mark={<i class="cl-k-stem" />} name="Cardio Load, each day">How hard your heart worked in the day’s workouts: Polar’s own number, or worked out from heart rate. The dots under a workout compare it with your average workout of the 90 days before, from very low to very high.</InfoRow>
      <InfoRow mark={<i class="cl-k-str" />} name="Strain">Your daily average over the last 7 days.</InfoRow>
      <InfoRow mark={<i class="cl-k-tol" />} name="Tolerance">Your daily average over the last 28 days.</InfoRow>
      <InfoRow mark={<i class="cl-k-zone" />} name="The band">Where Strain sits for Maintaining and Productive. Not a target.</InfoRow>
      {WORDS.map((w) => <InfoRow key={w} mark={<i class={`cl-k-w ${WORD_CLASS[w]}`} />} name={w}>{WORD_MEANS[w]}</InfoRow>)}
    </ul>
  );
}
