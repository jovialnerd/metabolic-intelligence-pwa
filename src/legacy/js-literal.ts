/**
 * Reads JavaScript object and array literals (as written in the old dashboards' <script>
 * blocks) WITHOUT running them: a small parser for objects, arrays, strings, numbers,
 * true/false/null/undefined, comments and trailing commas. Anything else (a function
 * call, a variable, a template string with ${…}) is refused with an error, never evaluated.
 */
export type JsValue = string | number | boolean | null | undefined | JsValue[] | { [k: string]: JsValue };

export class LiteralError extends Error {}

export function parseLiteral(src: string, start = 0): { value: JsValue; end: number } {
  let i = start;
  const n = src.length;

  const fail = (msg: string): never => {
    throw new LiteralError(`${msg} at ${i}`);
  };
  const ws = () => {
    for (;;) {
      while (i < n && /\s/.test(src[i]!)) i++;
      if (src.startsWith('//', i)) {
        const e = src.indexOf('\n', i);
        i = e < 0 ? n : e + 1;
      } else if (src.startsWith('/*', i)) {
        const e = src.indexOf('*/', i + 2);
        if (e < 0) fail('unclosed comment');
        i = e + 2;
      } else return;
    }
  };
  const str = (): string => {
    const q = src[i]!;
    i++;
    let out = '';
    while (i < n && src[i] !== q) {
      const c = src[i]!;
      if (q === '`' && c === '$' && src[i + 1] === '{') fail('template expression');
      if (c === '\\') {
        const e = src[i + 1];
        i += 2;
        if (e === 'n') out += '\n';
        else if (e === 't') out += '\t';
        else if (e === 'r') out += '\r';
        else if (e === 'u') {
          if (src[i] === '{') {
            const close = src.indexOf('}', i);
            out += String.fromCodePoint(parseInt(src.slice(i + 1, close), 16));
            i = close + 1;
          } else {
            out += String.fromCharCode(parseInt(src.slice(i, i + 4), 16));
            i += 4;
          }
        } else if (e === 'x') {
          out += String.fromCharCode(parseInt(src.slice(i, i + 2), 16));
          i += 2;
        } else if (e === '\n') {
          /* line continuation */
        } else out += e ?? '';
      } else {
        out += c;
        i++;
      }
    }
    if (i >= n) fail('unclosed string');
    i++;
    return out;
  };
  const ident = (): string => {
    const m = /^[A-Za-z_$][\w$]*/.exec(src.slice(i, i + 200));
    if (!m) fail('expected a name');
    i += m![0].length;
    return m![0];
  };
  const value = (): JsValue => {
    ws();
    const c = src[i];
    if (c === '{') {
      i++;
      const obj: { [k: string]: JsValue } = {};
      for (;;) {
        ws();
        if (src[i] === '}') {
          i++;
          return obj;
        }
        let key: string;
        const k = src[i];
        if (k === '"' || k === "'") key = str();
        else if (k !== undefined && /[0-9]/.test(k)) key = String(num());
        else key = ident();
        ws();
        if (src[i] !== ':') fail('expected ":"');
        i++;
        obj[key] = value();
        ws();
        if (src[i] === ',') i++;
        else if (src[i] !== '}') fail('expected "," or "}"');
      }
    }
    if (c === '[') {
      i++;
      const arr: JsValue[] = [];
      for (;;) {
        ws();
        if (src[i] === ']') {
          i++;
          return arr;
        }
        arr.push(value());
        ws();
        if (src[i] === ',') i++;
        else if (src[i] !== ']') fail('expected "," or "]"');
      }
    }
    if (c === '"' || c === "'" || c === '`') return str();
    if (c !== undefined && /[-+.0-9]/.test(c)) return num();
    const word = ident();
    if (word === 'true') return true;
    if (word === 'false') return false;
    if (word === 'null') return null;
    if (word === 'undefined') return undefined;
    return fail(`not a literal: ${word}`);
  };
  const num = (): number => {
    const m = /^[-+]?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?/.exec(src.slice(i, i + 40));
    if (!m) fail('bad number');
    i += m![0].length;
    return Number(m![0]);
  };
  const v = value();
  return { value: v, end: i };
}

/** The literal assigned by `const|let|var NAME =` in a script, or undefined if absent or not a plain literal. */
export function readConst(src: string, name: string): { value?: JsValue; error?: string } {
  const re = new RegExp(`(?:const|let|var)\\s+${name}\\s*=\\s*`);
  const m = re.exec(src);
  if (!m) return { error: `${name} not found` };
  try {
    return { value: parseLiteral(src, m.index + m[0].length).value };
  } catch (e) {
    return { error: `${name}: ${e instanceof Error ? e.message : String(e)}` };
  }
}
