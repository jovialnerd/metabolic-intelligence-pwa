/** The glycation pack (tools/build-glycation.mjs, schema/glycation.schema.json). Texts as the workbook wrote them. */
export interface GlycationStep { step: string; method: string | null; found: string; how: string; verdict: string; outcomes: string; under18: string; over65: string; safety: string; limits: string }
export interface GlycationMethod {
  id: string; stage: string; step: string; domain: string; method: string; verdict: string; grade: string | null; direction: string; sources: number | null;
  where: string; effect: string; outcomes: string; context: string; how: string; under18: string; over65: string; safety: string; limits: string;
  inWorkbook: string; studies: string; early2020: number | null; earlySignal: string;
}
export interface GlycationPack {
  schema: 1;
  pack: string;
  source: { workbook: string; sha256: string };
  built: string;
  counts: Record<string, number>;
  pathway: {
    title: string;
    intro: string;
    short: Array<{ label: string; text: string }>;
    stagesNote: string;
    stages: Array<{ stage: string; what: string; lifestyle: string; food: string; items: string; howFast: string; shown: string; notShown: string }>;
    coverage: { header: string[]; rows: string[][] } | null;
    coverageNotes: string[];
    proved: GlycationStep[];
    mixed: GlycationStep[];
    /** Skin autofluorescence: average = slope × age + start; the table by age; the reading guide. Track only. */
    skin: { slope: number; start: number; bands: Array<{ from: number; to: number; source: string; n: number | null; mean: number | null; sd: number | null; use: string }>; guide: Array<{ label: string; text: string }> };
  };
  methods: GlycationMethod[];
  tests: Array<{ no: number; title: string; notes: string[]; pairs: Array<{ label: string; text: string }>; tables: Array<{ header: string[]; rows: string[][] }> }>;
  foodPrep: Array<{ id: string | null; ingredient: string; preparation: string; choosable: boolean; cml: number | null; cel: number | null; mgh1: number | null; sum: number | null; measured: string; cml2010: number | null; times: number | null; acrylamide: number | null; acrylTested: string; grill: string; heat: string; nutrients: string; how: string }>;
  sourcing: Array<{ id: string | null; ingredient: string; type: string; risk: string; found: string; limit: string; buy: string; cut: string; test: string; priority: string; organic: string; why: string; sources: string }>;
  organic: { summary: Array<{ label: string; text: string }>; rows: Array<{ area: string; outcome: string; comparison: string; difference: string; ci: string; basis: string; year: number | null; status: string; funding: string; means: string; source: string }> };
  early: Array<{ id: string | null; supplement: string; signal: string; direction: string; total: number | null; recent: number | null; older: number | null; trials: number | null; reviews: number | null; show: string; forms: string; verdict: string; safety: string; studies: string; main: number | null }>;
}
