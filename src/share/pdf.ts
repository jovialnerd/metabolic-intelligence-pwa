/**
 * A small PDF writer for the shared summary (Phase 6, build D, 1.10.0-alpha.39): text on A4 pages in the PDF's own
 * Helvetica and Helvetica-Bold (no font is embedded, nothing is fetched), WinAnsi encoded. The widths below are
 * Adobe's Helvetica and Helvetica-Bold font metrics (the standard AFM files, per 1000 em) for WinAnsi codes 32–255,
 * used only to wrap lines. Characters outside WinAnsi are written in plain words ("->" for an arrow).
 */

const W_REGULAR = [
  278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278,
  584, 584, 584, 556, 1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944,
  667, 667, 611, 278, 278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500,
  278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584, 761, 556, 0, 222, 556, 333, 1000, 556, 556, 333, 1000, 667, 333, 1000, 0, 611, 0,
  0, 222, 222, 333, 333, 350, 556, 1000, 333, 1000, 500, 333, 944, 0, 500, 667, 278, 333, 556, 556, 556, 556, 260, 556, 333, 737, 370, 556,
  584, 333, 737, 333, 400, 584, 333, 333, 333, 556, 537, 278, 333, 333, 365, 556, 834, 834, 834, 611, 667, 667, 667, 667, 667, 667, 1000, 722,
  667, 667, 667, 667, 278, 278, 278, 278, 722, 722, 778, 778, 778, 778, 778, 584, 778, 722, 722, 722, 722, 667, 667, 611, 556, 556, 556, 556,
  556, 556, 889, 500, 556, 556, 556, 556, 278, 278, 278, 278, 556, 556, 556, 556, 556, 556, 556, 584, 611, 556, 556, 556, 556, 500, 556, 500
];
const W_BOLD = [
  278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 333, 333,
  584, 584, 584, 611, 975, 722, 722, 722, 722, 667, 611, 778, 722, 278, 556, 722, 611, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944,
  667, 667, 611, 333, 278, 333, 584, 556, 333, 556, 611, 556, 611, 556, 333, 611, 611, 278, 278, 556, 278, 889, 611, 611, 611, 611, 389, 556,
  333, 611, 556, 778, 556, 556, 500, 389, 280, 389, 584, 761, 556, 0, 278, 556, 500, 1000, 556, 556, 333, 1000, 667, 333, 1000, 0, 611, 0,
  0, 278, 278, 500, 500, 350, 556, 1000, 333, 1000, 556, 333, 944, 0, 500, 667, 278, 333, 556, 556, 556, 556, 280, 556, 333, 737, 370, 556,
  584, 333, 737, 333, 400, 584, 333, 333, 333, 611, 556, 278, 333, 333, 365, 556, 834, 834, 834, 611, 722, 722, 722, 722, 722, 722, 1000, 722,
  667, 667, 667, 667, 278, 278, 278, 278, 722, 722, 778, 778, 778, 778, 778, 584, 778, 722, 722, 722, 722, 667, 667, 611, 556, 556, 556, 556,
  556, 556, 889, 556, 556, 556, 556, 556, 278, 278, 278, 278, 611, 611, 611, 611, 611, 611, 611, 584, 611, 611, 611, 611, 611, 556, 611, 556
];

/** Windows-1252 codes for the characters it holds outside Latin-1. */
const CP1252: Record<string, number> = {
  '€': 0x80, '‚': 0x82, 'ƒ': 0x83, '„': 0x84, '…': 0x85, '†': 0x86, '‡': 0x87, 'ˆ': 0x88, '‰': 0x89, 'Š': 0x8a, '‹': 0x8b, 'Œ': 0x8c, 'Ž': 0x8e,
  '‘': 0x91, '’': 0x92, '“': 0x93, '”': 0x94, '•': 0x95, '–': 0x96, '—': 0x97, '˜': 0x98, '™': 0x99, 'š': 0x9a, '›': 0x9b, 'œ': 0x9c, 'ž': 0x9e, 'Ÿ': 0x9f
};
const WORDS: Record<string, string> = { '→': '->', '←': '<-', '↓': 'down', '↑': 'up', '≥': '>=', '≤': '<=', '✓': 'done', '↺': '', '−': '-', '\u00a0': ' ', '\u2009': ' ', '\u202f': ' ' };

/** A string as WinAnsi codes. */
export function winAnsi(s: string): number[] {
  const out: number[] = [];
  for (const ch of s) {
    const w = WORDS[ch];
    if (w !== undefined) { for (const c of w) out.push(c.charCodeAt(0)); continue; }
    const cp = ch.codePointAt(0)!;
    if (cp >= 32 && cp <= 126) out.push(cp);
    else if (cp >= 0xa0 && cp <= 0xff) out.push(cp);
    else if (CP1252[ch] !== undefined) out.push(CP1252[ch]!);
    else if (cp === 10 || cp === 9) out.push(32);
    else out.push(63); // '?'
  }
  return out;
}

export function textWidth(s: string, size: number, bold = false): number {
  const w = bold ? W_BOLD : W_REGULAR;
  return winAnsi(s).reduce((a, c) => a + (w[c - 32] ?? 556), 0) * (size / 1000);
}

/** Lines of at most `width` points, broken at spaces (a single long word is broken where it must be). */
export function wrap(s: string, width: number, size: number, bold = false): string[] {
  const out: string[] = [];
  for (const para of s.split('\n')) {
    let line = '';
    for (const word of para.split(/ +/)) {
      const next = line ? `${line} ${word}` : word;
      if (textWidth(next, size, bold) <= width) { line = next; continue; }
      if (line) out.push(line);
      line = word;
      while (textWidth(line, size, bold) > width && line.length > 1) {
        let k = line.length - 1;
        while (k > 1 && textWidth(line.slice(0, k), size, bold) > width) k--;
        out.push(line.slice(0, k));
        line = line.slice(k);
      }
    }
    out.push(line);
  }
  return out;
}

export type PdfBlock =
  | { kind: 'title'; text: string }
  | { kind: 'sub'; text: string }
  | { kind: 'section'; text: string }
  | { kind: 'row'; label: string; text: string }
  | { kind: 'para'; text: string };

const PAGE_W = 595.28, PAGE_H = 841.89, M = 48, LABEL_W = 112, GAP = 10;

const esc = (codes: number[]) => codes.map((c) => (c === 0x28 || c === 0x29 || c === 0x5c ? `\\${String.fromCharCode(c)}` : c < 32 || c > 126 ? `\\${c.toString(8).padStart(3, '0')}` : String.fromCharCode(c))).join('');
const num = (n: number) => (Math.round(n * 100) / 100).toString();

/** The PDF file's bytes: the blocks in order on as many pages as they need, the footer and page number on each. */
export function pdfBytes(blocks: readonly PdfBlock[], foot: string, title: string): Uint8Array<ArrayBuffer> {
  const pages: string[][] = [[]];
  let y = PAGE_H - M;
  const ops = () => pages[pages.length - 1]!;
  const text = (x: number, yy: number, s: string, size: number, bold: boolean, grey = false) => {
    ops().push(`BT ${grey ? '0.38 0.4 0.44 rg' : '0.07 0.09 0.12 rg'} /${bold ? 'F2' : 'F1'} ${num(size)} Tf 1 0 0 1 ${num(x)} ${num(yy)} Tm (${esc(winAnsi(s))}) Tj ET`);
  };
  const need = (h: number) => {
    if (y - h < M + 40) { pages.push([]); y = PAGE_H - M; }
  };
  const fullW = PAGE_W - 2 * M;
  for (const b of blocks) {
    if (b.kind === 'title') {
      const ls = wrap(b.text, fullW, 18, true);
      need(ls.length * 22);
      for (const l of ls) { y -= 20; text(M, y, l, 18, true); }
      y -= 4;
    } else if (b.kind === 'sub') {
      const ls = wrap(b.text, fullW, 10);
      need(ls.length * 13);
      for (const l of ls) { y -= 13; text(M, y, l, 10, false, true); }
      y -= 6;
    } else if (b.kind === 'section') {
      need(40);
      y -= 18;
      text(M, y, b.text.toUpperCase(), 8.5, true, true);
      y -= 5;
      ops().push(`0.85 0.87 0.9 RG 0.6 w ${num(M)} ${num(y)} m ${num(PAGE_W - M)} ${num(y)} l S`);
    } else if (b.kind === 'row') {
      const tl = wrap(b.text, fullW - LABEL_W - GAP, 10);
      const ll = wrap(b.label, LABEL_W, 9, true);
      const n = Math.max(tl.length, ll.length);
      let at = 0;
      while (at < n) {
        need(14);
        const room = Math.max(1, Math.floor((y - M - 40) / 13));
        const take = Math.min(room, n - at);
        const y0 = y;
        for (let i = 0; i < take; i++) {
          y -= 13;
          if (ll[at + i]) text(M, y, ll[at + i]!, 9, true, true);
          if (tl[at + i]) text(M + LABEL_W + GAP, y, tl[at + i]!, 10, false);
        }
        at += take;
        if (at < n) { pages.push([]); y = PAGE_H - M; } else if (y0 !== y) y -= 3;
      }
    } else {
      const ls = wrap(b.text, fullW, 10);
      for (const l of ls) { need(13); y -= 13; text(M, y, l, 10, false); }
      y -= 4;
    }
  }
  const fl = wrap(foot, fullW - 50, 8);
  pages.forEach((p, i) => {
    let fy = M - 6 + fl.length * 10;
    for (const l of fl) { fy -= 10; p.push(`BT 0.38 0.4 0.44 rg /F1 8 Tf 1 0 0 1 ${num(M)} ${num(fy)} Tm (${esc(winAnsi(l))}) Tj ET`); }
    const pn = `${i + 1} / ${pages.length}`;
    p.push(`BT 0.38 0.4 0.44 rg /F1 8 Tf 1 0 0 1 ${num(PAGE_W - M - textWidth(pn, 8))} ${num(M - 16)} Tm (${pn}) Tj ET`);
  });

  // Objects: 1 catalog, 2 pages, 3 and 4 fonts, 5 info, then a page and its content for each page.
  const objs: string[] = [];
  const kids = pages.map((_, i) => `${6 + i * 2} 0 R`).join(' ');
  objs[1] = '<< /Type /Catalog /Pages 2 0 R >>';
  objs[2] = `<< /Type /Pages /Kids [${kids}] /Count ${pages.length} >>`;
  objs[3] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>';
  objs[4] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>';
  objs[5] = `<< /Title (${esc(winAnsi(title))}) /Producer (Metabolic Intelligence, made on the member's phone) >>`;
  pages.forEach((p, i) => {
    const content = p.join('\n');
    objs[6 + i * 2] = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${num(PAGE_W)} ${num(PAGE_H)}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${7 + i * 2} 0 R >>`;
    objs[7 + i * 2] = `<< /Length ${content.length} >>\nstream\n${content}\nendstream`;
  });
  let out = '%PDF-1.4\n%\u00e2\u00e3\u00cf\u00d3\n';
  const offsets: number[] = [];
  for (let k = 1; k < objs.length; k++) {
    offsets[k] = out.length;
    out += `${k} 0 obj\n${objs[k]}\nendobj\n`;
  }
  const xref = out.length;
  out += `xref\n0 ${objs.length}\n0000000000 65535 f \n`;
  for (let k = 1; k < objs.length; k++) out += `${String(offsets[k]).padStart(10, '0')} 00000 n \n`;
  out += `trailer\n<< /Size ${objs.length} /Root 1 0 R /Info 5 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  // Every character above is one byte (the text is escaped to ASCII), so offsets and lengths are byte counts.
  const bytes = new Uint8Array(out.length);
  for (let i = 0; i < out.length; i++) bytes[i] = out.charCodeAt(i) & 0xff;
  return bytes;
}
