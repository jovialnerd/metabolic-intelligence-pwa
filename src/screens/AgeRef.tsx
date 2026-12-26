import type { MarkerLog } from '../data/db';
import { ageRefs, almi, homaIr, refFor, useScience, YOUNG_AGE, type AgeValue, type ScienceRef } from '../content/science';
import { almiText, readingText } from '../markers/reading';

/**
 * A marker's two published references, at 25 and at the user's own age band (1.10.0-alpha.19). Every
 * screen that shows one goes through here, so a marker reads the same on Markers, Systems, a system
 * page and the goal path.
 */

const num = (v: number) => String(v);
const yourLabel = (v: AgeValue) => `your age, ${v.label}${v.nearest ? ', nearest band' : ''}`;

/** "Age 25 · 42.8 · your age, 50–59 · 28 mL/kg/min", or the reason there is no single value. */
export function ageRefText(ref: ScienceRef, age: number | null): string | null {
  if (ref.none) return ref.none;
  const r = ageRefs(ref, age);
  if (!r) return null;
  const unit = ref.unit ? ` ${ref.unit}` : '';
  // DXA lean mass is stored in kg and insulin in pmol/L; their references are ALMI and HOMA-IR, so the line says which.
  const who = `${ref.derive === 'almi' ? 'ALMI: ' : ref.derive === 'homa' ? 'HOMA-IR: ' : ''}${ref.typical ? 'Typical at ' : 'Age '}`;
  if (r.same && r.yours) return `${who}${YOUNG_AGE} and ${yourLabel(r.yours)} · ${num(r.young.value)}${unit}`;
  const young = `${who}${YOUNG_AGE} · ${num(r.young.value)}`;
  if (!r.yours) return `${young}${unit} · add your birth date in Profile for your age's value`;
  return `${young} · ${yourLabel(r.yours)} · ${num(r.yours.value)}${unit}`;
}

/** The compact line under a marker's name. Nothing when the metric has no reference. */
export function AgeRefLine({ metricId, age }: { metricId: string; age: number | null }) {
  const s = useScience();
  if (!s) return null;
  const ref = refFor(s, metricId);
  if (!ref) return null;
  const text = ageRefText(ref, age);
  if (!text) return null;
  return (
    <span class="small agref" data-testid={`ageref-${metricId}`}>
      {text}
      {ref.check && <span title={s.checkNote}> · being checked</span>}
    </span>
  );
}

/** A reading as it is shown: ALMI from DXA lean mass and height, jump height in cm, sleep in hours (src/markers/reading.ts). */
export function shown(id: string, r: MarkerLog, latest: Map<string, MarkerLog>): string {
  if (id === 'dexa_alm') {
    const h = latest.get('height');
    return h ? `ALMI ${almiText(r.value, h.value)}` : `${readingText(id, r.value)} (add your height for ALMI)`;
  }
  return readingText(id, r.value);
}


/** The fasting glucose drawn the same day as this insulin, for HOMA-IR. */
export function sameDrawGlucose(r: MarkerLog, rows: MarkerLog[]): MarkerLog | undefined {
  const day = r.date.slice(0, 10);
  return rows.find((x) => x.metric === 'glucose' && x.date.slice(0, 10) === day);
}

/**
 * A reading in its reference's unit, for drawing it beside the references: ALMI from DXA lean mass and height;
 * HOMA-IR from fasting insulin and the glucose of the same draw (none without one).
 */
export function comparable(ref: ScienceRef, r: MarkerLog, latest: Map<string, MarkerLog>, rows: MarkerLog[] = []): number | null {
  if (ref.derive === 'almi') { const h = latest.get('height'); return h ? almi(r.value, h.value) : null; }
  if (ref.derive === 'homa') { const g = sameDrawGlucose(r, rows); return g ? homaIr(r.value, g.value) : null; }
  return r.value;
}
