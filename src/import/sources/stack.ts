import { csvObjects, parseNumber } from '../csv';
import { isRealDay, quoteDay } from '../morning';
import { WINDOWS } from '../../stack/windows';
import type { ParsedImport, SourceAdapter, StackRecord } from '../types';

/**
 * stack.csv: one row per dated dose change (Stack › item › Change a dose, in bulk).
 * Duplicate key: effective date + ingredient. Doses are stored in grams; mg and µg are converted.
 * The ingredient is matched to the data pack when the import is planned, not here (the worker has no pack).
 */
export const STACK_TEMPLATE = 'stack.csv';
const COLUMNS = ['effective_date', 'ingredient', 'dose', 'unit', 'window', 'status', 'product', 'reason'];

const TO_G: Record<string, number> = { '': 1, g: 1, mg: 1e-3, 'µg': 1e-6, ug: 1e-6, mcg: 1e-6 };

export function stackTemplateCsv(): string {
  return `${COLUMNS.join(',')}\nEXAMPLE (one row per change; unit g or mg or µg; window blank for the data pack's; status active or stopped),Magnesium Glycinate,300,mg,winddown,active,,lower dose for the upper limit\n`;
}

/** A window id from its id or label ("winddown", "Wind-down"); undefined when it is neither. */
export function windowId(text: string): string | undefined {
  const t = text.trim().toLowerCase().replace(/[^a-z]/g, '');
  return WINDOWS.find((w) => w.id === t || w.label.toLowerCase().replace(/[^a-z]/g, '') === t || (t === 'pretraining' && w.id === 'pre') || (t === 'posttraining' && w.id === 'post'))?.id;
}

export const stack: SourceAdapter = {
  id: 'stack',
  label: 'Supplement doses CSV',
  recognise(src) {
    if (src.kind !== 'csv') return 0;
    const cells = (src.firstLines[src.names[0] ?? ''] ?? '').split(',').map((c) => c.replace(/"/g, '').trim().toLowerCase());
    return cells.includes('effective_date') && cells.includes('ingredient') && cells.includes('dose') ? 0.95 : 0;
  },
  summarise() {
    return { title: 'Supplement doses (stack.csv)', lines: ['One row per dated change: a new dose, a new window, or a stop. Each row is matched to a data-pack ingredient by its id or name.'] };
  },
  async parse(src): Promise<ParsedImport> {
    const { header, rows } = csvObjects(await src.readText(src.names[0] ?? ''));
    const col = (name: string) => header.find((h) => h.trim().toLowerCase() === name) ?? name;
    const out: StackRecord[] = [];
    const problems: string[] = [];
    for (const r of rows) {
      const date = (r[col('effective_date')] ?? '').trim();
      if (/^example/i.test(date)) continue;
      const ingredient = (r[col('ingredient')] ?? '').trim();
      const where = `${date || '(no date)'} ${ingredient || '(no ingredient)'}`;
      if (!isRealDay(date)) { problems.push(`${where}: the date must be a real date written YYYY-MM-DD (${quoteDay(date)})`); continue; }
      if (!ingredient) { problems.push(`${where}: no ingredient`); continue; }
      const statusText = (r[col('status')] ?? '').trim().toLowerCase();
      const status = statusText === '' || statusText === 'active' ? 'active' : statusText === 'stopped' || statusText === 'stop' ? 'stopped' : null;
      if (!status) { problems.push(`${where}: status "${statusText}" is not active or stopped`); continue; }
      const unit = (r[col('unit')] ?? '').trim().toLowerCase().replace('μ', 'µ');
      const factor = TO_G[unit];
      if (factor === undefined) { problems.push(`${where}: unit "${unit}" is not g, mg or µg`); continue; }
      const doseText = (r[col('dose')] ?? '').trim();
      const dose = doseText === '' && status === 'stopped' ? 0 : parseNumber(doseText);
      if (!Number.isFinite(dose)) { problems.push(`${where}: dose "${doseText}" is not a number`); continue; }
      const winText = (r[col('window')] ?? '').trim();
      const window = winText ? windowId(winText) : undefined;
      if (winText && !window) { problems.push(`${where}: window "${winText}" is not one of ${WINDOWS.map((w) => w.id).join(', ')}`); continue; }
      const product = (r[col('product')] ?? '').trim();
      const reason = (r[col('reason')] ?? '').trim();
      out.push({ effectiveDate: date, ingredient, doseG: dose * factor, status, ...(window ? { window } : {}), ...(product ? { product } : {}), ...(reason ? { reason } : {}) });
    }
    const warnings: string[] = [];
    if (problems.length) warnings.push(`${problems.length} row${problems.length > 1 ? 's' : ''} left out: ${problems.slice(0, 3).join('; ')}${problems.length > 3 ? '; …' : ''}.`);
    const unknown = header.filter((h) => !COLUMNS.includes(h.trim().toLowerCase()));
    if (unknown.length) warnings.push(`Columns it does not know were ignored: ${unknown.join(', ')}.`);
    return { source: 'stack', sourceLabel: 'Supplement doses (stack.csv)', fileName: src.fileName, rowsRead: out.length, observations: [], sessions: [], stack: out, skipped: [], warnings };
  }
};
