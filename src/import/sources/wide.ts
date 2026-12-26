import { csvObjects, parseNumber } from '../csv';
import { isRealDay, quoteDay } from '../morning';
import { metric, toCanonical } from '../../metrics/registry';
import type { Observation, ParsedImport, SourceAdapter } from '../types';

/**
 * One row per day or scan, one column per measure (dexa.csv, nutrition.csv).
 * Blank cells stay blank. A first cell of EXAMPLE marks the template's example row.
 */
interface WideSpec {
  id: string;
  label: string;
  title: string;
  template: string;
  dateCol: string;
  /** Column → [metric, unit of the column]. */
  columns: Record<string, [string, string]>;
  example: string;
  summary: string;
  estimate?: boolean;
}

function wide(spec: WideSpec): SourceAdapter & { templateCsv: () => string; templateName: string } {
  const known = (c: string) => spec.columns[c.trim().toLowerCase()];
  return {
    id: spec.id,
    label: spec.label,
    templateName: spec.template,
    templateCsv: () => `${[spec.dateCol, ...Object.keys(spec.columns)].join(',')}\n${spec.example}\n`,
    recognise(src) {
      if (src.kind !== 'csv') return 0;
      const cells = (src.firstLines[src.names[0] ?? ''] ?? '').split(',').map((c) => c.replace(/"/g, '').trim().toLowerCase());
      if (!cells.includes(spec.dateCol)) return 0;
      const n = cells.filter((c) => known(c)).length;
      return n >= 2 ? 0.9 : 0;
    },
    summarise() {
      return { title: spec.title, lines: [spec.summary] };
    },
    async parse(src): Promise<ParsedImport> {
      const { header, rows } = csvObjects(await src.readText(src.names[0] ?? ''));
      const dateCol = header.find((h) => h.trim().toLowerCase() === spec.dateCol) ?? spec.dateCol;
      const cols = header.filter((h) => known(h));
      const observations: Observation[] = [];
      const badDates: string[] = [];
      const badValues: string[] = [];
      let read = 0;
      for (const r of rows) {
        const date = (r[dateCol] ?? '').trim();
        if (/^example/i.test(date)) continue;
        if (!isRealDay(date)) { badDates.push(date); continue; }
        read++;
        for (const h of cols) {
          const raw = (r[h] ?? '').trim();
          if (raw === '') continue;
          const [id, unit] = known(h)!;
          const v = parseNumber(raw);
          if (!Number.isFinite(v)) { badValues.push(`${date} ${h} "${raw}"`); continue; }
          const m = metric(id);
          observations.push({ metric: id, date, value: toCanonical(id, v, unit), unit: m.unit, ...(unit !== m.unit ? { originalValue: v, originalUnit: unit } : {}), source: spec.id, tier: m.tier, ...(spec.estimate ? { estimate: true } : {}) });
        }
      }
      const warnings: string[] = [];
      if (badDates.length) warnings.push(`${badDates.length} row${badDates.length > 1 ? 's' : ''} left out: the date must be a real date written YYYY-MM-DD (found ${badDates.slice(0, 3).map(quoteDay).join('; ')}).`);
      if (badValues.length) warnings.push(`${badValues.length} value${badValues.length > 1 ? 's' : ''} left out, not a number: ${badValues.slice(0, 3).join('; ')}.`);
      const unknown = header.filter((h) => h !== dateCol && !known(h));
      if (unknown.length) warnings.push(`Columns it does not know were ignored: ${unknown.join(', ')}.`);
      return { source: spec.id, sourceLabel: spec.title, fileName: src.fileName, rowsRead: read, observations, sessions: [], skipped: [], warnings };
    }
  };
}

export const dexa = wide({
  id: 'dexa',
  label: 'DEXA scan CSV',
  title: 'DEXA scans (dexa.csv)',
  template: 'dexa.csv',
  dateCol: 'scan_date',
  columns: {
    bmd_spine: ['dexa_bmd_spine', 'g/cm²'], bmd_hip: ['dexa_bmd_hip', 'g/cm²'], t_score: ['dexa_t_score', 'SD'], z_score: ['dexa_z_score', 'SD'],
    tbs: ['dexa_tbs', 'index'], alm_kg: ['dexa_alm', 'kg'], lean_sym_pct: ['dexa_lean_sym', '%'], vat_kg: ['dexa_vat', 'kg'], ag_ratio: ['dexa_ag_ratio', 'ratio'], fmi: ['dexa_fmi', 'kg/m²'], height_cm: ['height', 'cm']
  },
  example: 'EXAMPLE (one row per scan; leave a cell blank if the report does not give it),1.200,1.010,-0.2,1.1,1.36,33.2,97,0.60,0.82,3.0,180',
  summary: 'One row per scan, copied from the clinic report. A real scan replaces the dashboard’s estimates as current.'
});

export const nutrition = wide({
  id: 'nutrition',
  label: 'Nutrition CSV',
  title: 'Nutrition (nutrition.csv)',
  template: 'nutrition.csv',
  dateCol: 'date',
  columns: {
    kcal: ['diet_kcal', 'kcal'], protein_g: ['diet_protein', 'g'], carbs_g: ['diet_carbs', 'g'], fat_g: ['diet_fat', 'g'], fibre_g: ['diet_fibre', 'g'], fiber_g: ['diet_fibre', 'g'],
    epa_dha_g: ['diet_epa_dha', 'g'], mg_mg: ['diet_magnesium', 'mg'], zn_mg: ['diet_zinc', 'mg'], vitc_mg: ['diet_vitamin_c', 'mg'], se_ug: ['diet_selenium', 'µg']
  },
  example: 'EXAMPLE (one row per day; food only: supplements are counted from the Stack),2300,140,260,85,35,0.5,420,12,150,90',
  summary: 'Daily food totals (for example a Cronometer daily export, renamed to these columns). The usual diet is the average of the last 7 days entered.'
});
