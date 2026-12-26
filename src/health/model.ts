import { capacityEstimate, formValue, systemId, systemScores, type DashPerf, type DashSupp, type DashSystem } from '../engine/capacity';
import type { LegacySnapshot } from '../legacy/snapshot';
import type { JsValue } from '../legacy/js-literal';

/** One capacity of the dashboard's Performance Impact tab, with "you" both ways. */
export interface Capacity {
  /** Position in the dashboard's list, used in the detail link. */
  index: number;
  title: string;
  young: number;
  old: number;
  youngLabel: string;
  oldLabel: string;
  explanation: string;
  entered: { avg: number; you: number };
  none: { avg: number; you: number };
  systems: { id: string; name: string; entered: number | null; none: number | null }[];
}

export interface HealthModel {
  /** When the dashboard snapshot was imported (ISO). */
  importedAt: string;
  capacities: Capacity[];
  /** Averages over the capacities, rounded as shown. */
  avg: { entered: number; none: number; young: number; old: number };
}

const num = (x: JsValue | undefined): number | null => (typeof x === 'number' && Number.isFinite(x) ? x : null);
const str = (x: JsValue | undefined): string => (typeof x === 'string' ? x : '');
const obj = (x: JsValue | undefined): Record<string, JsValue> | null => (x && typeof x === 'object' && !Array.isArray(x) ? (x as Record<string, JsValue>) : null);
const arr = (x: JsValue | undefined): JsValue[] => (Array.isArray(x) ? x : []);

function readSystems(x: JsValue | undefined): DashSystem[] {
  return arr(x).flatMap((s) => {
    const o = obj(s);
    const b = num(o?.baseline33);
    const a = num(o?.avg65);
    return o && str(o.id) && b !== null && a !== null ? [{ id: str(o.id), name: str(o.name) || str(o.id), baseline33: b, avg65: a }] : [];
  });
}

function readSupps(x: JsValue | undefined): DashSupp[] {
  return arr(x).flatMap((s) => {
    const o = obj(s);
    const t = num(o?.threshold);
    if (!o || !str(o.input) || t === null) return [];
    const targets = arr(o.targets).flatMap((g) => {
      const go = obj(g);
      const boost = num(go?.boost);
      return go && str(go.sys) && boost !== null ? [{ sys: str(go.sys), boost }] : [];
    });
    return [{ name: str(o.name), input: str(o.input), threshold: t, targets }];
  });
}

function readPerf(x: JsValue | undefined): DashPerf[] {
  return arr(x).flatMap((p) => {
    const o = obj(p);
    const young = num(o?.young);
    const old = num(o?.old);
    if (!o || !str(o.title) || young === null || old === null) return [];
    return [{ title: str(o.title), young, old, unit: str(o.unit), youngLabel: str(o.youngLabel), oldLabel: str(o.oldLabel), systems: arr(o.systems).map(str).filter(Boolean), explanation: str(o.explanation) }];
  });
}

/** "Aerobic Capacity (VO₂max)" → "Aerobic capacity (VO₂max)": words that are only capitalised go lower case. */
export function sentenceCase(title: string): string {
  return title
    .split(' ')
    .map((w, i) => (i > 0 && /^\(?[A-Z][a-z]+\)?$/.test(w) ? w.toLowerCase() : w))
    .join(' ');
}

const round = (xs: number[]) => (xs.length ? Math.round(xs.reduce((s, x) => s + x, 0) / xs.length) : 0);

/** The Health Score tab's numbers from a BioAge dashboard snapshot; null when it lacks the reference data. */
export function healthModel(snap: LegacySnapshot | null): HealthModel | null {
  if (!snap || snap.kind !== 'bioage') return null;
  const systems = readSystems(snap.consts.SYSTEMS);
  const perf = readPerf(snap.consts.PERFORMANCE_DATA);
  if (!systems.length || !perf.length) return null;
  const supps = readSupps(snap.consts.SUPP_MAP);
  const read = (id: string) => formValue(snap.inputs[id]?.value);
  const entered = systemScores(read, systems, supps, true);
  const none = systemScores(read, systems, supps, false);
  const names = new Map(systems.map((s) => [s.id, s.name]));
  const capacities: Capacity[] = perf.map((p, index) => ({
    index,
    title: sentenceCase(p.title),
    young: p.young,
    old: p.old,
    youngLabel: p.youngLabel,
    oldLabel: p.oldLabel,
    explanation: p.explanation,
    entered: capacityEstimate(p, entered),
    none: capacityEstimate(p, none),
    systems: p.systems.map((id) => {
      const m = systemId(id);
      return { id: m, name: names.get(m) ?? id, entered: entered[m] ?? null, none: none[m] ?? null };
    })
  }));
  return {
    importedAt: snap.importedAt,
    capacities,
    avg: {
      entered: round(capacities.map((c) => c.entered.you)),
      none: round(capacities.map((c) => c.none.you)),
      young: round(capacities.map((c) => c.young)),
      old: round(capacities.map((c) => c.old))
    }
  };
}
