import { csvObjects, parseNumber } from '../csv';
import { metric, toCanonical } from '../../metrics/registry';
import { basename, type FileSource, type Observation, type ParsedImport, type SkippedPart, type SourceAdapter } from '../types';

/**
 * Withings "Export All Health Data" (Withings app or web dashboard): a ZIP of CSV files.
 * Layout confirmed against a real export (Dec 2026): weight.csv, bp.csv, pwv.csv,
 * height.csv and other.csv are read; raw sensor files, ECG signals, activity and
 * Withings sleep are left out (listed on the Check step).
 *
 * Dates in these files carry no offset ("2026-11-06 09:42:47") and are kept as local time.
 * Weight-type columns carry their unit in the header ("Weight (kg)"); Withings exports
 * weight in the unit chosen in the account settings, so "(lb)" is converted too.
 */

const SOURCE = 'withings';
const TIER = 'F' as const;

const WEIGHT_COLS: [RegExp, string][] = [
  [/^weight\b/i, 'weight'],
  [/^fat mass\b/i, 'fat_mass'],
  [/^bone mass\b/i, 'bone_mass'],
  [/^muscle mass\b/i, 'muscle_mass'],
  [/^hydration\b/i, 'body_water']
];

/** other.csv types read one-to-one. Units are blank in the file; the unit given here is the one Withings displays. */
const OTHER_TYPES: Record<string, [string, string]> = {
  'visceral fat': ['visceral_fat', 'index'],
  'vascular age': ['vascular_age', 'y'],
  // Blank unit: ECW + ICW equal "Hydration (kg)" in weight.csv for the same scan, so these are kg.
  'extracellular water': ['ecw', 'kg'],
  'intracellular water': ['icw', 'kg'],
  'basal metabolic rate (bmr)': ['bmr', 'kcal/d'],
  'metabolic age': ['metabolic_age', 'y'],
  'nerve health score feet': ['nerve_health_feet', 'score'],
  'nerve health score left foot': ['nerve_health_left_foot', 'score'],
  'nerve health score right foot': ['nerve_health_right_foot', 'score']
};

const SEGMENT_TYPES: Record<string, string> = {
  'muscle mass for segments': 'muscle_mass',
  'fat mass for segments in mass unit': 'fat_mass'
};

const SEGMENTS: Record<string, string> = {
  torso: 'torso',
  'left arm': 'left_arm',
  'right arm': 'right_arm',
  'left leg': 'left_leg',
  'right leg': 'right_leg'
};

/** Values derived from bioimpedance: held for review when the scale reports a BIA error for that scan. */
const BIA_DERIVED = /^(fat_mass|fat_pct|muscle_mass|bone_mass|body_water|ecw|icw|visceral_fat|bmr|metabolic_age)(_|$)/;

const READ = ['weight.csv', 'bp.csv', 'pwv.csv', 'height.csv', 'other.csv'];

function skipReason(name: string): string | null {
  if (READ.includes(name)) return null;
  if (name.startsWith('raw_hr_') || name.startsWith('raw_tracker_')) return 'raw sensor samples';
  if (name === 'signal.csv') return 'ECG waveforms';
  if (name === 'sleep.csv') return 'Withings sleep: Polar is the sleep source';
  if (name === 'activities.csv' || name.startsWith('aggregates_')) return 'activity and steps: not imported yet';
  return 'account details, not needed';
}

export function withingsDate(s: string): string | null {
  const t = s.trim();
  const m = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}:\d{2})$/.exec(t);
  if (m) return `${m[1]}T${m[2]}`;
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(Z|[+-]\d{2}:\d{2})$/.test(t)) return t;
  return null;
}

function unitFromHeader(h: string, fallback: string): string {
  const m = /\(([^)]+)\)/.exec(h);
  return m?.[1]?.trim() || fallback;
}

type Kind = 'weight' | 'bp' | 'pwv' | 'height' | 'other';

function csvKind(name: string, firstLine: string): Kind | null {
  const h = firstLine.replace(/"/g, '').trim().toLowerCase();
  if (/^date,weight \((kg|lb)\),fat mass/.test(h)) return 'weight';
  if (/^date,heart rate,systolic,diastolic/.test(h)) return 'bp';
  if (/^type,date,value,unit,position$/.test(h)) return 'other';
  if (/^date,height \((m|cm)\)/.test(h)) return 'height';
  if (h === 'date,value' && /pwv/i.test(name)) return 'pwv';
  return null;
}

class Collector {
  obs: Observation[] = [];
  warnings: string[] = [];
  rowsRead = 0;
  bad = 0;

  add(metricId: string, date: string, raw: string, unit: string): void {
    if (raw.trim() === '') return; // blanks stay blank
    const n = parseNumber(raw);
    if (!Number.isFinite(n)) {
      this.bad++;
      return;
    }
    const m = metric(metricId);
    this.obs.push({
      metric: metricId,
      date,
      value: toCanonical(metricId, n, unit),
      unit: m.unit,
      originalValue: raw.trim(),
      originalUnit: unit,
      source: SOURCE,
      tier: TIER,
      ...(m.estimate ? { estimate: true } : {})
    });
  }
}

function readWeight(text: string, c: Collector): void {
  const { header, rows } = csvObjects(text);
  const dateCol = header.find((h) => /^date$/i.test(h)) ?? 'Date';
  const cols = header.flatMap((h) => {
    const hit = WEIGHT_COLS.find(([re]) => re.test(h));
    return hit ? [{ h, id: hit[1], unit: unitFromHeader(h, 'kg') }] : [];
  });
  for (const r of rows) {
    c.rowsRead++;
    const date = withingsDate(r[dateCol] ?? '');
    if (!date) {
      c.bad++;
      continue;
    }
    for (const col of cols) c.add(col.id, date, r[col.h] ?? '', col.unit);
    // Derived: body fat % = fat mass ÷ weight × 100, from the same row (both in the same unit).
    const w = parseNumber(r[cols.find((x) => x.id === 'weight')?.h ?? ''] ?? '');
    const f = parseNumber(r[cols.find((x) => x.id === 'fat_mass')?.h ?? ''] ?? '');
    if (w > 0 && Number.isFinite(f)) {
      c.obs.push({ metric: 'fat_pct', date, value: (f / w) * 100, unit: '%', originalUnit: 'derived: fat mass ÷ weight', source: SOURCE, tier: TIER });
    }
  }
}

function readSimple(text: string, c: Collector, map: [RegExp, string, string][]): void {
  const { header, rows } = csvObjects(text);
  const dateCol = header.find((h) => /^date$/i.test(h)) ?? header[0] ?? 'Date';
  const cols = header.flatMap((h) => {
    const hit = map.find(([re]) => re.test(h));
    return hit ? [{ h, id: hit[1], unit: unitFromHeader(h, hit[2]) }] : [];
  });
  for (const r of rows) {
    c.rowsRead++;
    const date = withingsDate(r[dateCol] ?? '');
    if (!date) {
      c.bad++;
      continue;
    }
    for (const col of cols) c.add(col.id, date, r[col.h] ?? '', col.unit);
  }
}

/**
 * bp.csv holds blood-pressure readings and, on rows with no pressure, the standing heart
 * rate the Body Scan scale measures during a weigh-in (same timestamp as weight.csv).
 */
function readBp(text: string, c: Collector): void {
  const { header, rows } = csvObjects(text);
  const col = (re: RegExp) => header.find((h) => re.test(h)) ?? '';
  const [d, hr, sys, dia] = [col(/^date$/i), col(/^heart rate/i), col(/^systolic/i), col(/^diastolic/i)];
  for (const r of rows) {
    c.rowsRead++;
    const date = withingsDate(r[d] ?? '');
    if (!date) {
      c.bad++;
      continue;
    }
    const isBp = (r[sys] ?? '') !== '' || (r[dia] ?? '') !== '';
    c.add(isBp ? 'bp_heart_rate' : 'hr_scale', date, r[hr] ?? '', 'bpm');
    if (isBp) {
      c.add('bp_systolic', date, r[sys] ?? '', 'mmHg');
      c.add('bp_diastolic', date, r[dia] ?? '', 'mmHg');
    }
  }
}

function readOther(text: string, c: Collector, bia: Map<string, string>, skipped: Map<string, number>): void {
  const { rows } = csvObjects(text);
  for (const r of rows) {
    const type = (r.type ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
    const date = withingsDate(r.date ?? '');
    if (type === 'bia error') {
      if (date && parseNumber(r.value ?? '') !== 0) bia.set(date, r.value ?? '');
      continue;
    }
    const one = OTHER_TYPES[type];
    const seg = SEGMENT_TYPES[type];
    if (!one && !seg) {
      skipped.set(r.type ?? '', (skipped.get(r.type ?? '') ?? 0) + 1);
      continue;
    }
    c.rowsRead++;
    if (!date) {
      c.bad++;
      continue;
    }
    if (one) {
      c.add(one[0], date, r.value ?? '', r.unit?.trim() || one[1]);
    } else {
      const s = SEGMENTS[(r.position ?? '').trim().toLowerCase()] as string | undefined;
      if (!s) {
        c.bad++;
        continue;
      }
      c.add(`${seg}_${s}`, date, r.value ?? '', r.unit?.trim() || 'kg');
    }
  }
}

export const withings: SourceAdapter = {
  id: SOURCE,
  label: 'Withings',

  recognise(src) {
    if (src.kind === 'csv') {
      const name = src.names[0] ?? '';
      return csvKind(name, src.firstLines[name] ?? '') ? 0.9 : 0;
    }
    const b = new Set(src.names.map(basename));
    if (b.has('weight.csv') && (b.has('pwv.csv') || b.has('bp.csv') || b.has('other.csv'))) return 0.95;
    return b.has('weight.csv') || b.has('bp.csv') ? 0.5 : 0;
  },

  summarise(src) {
    const b = src.names.map(basename);
    const read = READ.filter((n) => b.includes(n));
    return {
      lines: [
        `Reads ${read.join(', ')}: weight and body composition, segments, visceral fat, water, pulse wave velocity, vascular age, nerve health, blood pressure, height.`,
        `Leaves out ${b.length - read.length} other files (raw sensor samples, ECG, activity, Withings sleep, account details).`
      ]
    };
  },

  async parse(src: FileSource, opts = {}): Promise<ParsedImport> {
    const c = new Collector();
    const bia = new Map<string, string>();
    const otherSkipped = new Map<string, number>();
    const skipped: SkippedPart[] = [];
    const byBase = new Map(src.names.map((n) => [basename(n), n]));

    const jobs: [string, Kind][] = [];
    if (src.kind === 'csv') {
      const name = src.names[0] ?? '';
      const kind = csvKind(name, src.firstLines[name] ?? '');
      if (!kind) throw new Error('Not a Withings CSV this importer reads.');
      jobs.push([name, kind]);
    } else {
      const order: [string, Kind][] = [
        ['other.csv', 'other'],
        ['weight.csv', 'weight'],
        ['pwv.csv', 'pwv'],
        ['bp.csv', 'bp'],
        ['height.csv', 'height']
      ];
      for (const [base, kind] of order) {
        const full = byBase.get(base);
        if (full) jobs.push([full, kind]);
      }
      const reasons = new Map<string, number>();
      for (const n of byBase.keys()) {
        const why = skipReason(n);
        if (why) reasons.set(why, (reasons.get(why) ?? 0) + 1);
      }
      for (const [why, count] of reasons) skipped.push({ what: `${count} file${count > 1 ? 's' : ''}`, count, why });
    }

    let done = 0;
    for (const [name, kind] of jobs) {
      const text = await src.readText(name);
      if (kind === 'weight') readWeight(text, c);
      else if (kind === 'bp') readBp(text, c);
      else if (kind === 'pwv') readSimple(text, c, [[/^value$/i, 'pwv', 'm/s']]);
      else if (kind === 'height') readSimple(text, c, [[/^height/i, 'height', 'm']]);
      else readOther(text, c, bia, otherSkipped);
      opts.onProgress?.(++done, jobs.length);
    }

    for (const o of c.obs) {
      const code = bia.get(o.date);
      if (code !== undefined && BIA_DERIVED.test(o.metric)) o.quality = `The scale reported a body-composition error for this scan (BIA code ${code}).`;
    }
    if (otherSkipped.size) {
      const n = [...otherSkipped.values()].reduce((a, b) => a + b, 0);
      skipped.push({ what: `${n} other.csv row${n === 1 ? '' : 's'}`, count: n, why: 'impedance and phase readings, ECG results, and percentages already computed from the kg values' });
    }
    if (c.bad) c.warnings.push(`${c.bad} values could not be read (unexpected date or number format) and were left out.`);

    return {
      source: SOURCE,
      sourceLabel: 'Withings',
      fileName: src.fileName,
      rowsRead: c.rowsRead,
      observations: c.obs,
      sessions: [],
      skipped,
      warnings: c.warnings
    };
  }
};
