import type { Hist } from '../insights/history';
import './spark.css';

/**
 * The small history graph beside a card's value (Phase 12, boards 169–170; 1.10.0-alpha.69): a line with dots, the
 * newest filled; blood pressure as one bar per reading from diastolic to systolic, green under 120/80, amber above;
 * sleep regularity as two rows of dots, bedtime and wake. 150 × 56, no axes: the value beside it says the number.
 */
/** `small`: the 84 × 32 graph of a summary card's row (Body Composition, Health; 1.10.0-alpha.71). */
export function Spark({ h, label, small }: { h: Hist; label: string; small?: boolean }) {
  const W = small ? 84 : 150;
  const H = small ? 32 : 56;
  const r = small ? 2.4 : 3.6;
  const rNow = small ? 3.4 : 5;
  if (h.kind === 'bp') {
    const lo = Math.min(...h.pts.map((p) => p.dia)) - 6;
    const hi = Math.max(...h.pts.map((p) => p.sys)) + 6;
    const y = (v: number) => 6 + ((hi - v) / (hi - lo)) * (H - 12);
    const x = (i: number) => 10 + (i * (W - 20)) / Math.max(1, h.pts.length - 1);
    return (
      <svg class={small ? 'spark spark--sm' : 'spark'} role="img" aria-label={label} viewBox={`0 0 ${W} ${H}`} width={W} height={H}>
        {h.pts.map((p, i) => {
          const cls = p.sys < 120 && p.dia < 80 ? 'spark-ok' : 'spark-up';
          return (
            <g key={p.date} class={cls}>
              <line class="spark-bar" x1={x(i)} x2={x(i)} y1={y(p.sys)} y2={y(p.dia)} />
              <circle class="spark-end" cx={x(i)} cy={y(p.sys)} r={r} />
              <circle class="spark-end" cx={x(i)} cy={y(p.dia)} r={r} />
            </g>
          );
        })}
      </svg>
    );
  }
  if (h.kind === 'dots') {
    const n = h.bed.length;
    const row = (pts: { v: number }[], top: number, cls: string) => {
      const m = [...pts.map((p) => p.v)].sort((a, b) => a - b)[Math.floor(pts.length / 2)]!;
      return pts.map((p, i) => <circle key={i} class={cls} cx={8 + (i * (W - 16)) / Math.max(1, n - 1)} cy={top + 11 + Math.max(-8, Math.min(8, (p.v - m) / 6))} r="3.6" />);
    };
    return (
      <svg class={small ? 'spark spark--sm' : 'spark'} role="img" aria-label={label} viewBox={`0 0 ${W} ${H}`} width={W} height={H}>
        <rect class="spark-lane" x="0" y="2" width={W} height="22" rx="6" />
        <rect class="spark-lane" x="0" y="32" width={W} height="22" rx="6" />
        {row(h.bed, 2, 'spark-bed')}
        {row(h.wake, 32, 'spark-wake')}
      </svg>
    );
  }
  const vs = h.pts.map((p) => p.v);
  const lo = Math.min(...vs);
  const hi = Math.max(...vs);
  const pad = (hi - lo) * 0.15 || Math.abs(hi) * 0.05 || 1;
  const x = (i: number) => 8 + (i * (W - 16)) / Math.max(1, h.pts.length - 1);
  const y = (v: number) => 6 + ((hi + pad - v) / (hi - lo + 2 * pad)) * (H - 12);
  const n = h.pts.length - 1;
  return (
    <svg class={small ? 'spark spark--sm' : 'spark'} role="img" aria-label={label} viewBox={`0 0 ${W} ${H}`} width={W} height={H}>
      <polyline class="spark-line" points={h.pts.map((p, i) => `${x(i).toFixed(1)},${y(p.v).toFixed(1)}`).join(' ')} />
      {h.pts.map((p, i) => <circle key={p.date} class={i === n ? 'spark-now' : 'spark-dot'} cx={x(i).toFixed(1)} cy={y(p.v).toFixed(1)} r={i === n ? rNow : r} />)}
    </svg>
  );
}

/**
 * One row of a summary card (Body Composition and the Health card, Phase 13, boards 171–172; 1.10.0-alpha.71): the
 * name, under it the state as a dot and a word and the reading's day where it has them, the value, and an 84 × 32
 * graph of its last readings. A row with a page opens it.
 */
export function SRow({ name, note, dot, value, unit, hist, href, testid }: { name: string; note?: string; dot?: string; value?: string; unit?: string; hist?: Hist | null; href?: string; testid: string }) {
  const n = hist ? (hist.kind === 'dots' ? hist.bed.length : hist.pts.length) : 0;
  const inner = (
    <>
      <span class="srow__n">
        <b>{name}</b>
        {note && <span>{dot && <i class={`sdot sdot--${dot}`} aria-hidden="true" />}{note}</span>}
      </span>
      <span class="srow__v" data-testid={`${testid}-v`}>{value ? <><b>{value}</b>{unit && <small>{unit}</small>}</> : <b>–</b>}</span>
      <span class="srow__c">{hist && <Spark h={hist} label={`${name}: the last ${n} readings`} small />}</span>
    </>
  );
  return href ? <a class="srow" href={href} data-testid={testid}>{inner}</a> : <span class="srow" data-testid={testid}>{inner}</span>;
}
