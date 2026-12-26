/**
 * Builds the app's built-in reference content (src/content/reference-v1.json) from the two old
 * dashboards, so a new install has the Library's biology, the Insights network and the RFD
 * protocols without importing anything.
 *
 * Only these four reference tables are taken; nothing personal is: no form values, no supplement
 * doses, no day plans or meals, no protocol change log. The dashboard files themselves stay on your
 * computer and are never committed.
 *
 * Run (Node 22.6+):
 *   node --experimental-strip-types scripts/reference-pack.mts <BioAge dashboard .html> <Metabolic dashboard .html>
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { readConst, type JsValue } from '../src/legacy/js-literal.ts';

export const REFERENCE_TABLES = {
  bioage: ['AGING_DATA', 'TIMELINE_DATA', 'VICIOUS_CYCLES'],
  metabolic: ['RFD_PROTOCOLS']
} as const;

const [bioagePath, metabolicPath] = process.argv.slice(2);
if (!bioagePath || !metabolicPath) {
  console.error('Usage: node --experimental-strip-types scripts/reference-pack.mts <BioAge .html> <Metabolic .html>');
  process.exit(1);
}

function tables(path: string, names: readonly string[], title: RegExp): Record<string, JsValue> {
  const html = readFileSync(path, 'utf8');
  if (!title.test(/<title>([^<]*)<\/title>/i.exec(html)?.[1] ?? '')) throw new Error(`${path} is not the expected dashboard.`);
  const out: Record<string, JsValue> = {};
  for (const name of names) {
    const r = readConst(html, name);
    if (r.error || r.value === undefined) throw new Error(`${name}: ${r.error ?? 'not found'}`);
    out[name] = r.value;
  }
  return out;
}

const pack = {
  version: 1,
  date: new Date().toISOString().slice(0, 10),
  bioage: tables(bioagePath, REFERENCE_TABLES.bioage, /Personalized Cellular Homeostasis Dashboard/i),
  metabolic: tables(metabolicPath, REFERENCE_TABLES.metabolic, /Metabolic Intelligence Dashboard/i)
};
writeFileSync(new URL('../src/content/reference-v1.json', import.meta.url), JSON.stringify(pack, null, 1) + '\n');
console.log(`Wrote src/content/reference-v1.json: ${Object.entries(pack.bioage).map(([k, v]) => `${k} ${(v as unknown[]).length}`).join(', ')}, RFD_PROTOCOLS ${(pack.metabolic.RFD_PROTOCOLS as unknown[]).length}`);
