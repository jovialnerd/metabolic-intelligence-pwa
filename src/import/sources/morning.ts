import { csvObjects } from '../csv';
import { buildMorning, isExampleNote, isRealDay, MORNING_FIELDS, MORNING_SOURCE, morningColumn, quoteDay } from '../morning';
import type { CheckInRecord, Observation, ParsedImport, SourceAdapter } from '../types';

/**
 * Custom morning check-in CSV (template polar_daily.csv, downloadable on the Import screen):
 * one row per morning, ISO dates (YYYY-MM-DD), dot decimals, any subset of the columns.
 * Other date forms (12/09/2026) are refused rather than guessed.
 */

function headerCells(line: string): string[] {
  return line.split(',').map((c) => c.replace(/"/g, '').trim().toLowerCase());
}

export const morning: SourceAdapter = {
  id: MORNING_SOURCE,
  label: 'Morning check-in CSV',

  recognise(src) {
    if (src.kind !== 'csv') return 0;
    const name = src.names[0] ?? '';
    const cells = headerCells(src.firstLines[name] ?? '');
    if (!cells.includes('date')) return 0;
    const known = cells.filter((c) => morningColumn(c)).length;
    return known >= 2 ? 0.9 : known === 1 ? 0.5 : 0;
  },

  summarise(src) {
    const name = src.names[0] ?? '';
    const cells = headerCells(src.firstLines[name] ?? '');
    const fields = cells.map((c) => morningColumn(c)?.field.label).filter(Boolean);
    const unknown = cells.filter((c) => c !== 'date' && c !== 'note' && !morningColumn(c));
    return {
      lines: [
        `One row per morning with ${fields.join(', ')}${cells.includes('note') ? ' and a note' : ''}.`,
        ...(unknown.length ? [`Columns it does not know are ignored: ${unknown.join(', ')}.`] : [])
      ]
    };
  },

  async parse(src): Promise<ParsedImport> {
    const name = src.names[0] ?? '';
    const { header, rows } = csvObjects(await src.readText(name));
    const cols = header.flatMap((h) => {
      const c = morningColumn(h);
      return c ? [{ h, ...c }] : [];
    });
    const dateCol = header.find((h) => h.trim().toLowerCase() === 'date') ?? 'date';
    const noteCol = header.find((h) => h.trim().toLowerCase() === 'note');
    const observations: Observation[] = [];
    const checkIns: CheckInRecord[] = [];
    const warnings: string[] = [];
    const badDates: string[] = [];
    const badValues: string[] = [];
    let examples = 0;
    let read = 0;
    for (const r of rows) {
      const note = noteCol ? r[noteCol] : undefined;
      if (isExampleNote(note)) {
        examples++;
        continue;
      }
      const date = (r[dateCol] ?? '').trim();
      if (!isRealDay(date)) {
        badDates.push(date);
        continue;
      }
      read++;
      const built = buildMorning(
        date,
        cols.map((c) => ({ metric: c.field.metric, raw: r[c.h] ?? '', unit: c.unit })),
        note
      );
      observations.push(...built.observations);
      checkIns.push(built.checkIn);
      for (const [label, why] of Object.entries(built.errors)) badValues.push(`${date} ${label}: ${why}`);
    }
    if (badDates.length) warnings.push(`${badDates.length} row${badDates.length > 1 ? 's' : ''} left out: the date must be a real date written YYYY-MM-DD (found ${badDates.slice(0, 3).map(quoteDay).join('; ')}).`);
    if (badValues.length) warnings.push(`${badValues.length} value${badValues.length > 1 ? 's' : ''} left out: ${badValues.slice(0, 3).join('; ')}${badValues.length > 3 ? '…' : ''}.`);
    const unknown = header.filter((h) => !['date', 'note'].includes(h.trim().toLowerCase()) && !morningColumn(h));
    if (unknown.length) warnings.push(`Columns ignored: ${unknown.join(', ')}. Known columns: ${MORNING_FIELDS.map((f) => f.csv[0]![0]).join(', ')}, note.`);
    return {
      source: MORNING_SOURCE,
      sourceLabel: 'Morning check-in CSV',
      fileName: src.fileName,
      rowsRead: read,
      observations,
      sessions: [],
      checkIns,
      skipped: examples ? [{ what: `${examples} example row${examples > 1 ? 's' : ''}`, count: examples, why: 'the template’s example, not a real morning' }] : [],
      warnings
    };
  }
};
