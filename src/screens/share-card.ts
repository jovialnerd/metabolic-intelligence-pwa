import { pulseScale, type ShareCard } from '../today/motion';

/**
 * The week as a square picture to share (board 128; 1.10.0-alpha.53), drawn on the phone. It holds the week's numbers
 * and dates and nothing else: no name, no health record, no link back to the app's data. It leaves the phone only when
 * you tap Share and pick where it goes; without a share sheet it is saved as a file.
 */

const HEART = 'M12 20.5s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.6a4.3 4.3 0 0 1 7.5 2.7C19.5 15.9 12 20.5 12 20.5z';
const SIZE = 360;
const SCALE = 3;
const CORAL = '#ff7866';
const AMBER = '#ffa24a';
const FONT = "Inter, system-ui, -apple-system, 'Segoe UI', sans-serif";

function round(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath();
  g.roundRect(x, y, w, h, r);
}

/** Draws the card and returns it as a PNG, 1080 pixels square. */
export async function drawShareCard(c: ShareCard, source: string): Promise<Blob> {
  const cv = document.createElement('canvas');
  cv.width = SIZE * SCALE;
  cv.height = SIZE * SCALE;
  const g = cv.getContext('2d')!;
  g.scale(SCALE, SCALE);
  try {
    await Promise.all([document.fonts.load(`800 56px ${FONT}`), document.fonts.load(`600 13px ${FONT}`)]);
  } catch {
    // the system font then
  }
  // the ground: dark glass with a warm glow top left and a cool one bottom right
  round(g, 0, 0, SIZE, SIZE, 28);
  g.fillStyle = '#12151d';
  g.fill();
  g.save();
  g.clip();
  for (const [x, y, r, col] of [[20, 0, 320, 'rgba(255,120,102,0.42)'], [360, 360, 300, 'rgba(125,140,255,0.26)']] as const) {
    const rg = g.createRadialGradient(x, y, 0, x, y, r);
    rg.addColorStop(0, col);
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = rg;
    g.fillRect(0, 0, SIZE, SIZE);
  }
  g.restore();
  g.textBaseline = 'alphabetic';
  // the head
  g.font = `800 11px ${FONT}`;
  g.fillStyle = '#ffb3a6';
  g.letterSpacing = '1.6px';
  g.fillText('MY WEEK IN MOTION', 24, 40);
  g.letterSpacing = '0px';
  g.font = `500 12px ${FONT}`;
  g.fillStyle = '#b3b8bf';
  g.textAlign = 'right';
  g.fillText(c.span, 336, 40);
  g.textAlign = 'left';
  g.font = `800 60px ${FONT}`;
  g.fillStyle = '#ffffff';
  g.fillText(c.big, 22, 104);
  const bw = g.measureText(c.big).width;
  g.font = `700 21px ${FONT}`;
  g.fillText(c.unit, 22 + bw + 8, 104);
  g.font = `500 13px ${FONT}`;
  g.fillStyle = '#c9ccd2';
  g.fillText(c.sub, 24, 130);
  // the days: a bar from the average to the peak, the heart and the value above it
  const x0 = 30;
  const cw = (SIZE - 24 - x0) / 7;
  const cx = (i: number) => x0 + cw * (i + 0.5);
  const top = 178, bot = 282;
  const vals = c.days.flatMap((d) => (d.peak !== null ? [d.peak, d.avg ?? d.peak] : []));
  const sc = vals.length ? pulseScale(vals) : null;
  const y = (b: number) => (sc ? bot - ((b - sc.lo) / (sc.hi - sc.lo)) * (bot - top) : bot);
  const heart = new Path2D(HEART);
  c.days.forEach((d, i) => {
    const x = cx(i);
    if (d.peak !== null) {
      const yp = y(d.peak);
      if (d.avg !== null && d.avg < d.peak) {
        round(g, x - 5, yp, 10, y(d.avg) - yp, 2);
        g.fillStyle = CORAL;
        g.fill();
      }
      g.save();
      g.translate(x - 7, yp - 20);
      g.scale(14 / 24, 14 / 24);
      g.shadowColor = 'rgba(255,110,90,0.75)';
      g.shadowBlur = 10;
      g.fillStyle = CORAL;
      g.fill(heart);
      g.restore();
      g.font = `800 13px ${FONT}`;
      g.fillStyle = CORAL;
      g.textAlign = 'center';
      g.fillText(String(d.peak), x, yp - 24);
    } else if (d.km !== null) {
      g.font = `800 13px ${FONT}`;
      g.fillStyle = AMBER;
      g.textAlign = 'center';
      g.fillText(`${d.km.toFixed(1)} km`, x, bot - 4);
    } else if (!d.later) {
      g.strokeStyle = 'rgba(179,184,191,0.45)';
      g.lineWidth = 2.5;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(x - 6, bot);
      g.lineTo(x + 6, bot);
      g.stroke();
    }
    round(g, x - 18, 296, 36, 18, 9);
    g.fillStyle = d.peak !== null || d.km !== null ? 'rgba(255,120,102,0.18)' : 'rgba(255,255,255,0.08)';
    g.fill();
    g.font = `800 10px ${FONT}`;
    g.fillStyle = d.later ? '#8a9099' : '#f3f3f1';
    g.textAlign = 'center';
    g.fillText(d.label, x, 308.5);
  });
  g.textAlign = 'left';
  g.font = `700 10.5px ${FONT}`;
  g.fillStyle = '#9aa0a8';
  g.fillText('Metabolic Intelligence', 24, 342);
  g.textAlign = 'right';
  g.fillText(source, 336, 342);
  return new Promise((ok, no) => cv.toBlob((b) => (b ? ok(b) : no(new Error('The picture could not be made'))), 'image/png'));
}

/** Opens the phone's share sheet with the picture; where there is none, saves the picture as a file. */
export async function shareOrSave(blob: Blob, name: string): Promise<'shared' | 'saved' | 'cancelled'> {
  const file = new File([blob], name, { type: 'image/png' });
  if (typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: 'My week in motion' });
      return 'shared';
    } catch (e) {
      if ((e as Error).name === 'AbortError') return 'cancelled';
      throw e;
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return 'saved';
}
