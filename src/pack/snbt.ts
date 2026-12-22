/** Small reader for the SNBT dialect FTB Quests writes. Long numbers that would lose precision stay strings. */
export type Snbt = string | number | boolean | Snbt[] | { [key: string]: Snbt };

export function parseSnbt(text: string): Snbt {
  let i = 0;
  const skip = () => { while (i < text.length && (text[i] === ',' || /\s/.test(text[i]))) i++; };
  const fail = (why: string): never => { throw new Error(`Bad quest file: ${why} at character ${i}`); };
  const quoted = (): string => {
    const q = text[i++];
    let out = '';
    while (i < text.length && text[i] !== q) {
      if (text[i] === '\\') { i++; const c = text[i++]; out += c === 'n' ? '\n' : c === 't' ? '\t' : c; }
      else out += text[i++];
    }
    if (text[i++] !== q) fail('unterminated string');
    return out;
  };
  const bare = (stop: RegExp): string => {
    const start = i;
    while (i < text.length && !stop.test(text[i])) i++;
    return text.slice(start, i);
  };
  const scalar = (raw: string): Snbt => {
    if (raw === 'true') return true;
    if (raw === 'false') return false;
    const m = /^(-?\d+(?:\.\d+)?)[bslfdBSLFD]?$/.exec(raw);
    if (!m) return raw;
    const n = Number(m[1]);
    return Number.isInteger(n) && !Number.isSafeInteger(n) ? m[1] : n;
  };
  const value = (): Snbt => {
    skip();
    const c = text[i];
    if (c === '{') {
      i++;
      const obj: { [key: string]: Snbt } = {};
      for (skip(); text[i] !== '}'; skip()) {
        if (i >= text.length) fail('unclosed object');
        const key = text[i] === '"' || text[i] === "'" ? quoted() : bare(/[:\s]/);
        skip();
        if (text[i++] !== ':') fail('missing colon');
        obj[key] = value();
      }
      i++;
      return obj;
    }
    if (c === '[') {
      i++;
      if (/^[BIL];/.test(text.slice(i, i + 2))) i += 2;
      const arr: Snbt[] = [];
      for (skip(); text[i] !== ']'; skip()) {
        if (i >= text.length) fail('unclosed list');
        arr.push(value());
      }
      i++;
      return arr;
    }
    if (c === '"' || c === "'") return quoted();
    const raw = bare(/[,\s\]}]/);
    if (!raw) fail('expected a value');
    return scalar(raw);
  };
  return value();
}
