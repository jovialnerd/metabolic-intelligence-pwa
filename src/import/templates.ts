import { morningTemplateCsv, TEMPLATE_NAME } from './morning';
import { labsTemplateCsv, LABS_TEMPLATE } from './sources/labs';
import { dexa, nutrition } from './sources/wide';
import { STACK_TEMPLATE, stackTemplateCsv } from './sources/stack';

/** The CSV templates offered for download (Inputs hub and Import). */
export const TEMPLATES: { file: string; title: string; note: string; csv: () => string }[] = [
  { file: TEMPLATE_NAME, title: 'Morning check-ins', note: 'one row per morning', csv: morningTemplateCsv },
  { file: LABS_TEMPLATE, title: 'Lab results', note: 'one row per marker; every marker is listed, fill in what your report gives', csv: labsTemplateCsv },
  { file: dexa.templateName, title: 'DEXA scans', note: 'one row per scan', csv: dexa.templateCsv },
  { file: nutrition.templateName, title: 'Nutrition', note: 'one row per day, food only', csv: nutrition.templateCsv },
  { file: STACK_TEMPLATE, title: 'Supplement doses', note: 'one row per dated change: dose, window or stop', csv: stackTemplateCsv }
];

export function downloadText(name: string, text: string, type = 'text/csv'): void {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
