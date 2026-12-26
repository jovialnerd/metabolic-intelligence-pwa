import { CAPACITIES } from '../health/capacities';
import { capacityLinks } from '../health/capacity-links';
import { capShort } from '../setup/blueprint';

/**
 * The Map's overview graph (navigation build 3, 1.10.0-alpha.43; design board 95, drawn like welcome screen 1): the 8
 * capacities across the top, the cell systems of the chosen one in the middle, and the categories that feed it at the
 * bottom. A category is filled once one of its markers has a reading, dashed until then. Every node is a link: a
 * capacity opens its list, a system its page in Library, a category its page. The sorted list below it leads; this is
 * the overview. It replaces "How It Connects" (board 77) and the Network view's job of showing the links.
 */

/** Two short lines for each category the capacities draw on. */
const CAT_SHORT: Record<number, [string, string]> = {
  1: ['Energy', 'metabolism'], 2: ['Hormonal', ''], 3: ['Inflam-', 'mation'], 5: ['Body comp', '& bone'], 9: ['Cell', 'homeostasis'],
  10: ['Myokines', ''], 19: ['Epi-', 'genetic'], 22: ['Neuro-', 'muscular'], 23: ['Mito &', 'aerobic'], 24: ['Tendon &', 'cartilage'],
  25: ['Autonomic', '& recovery'], 27: ['Muscle', 'protein'], 28: ['Glycaemic', 'control'], 29: ['Vascular', ''], 30: ['Anti-', 'oxidant'],
  31: ['Senes-', 'cence']
};

/** A category's short name for a breadcrumb ("Glycaemic control"), or its full name where it has none. */
export function catShort(id: number, name: string): string {
  const s = CAT_SHORT[id];
  if (!s) return name;
  const [a, b] = s;
  const word = !b ? a : a.endsWith('-') ? a.slice(0, -1) + b : `${a} ${b}`;
  return word.charAt(0).toUpperCase() + word.slice(1);
}

const SYS_SHORT: Record<string, [string, string?]> = {
  nad: ['NAD⁺'], nfkb: ['NF-κB'], mito: ['Mito', 'QC'], hormones: ['Hor-', 'mones'], mtor: ['mTOR'], ampk: ['AMPK'], autophagy: ['Auto-', 'phagy'],
  sirtuins: ['Sir-', 'tuins'], p53: ['p53'], nrf2: ['Nrf2'], foxo: ['FOXO'], redox: ['Redox'], epigenome: ['Epi-', 'genome'], pi3k: ['PI3K/', 'AKT'],
  ups: ['UPS'], hif: ['HIF'], calcium: ['Cal-', 'cium'], telomeres: ['Telo-', 'meres'], mapk: ['MAPK/', 'ERK'], upr: ['UPR']
};

/** One word under each capacity on the top row; the chosen one is named in full above it. */
const CAP_WORD: Record<string, string> = {
  aerobic: 'Aerobic', strength: 'Strength', power: 'Drive', recovery: 'Recovery', protein: 'Protein', metabolic: 'Metabolic',
  injury: 'Injury', neuromuscular: 'Neuro'
};

/** Two label lines as they read on screen: "Glycaemic control", "Anti-oxidant". */
const joinLines = (lines: readonly (string | undefined)[]) =>
  lines.filter((l): l is string => !!l).reduce((a, l) => (!a ? l : a.endsWith('-') ? a + l : `${a} ${l}`), '');

/**
 * A node's accessible name: its full name, led by the word shown under it where the full name does not contain that
 * word, so what a screen reader says and what a speech user reads on screen agree (WCAG 2.5.3, label in name).
 */
function named(shown: readonly (string | undefined)[], full: string): string {
  const visible = joinLines(shown);
  const esc = visible.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(^|[^\\p{L}])${esc}($|[^\\p{L}])`, 'iu').test(full) ? full : `${visible}: ${full}`;
}

const W = 390;
const CY = 66;
const SY = 160;
const BY = 244;

const spread = (n: number, a: number, b: number) => Array.from({ length: n }, (_, i) => (n === 1 ? (a + b) / 2 : a + (i * (b - a)) / (n - 1)));
const curve = (x1: number, y1: number, x2: number, y2: number) => {
  const m = y1 + (y2 - y1) * 0.52;
  return `M${x1.toFixed(1)} ${y1}C${x1.toFixed(1)} ${m.toFixed(1)} ${x2.toFixed(1)} ${m.toFixed(1)} ${x2.toFixed(1)} ${y2}`;
};

function Label({ x, y, lines, cls }: { x: number; y: number; lines: readonly (string | undefined)[]; cls: string }) {
  const shown = lines.filter((l): l is string => !!l);
  return (
    <text class={cls} x={x.toFixed(1)} y={y} text-anchor="middle">
      {shown.map((l, i) => <tspan key={i} x={x.toFixed(1)} dy={i ? '1.15em' : 0}>{i < shown.length - 1 && !l.endsWith('-') ? `${l} ` : l}</tspan>)}
    </text>
  );
}

export function MapGraph({ capId, measured, catName }: { capId: string; measured: (catId: number) => boolean; catName: (catId: number) => string }) {
  const cap = CAPACITIES.find((c) => c.id === capId) ?? CAPACITIES[0]!;
  const links = capacityLinks(cap);
  const sys = cap.systems;
  const sx = spread(sys.length, 34, W - 34);
  const cx = spread(CAPACITIES.length, 26, W - 26);
  const ci = Math.max(0, CAPACITIES.indexOf(cap));
  const hub = cx[ci]!;
  // categories sit under the system they come through, the ones that measure the capacity itself on the right
  const order = [...links].sort((a, b) => (a.via ? sx[sys.indexOf(a.via)]! : 999) - (b.via ? sx[sys.indexOf(b.via)]! : 999));
  const bx = spread(order.length, 40, W - 40);
  const lit = order.filter((l) => measured(l.id)).length;
  const short = capShort(cap.name);
  const titleX = Math.min(Math.max(hub, 82), W - 82);
  return (
    <svg class="mapg" viewBox={`0 0 ${W} 300`} role="group" data-testid="map-graph" data-cap={cap.id}
      aria-label={`Overview: ${short} links to ${sys.length} cell systems and ${order.length} categories; ${lit} of ${order.length} measured. Tap a capacity or a node.`}>
      <g class="mapg__lines" aria-hidden="true">
        {sys.map((y, i) => <path key={`s${y}`} class="mapg__ln mapg__ln--cap" d={curve(sx[i]!, SY - 9, hub, CY + 17)} />)}
        {order.map((l, i) => (
          <path key={`c${l.id}`} class={`mapg__ln ${l.via ? 'mapg__ln--sys' : 'mapg__ln--cap'}`}
            d={l.via ? curve(bx[i]!, BY - 7, sx[sys.indexOf(l.via)]!, SY + 9) : curve(bx[i]!, BY - 7, hub, CY + 17)} />
        ))}
      </g>
      <text class="mapg__title" x={titleX.toFixed(1)} y={CY - 27} text-anchor="middle" aria-hidden="true">{short}</text>
      {CAPACITIES.map((c, i) => {
        const on = c.id === cap.id;
        const x = cx[i]!;
        return (
          <a key={c.id} href={`#/markers/cap/${c.id}`} class={`mapg__cap${on ? ' mapg__cap--on' : ''}`} aria-label={`${named([CAP_WORD[c.id] ?? capShort(c.name)], capShort(c.name))}${on ? ', shown' : ''}`} aria-current={on ? 'true' : undefined} data-testid={`graph-cap-${c.id}`}>
            <circle cx={x} cy={CY} r={19} class="mapg__hit" />
            {on && <circle cx={x} cy={CY} r={28} class="mapg__aura" />}
            <circle cx={x} cy={CY} r={on ? 14 : 9} class="mapg__capdot" />
            <Label x={x} y={CY + 26} lines={[CAP_WORD[c.id] ?? capShort(c.name)]} cls="mapg__t mapg__t--cap" />
          </a>
        );
      })}
      {sys.map((y, i) => (
        <a key={y} href={`#/library/system/${y}`} class="mapg__sys" aria-label={`${joinLines(SYS_SHORT[y] ?? [y])}, a cell system`}>
          <circle cx={sx[i]} cy={SY} r={15} class="mapg__hit" />
          <circle cx={sx[i]} cy={SY} r={7} class="mapg__sysdot" />
          <Label x={sx[i]!} y={SY + 22} lines={SYS_SHORT[y] ?? [y]} cls="mapg__t mapg__t--sys" />
        </a>
      ))}
      {order.map((l, i) => {
        const on = measured(l.id);
        const x = bx[i]!;
        return (
          <a key={l.id} href={`#/markers/cat/${l.id}`} class={`mapg__cat${on ? ' mapg__cat--on' : ''}`} aria-label={`${named(CAT_SHORT[l.id] ?? [catName(l.id).split(/[\s,]/)[0]], catName(l.id))}, ${on ? 'measured' : 'not measured yet'}`} data-testid={`graph-cat-${l.id}`} data-lit={on ? 'yes' : 'no'}>
            <circle cx={x} cy={BY} r={16} class="mapg__hit" />
            <circle cx={x} cy={BY} r={on ? 6 : 5.4} class="mapg__catdot" />
            <Label x={x} y={BY + 22} lines={CAT_SHORT[l.id] ?? [catName(l.id).split(/[\s,]/)[0]]} cls="mapg__t" />
          </a>
        );
      })}
    </svg>
  );
}
