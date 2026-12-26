import { csvObjects, parseNumber } from '../csv';
import { isRealDay, quoteDay } from '../morning';
import { LAB_DEFS } from '../../metrics/labs';
import { metric, metricByName, toCanonical, unitsOf } from '../../metrics/registry';
import type { Observation, ParsedImport, SkippedPart, SourceAdapter } from '../types';

/**
 * labs.csv: one row per marker, typed from a lab report (LifeLabs sends PDFs).
 * Columns draw_date, lab, marker, value, unit, ref_low, ref_high, fasting. A blank unit
 * means the marker's stored unit; another unit must be one the marker accepts.
 * Rows with a blank value are left out quietly (the template lists every marker);
 * rows whose lab is EXAMPLE are the template's example.
 */
export const LABS_SOURCE = 'lab';
export const LABS_TEMPLATE = 'labs.csv';
const COLS = ['draw_date', 'lab', 'marker', 'value', 'unit', 'ref_low', 'ref_high', 'fasting'];

const cellsOf = (line: string) => line.split(',').map((c) => c.replace(/"/g, '').trim().toLowerCase());
const yes = (s: string) => /^(y|yes|true|1)$/i.test(s.trim());

export function labsTemplateCsv(): string {
  const lines = [COLS.join(','), '2026-01-01,EXAMPLE,albumin,43,g/L,35,50,yes'];
  for (const d of LAB_DEFS) lines.push(`,,${d.id},,${d.unit},,,`);
  return lines.join('\n') + '\n';
}

export const labs: SourceAdapter = {
  id: LABS_SOURCE,
  label: 'Lab results CSV',

  recognise(src) {
    if (src.kind !== 'csv') return 0;
    const c = cellsOf(src.firstLines[src.names[0] ?? ''] ?? '');
    return c.includes('marker') && c.includes('value') && (c.includes('draw_date') || c.includes('date')) ? 0.95 : 0;
  },

  summarise() {
    return { title: 'Lab results (labs.csv)', lines: ['One row per marker from a lab report. Values are converted to the units the app stores; the typed value and unit are kept beside them.'] };
  },

  async parse(src): Promise<ParsedImport> {
    const name = src.names[0] ?? '';
    const { header, rows } = csvObjects(await src.readText(name));
    const col = (k: string) => header.find((h) => h.trim().toLowerCase() === k);
    const dateCol = col('draw_date') ?? col('date') ?? 'draw_date';
    const [labCol, markerCol, valueCol, unitCol, loCol, hiCol, fastCol] = ['lab', 'marker', 'value', 'unit', 'ref_low', 'ref_high', 'fasting'].map(col);
    const observations: Observation[] = [];
    const skipped: SkippedPart[] = [];
    const left = new Map<string, string[]>();
    const leave = (why: string, what: string) => left.set(why, [...(left.get(why) ?? []), what]);
    let read = 0;
    for (const r of rows) {
      const lab = labCol ? r[labCol] ?? '' : '';
      if (/^example$/i.test(lab.trim())) continue;
      const raw = valueCol ? r[valueCol] ?? '' : '';
      if (raw.trim() === '') continue;
      read++;
      const markerName = markerCol ? r[markerCol] ?? '' : '';
      const m = metricByName(markerName);
      const date = (r[dateCol] ?? '').trim();
      if (!m) { leave('not a marker this app knows', markerName || '(blank)'); continue; }
      if (!isRealDay(date)) { leave('the date must be a real date written YYYY-MM-DD', `${m.label} ${quoteDay(date)}`); continue; }
      const value = parseNumber(raw.replace(/^[<>]=?\s*/, ''));
      if (!Number.isFinite(value)) { leave('the value is not a number (use a dot for decimals)', `${m.label} "${raw}"`); continue; }
      const unit = (unitCol ? r[unitCol] ?? '' : '').trim() || m.unit;
      if (!unitsOf(m.id).includes(unit)) { leave(`the unit is not one the marker accepts`, `${m.label} in "${unit}" (use ${unitsOf(m.id).join(', ')})`); continue; }
      const conv = (s: string | undefined) => {
        const v = parseNumber(s ?? '');
        return Number.isFinite(v) ? toCanonical(m.id, v, unit) : undefined;
      };
      const refLow = conv(loCol ? r[loCol] : undefined);
      const refHigh = conv(hiCol ? r[hiCol] : undefined);
      observations.push({
        metric: m.id,
        date,
        value: toCanonical(m.id, value, unit),
        unit: m.unit,
        ...(unit !== m.unit || /^[<>]/.test(raw.trim()) ? { originalValue: raw.trim(), originalUnit: unit } : {}),
        source: LABS_SOURCE,
        tier: metric(m.id).tier,
        ...(lab.trim() ? { lab: lab.trim() } : {}),
        ...(refLow !== undefined ? { refLow } : {}),
        ...(refHigh !== undefined ? { refHigh } : {}),
        ...(fastCol && r[fastCol]?.trim() ? { fasting: yes(r[fastCol] ?? '') } : {})
      });
    }
    for (const [why, what] of left) skipped.push({ what: `${what.length} row${what.length > 1 ? 's' : ''} (${what.slice(0, 3).join('; ')}${what.length > 3 ? '…' : ''})`, count: what.length, why });
    return { source: LABS_SOURCE, sourceLabel: 'Lab results', fileName: src.fileName, rowsRead: read, observations, sessions: [], skipped, warnings: [] };
  }
};
