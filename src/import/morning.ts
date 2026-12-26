import { parseNumber } from './csv';
import { metric, toCanonical } from '../metrics/registry';
import type { CheckInRecord, Observation } from './types';
import { isRealDay } from '../markers/dates';

/**
 * The morning check-in: the overnight numbers the Polar app shows each morning, and how
 * ready you feel. Typed in the form (Today › Morning check-in) or imported as a custom CSV
 * (template polar_daily.csv). Both build the same rows and go through the import pipeline.
 *
 * Numbers read off the Polar app are stored with source "polar" and the morning's date,
 * which is Polar's "night" date, so a later Polar export import sees the same night as
 * the same reading (within each metric's step) and skips it instead of storing it twice.
 */

export const MORNING_SOURCE = 'morning';

export interface MorningField {
  metric: string;
  source: 'polar' | 'self';
  label: string;
  /** Accepted CSV headers and the unit each carries. The first is the template's. */
  csv: [string, string][];
}

export const MORNING_FIELDS: MorningField[] = [
  { metric: 'hrv_rmssd_night', source: 'polar', label: 'HRV (RMSSD)', csv: [['hrv_rmssd_ms', 'ms'], ['hrv_ms', 'ms']] },
  { metric: 'hr_night', source: 'polar', label: 'Heart rate', csv: [['hr_night_bpm', 'bpm'], ['rhr_bpm', 'bpm']] },
  { metric: 'breathing_rate_night', source: 'polar', label: 'Breathing rate', csv: [['breathing_rate_per_min', '/min']] },
  { metric: 'ans_charge', source: 'polar', label: 'ANS charge', csv: [['ans_charge', 'score']] },
  { metric: 'nightly_recharge_status', source: 'polar', label: 'Nightly Recharge', csv: [['nightly_recharge_1to6', 'level 1–6'], ['nightly_recharge_status', 'level 1–6']] },
  { metric: 'sleep_duration', source: 'polar', label: 'Sleep time', csv: [['sleep_h', 'h'], ['sleep_min', 'min']] },
  { metric: 'sleep_score', source: 'polar', label: 'Sleep score', csv: [['sleep_score', 'score']] },
  { metric: 'soreness', source: 'self', label: 'Muscle soreness', csv: [['soreness_1to5', 'score 1–5']] },
  { metric: 'joints', source: 'self', label: 'Knees, shoulders, Achilles', csv: [['joints_1to5', 'score 1–5']] },
  { metric: 'energy', source: 'self', label: 'Energy', csv: [['energy_1to5', 'score 1–5']] },
  { metric: 'stress', source: 'self', label: 'Stress', csv: [['stress_1to5', 'score 1–5']] },
  // Earlier template column, still read: readiness 1–5 as typed in v0.2.
  { metric: 'readiness', source: 'self', label: 'Readiness', csv: [['readiness_1to5', 'score 1–5']] }
];

/** The fields in the template and the form (readiness stays readable from older files). */
export const TEMPLATE_FIELDS = MORNING_FIELDS.filter((f) => f.metric !== 'readiness');

/** Polar's six Nightly Recharge levels, 1 to 6. */
export const RECHARGE_LEVELS = ['Very poor', 'Poor', 'Compromised', 'OK', 'Good', 'Very good'] as const;

export const TEMPLATE_NAME = 'polar_daily.csv';
const TEMPLATE_HEADER = ['date', ...TEMPLATE_FIELDS.map((f) => f.csv[0]![0]), 'note'];
/** The example row is skipped on import if left in, because its note starts with "EXAMPLE". */
const TEMPLATE_EXAMPLE = ['2026-01-01', '48', '56', '14.5', '2.0', '4', '7.50', '78', '2', '1', '4', '2', 'EXAMPLE row: delete it and add one row per morning'];

export function morningTemplateCsv(): string {
  return `${TEMPLATE_HEADER.join(',')}\n${TEMPLATE_EXAMPLE.map((v) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v)).join(',')}\n`;
}

export const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

export { isRealDay };

/** A refused date as the message quotes it, with the likely date when the day and month look swapped. */
export function quoteDay(s: string): string {
  if (!s) return '(blank)';
  if (ISO_DAY.test(s)) {
    const [y, a, b] = s.split('-') as [string, string, string];
    if (Number(a) > 12 && isRealDay(`${y}-${b}-${a}`)) return `"${s}", no month ${Number(a)}: ${y}-${b}-${a}?`;
    return `"${s}", not a real date`;
  }
  return `"${s}"`;
}

export function isExampleNote(note: string | undefined): boolean {
  return /^example\b/i.test((note ?? '').trim());
}

/** For the CSV header: which field and unit a column is, if any. */
export function morningColumn(header: string): { field: MorningField; unit: string } | null {
  const h = header.trim().toLowerCase();
  for (const field of MORNING_FIELDS) for (const [name, unit] of field.csv) if (name === h) return { field, unit };
  return null;
}

export interface MorningBuild {
  observations: Observation[];
  checkIn: CheckInRecord;
  /** Field label → why the value could not be read. */
  errors: Record<string, string>;
}

/**
 * Build one morning's rows from raw strings (the form, or one CSV row). Blank values stay
 * blank. In the form a decimal comma is accepted, since one number per box is unambiguous.
 */
export function buildMorning(date: string, values: { metric: string; raw: string; unit: string }[], note: string | undefined, opts: { decimalComma?: boolean; unwell?: boolean; symptoms?: string[] } = {}): MorningBuild {
  const observations: Observation[] = [];
  const errors: Record<string, string> = {};
  for (const v of values) {
    const field = MORNING_FIELDS.find((f) => f.metric === v.metric);
    if (!field) throw new Error(`Not a morning field: ${v.metric}`);
    let raw = v.raw.trim();
    if (raw === '') continue;
    if (opts.decimalComma && /^[+-]?\d+,\d+$/.test(raw)) raw = raw.replace(',', '.');
    const n = parseNumber(raw);
    if (!Number.isFinite(n)) {
      errors[field.label] = `"${v.raw.trim()}" is not a number`;
      continue;
    }
    const m = metric(field.metric);
    observations.push({
      metric: field.metric,
      date,
      value: toCanonical(field.metric, n, v.unit),
      unit: m.unit,
      originalValue: raw,
      originalUnit: v.unit,
      source: field.source,
      tier: 'F'
    });
  }
  const text = note?.trim();
  const unwell = opts.unwell === undefined ? {} : { unwell: opts.unwell, ...(opts.unwell && opts.symptoms?.length ? { symptoms: [...opts.symptoms] } : {}) };
  return { observations, checkIn: { date, source: 'self', ...(text ? { note: text } : {}), ...unwell }, errors };
}
