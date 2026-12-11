// Property list reader (text XML and binary bplist00) and a small binary writer for test files.

export type PlistValue = string | number | boolean | null | Uint8Array | Date | PlistValue[] | { [k: string]: PlistValue };
export class PlistError extends Error {
  constructor(m: string) { super(m); this.name = 'PlistError'; }
}

export function parsePlist(bytes: Uint8Array): PlistValue {
  const head = new TextDecoder('latin1').decode(bytes.subarray(0, 8));
  if (head === 'bplist00') return parseBinary(bytes);
  return parseXml(new TextDecoder().decode(bytes));
}

// ---------- XML ----------
const ENT: Record<string, string> = { '&lt;': '<', '&gt;': '>', '&amp;': '&', '&quot;': '"', '&apos;': "'" };
const unescapeXml = (s: string) =>
  s
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(parseInt(d, 10)))
    .replace(/&(lt|gt|amp|quot|apos);/g, (m) => ENT[m]);

function parseXml(text: string): PlistValue {
  const re = /<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<!DOCTYPE[^>]*>|<(\/?)([A-Za-z]+)(?:\s+[^>]*?)?\s*(\/?)>([^<]*)/g;
  const toks: { close: boolean; self: boolean; tag: string; text: string }[] = [];
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    if (!m[2]) continue;
    toks.push({ close: m[1] === '/', self: m[3] === '/', tag: m[2], text: m[4] });
  }
  let i = 0;
  const skipTo = (tag: string) => {
    while (i < toks.length && !(toks[i].close && toks[i].tag === tag)) i++;
    if (i >= toks.length) throw new PlistError(`Unexpected end of plist (no </${tag}>)`);
    i++;
  };
  function value(): PlistValue {
    const t = toks[i++];
    if (!t) throw new PlistError('Unexpected end of plist');
    if (t.close) throw new PlistError(`Unexpected </${t.tag}>`);
    switch (t.tag) {
      case 'true': if (!t.self) skipTo('true'); return true;
      case 'false': if (!t.self) skipTo('false'); return false;
      case 'string': { const v = t.self ? '' : unescapeXml(t.text); if (!t.self) skipTo('string'); return v; }
      case 'integer': { const v = t.self ? 0 : Number(t.text.trim()); if (!t.self) skipTo('integer'); return Number.isNaN(v) ? 0 : v; }
      case 'real': { const v = t.self ? 0 : Number(t.text.trim()); if (!t.self) skipTo('real'); return Number.isNaN(v) ? 0 : v; }
      case 'date': { const v = t.self ? new Date(0) : new Date(t.text.trim()); if (!t.self) skipTo('date'); return v; }
      case 'data': {
        let b: Uint8Array;
        try { b = t.self ? new Uint8Array(0) : Uint8Array.from(atob(t.text.replace(/\s+/g, '')), (c) => c.charCodeAt(0)); } catch { throw new PlistError('A <data> value is not base64'); }
        if (!t.self) skipTo('data');
        return b;
      }
      case 'array': {
        const out: PlistValue[] = [];
        if (t.self) return out;
        while (i < toks.length && !(toks[i].close && toks[i].tag === 'array')) out.push(value());
        if (i >= toks.length) throw new PlistError('Unexpected end of plist (no </array>)');
        i++;
        return out;
      }
      case 'dict': {
        const out: { [k: string]: PlistValue } = {};
        if (t.self) return out;
        while (i < toks.length && !(toks[i].close && toks[i].tag === 'dict')) {
          const k = toks[i++];
          if (k.close || k.tag !== 'key') throw new PlistError('Expected a key in dict');
          const key = k.self ? '' : unescapeXml(k.text);
          if (!k.self) skipTo('key');
          out[key] = value();
        }
        if (i >= toks.length) throw new PlistError('Unexpected end of plist (no </dict>)');
        i++;
        return out;
      }
      default:
        throw new PlistError(`Unknown plist tag <${t.tag}>`);
    }
  }
  while (i < toks.length && toks[i].tag !== 'plist') i++;
  if (i >= toks.length) throw new PlistError('No <plist> element found');
  i++;
  return value();
}

// ---------- binary ----------
function parseBinary(b: Uint8Array): PlistValue {
  if (b.length < 40) throw new PlistError('Binary plist is too short');
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const t = b.length - 32;
  const offSize = dv.getUint8(t + 6);
  const refSize = dv.getUint8(t + 7);
  const numObjs = Number(dv.getBigUint64(t + 8));
  const top = Number(dv.getBigUint64(t + 16));
  const tableOff = Number(dv.getBigUint64(t + 24));
  if (offSize < 1 || offSize > 8 || refSize < 1 || refSize > 8) throw new PlistError('Binary plist has a bad size field');
  if (!Number.isSafeInteger(numObjs) || !Number.isSafeInteger(tableOff) || tableOff < 8 || tableOff + numObjs * offSize > t) throw new PlistError('Binary plist offset table is out of range');
  const need = (o: number, n: number) => {
    if (o < 0 || n < 0 || o + n > t) throw new PlistError('Binary plist reads past the end of the object area');
  };
  const uint = (o: number, n: number) => {
    need(o, n);
    let v = 0;
    for (let k = 0; k < n; k++) v = v * 256 + b[o + k];
    return v;
  };
  const offsetOf = (n: number) => uint(tableOff + n * offSize, offSize);
  const active = new Set<number>();
  const read = (n: number, depth: number): PlistValue => {
    if (n < 0 || n >= numObjs) throw new PlistError('Binary plist object index out of range');
    if (depth > 64) throw new PlistError('Binary plist is nested too deeply');
    if (active.has(n)) throw new PlistError('Binary plist loops back on itself');
    let p = offsetOf(n);
    need(p, 1);
    const marker = b[p++];
    const hi = marker >> 4;
    const lo = marker & 15;
    const len = () => {
      if (lo !== 15) return lo;
      need(p, 1);
      const m = b[p++];
      if (m >> 4 !== 1) throw new PlistError('Binary plist has a bad length marker');
      const nb = 1 << (m & 15);
      if (nb > 4) throw new PlistError('Binary plist length is too large');
      const v = uint(p, nb);
      p += nb;
      return v;
    };
    active.add(n);
    try {
      switch (hi) {
        case 0x0: return marker === 0x09 ? true : marker === 0x08 ? false : null;
        case 0x1: {
          if (lo > 3) throw new PlistError('Binary plist integer is too large');
          const nb = 1 << lo;
          need(p, nb);
          if (nb === 8) return Number(dv.getBigInt64(p)); // two's complement, signed
          return uint(p, nb);
        }
        case 0x2: need(p, lo === 3 ? 8 : 4); return lo === 3 ? dv.getFloat64(p) : dv.getFloat32(p);
        case 0x3: need(p, 8); return new Date((dv.getFloat64(p) + 978307200) * 1000);
        case 0x4: { const l = len(); need(p, l); return b.slice(p, p + l); }
        case 0x5: { const l = len(); need(p, l); return new TextDecoder('latin1').decode(b.subarray(p, p + l)); }
        case 0x6: { const l = len(); need(p, l * 2); let s = ''; for (let k = 0; k < l; k++) s += String.fromCharCode(dv.getUint16(p + k * 2)); return s; }
        case 0x7: { const l = len(); need(p, l); return new TextDecoder().decode(b.subarray(p, p + l)); }
        case 0x8: return uint(p, lo + 1);
        case 0xa:
        case 0xc: {
          const l = len();
          need(p, l * refSize);
          const out: PlistValue[] = [];
          for (let k = 0; k < l; k++) out.push(read(uint(p + k * refSize, refSize), depth + 1));
          return out;
        }
        case 0xd: {
          const l = len();
          need(p, l * 2 * refSize);
          const out: { [k: string]: PlistValue } = {};
          for (let k = 0; k < l; k++) {
            const key = read(uint(p + k * refSize, refSize), depth + 1);
            out[String(key)] = read(uint(p + (l + k) * refSize, refSize), depth + 1);
          }
          return out;
        }
        default: throw new PlistError(`Unknown binary plist marker 0x${marker.toString(16)}`);
      }
    } finally {
      active.delete(n);
    }
  };
  try {
    return read(top, 0);
  } catch (e) {
    if (e instanceof RangeError) throw new PlistError('Binary plist is damaged');
    throw e;
  }
}

/** Writes a binary plist (strings, integers, booleans, arrays, dicts). For test files. */
export function writeBinaryPlist(root: PlistValue): Uint8Array {
  const objs: number[][] = [];
  const refSize = 2;
  const lenBytes = (hi: number, n: number): number[] =>
    n < 15 ? [(hi << 4) | n] : [(hi << 4) | 15, 0x11, (n >> 8) & 255, n & 255];
  const add = (v: PlistValue): number => {
    const slot = objs.length;
    objs.push([]);
    let out: number[];
    if (typeof v === 'boolean') out = [v ? 0x09 : 0x08];
    else if (typeof v === 'number') {
      if (v < 0 || v > 0xffffffff) {
        const big = BigInt.asUintN(64, BigInt(v));
        out = [0x13, ...Array.from({ length: 8 }, (_, k) => Number((big >> BigInt(56 - 8 * k)) & 255n))];
      } else out = [0x12, (v >>> 24) & 255, (v >> 16) & 255, (v >> 8) & 255, v & 255];
    }
    else if (typeof v === 'string') {
      if (/^[\x00-\x7f]*$/.test(v)) out = [...lenBytes(5, v.length), ...[...v].map((c) => c.charCodeAt(0))];
      else out = [...lenBytes(6, v.length), ...[...v].flatMap((c) => [c.charCodeAt(0) >> 8, c.charCodeAt(0) & 255])];
    } else if (Array.isArray(v)) {
      const refs = v.map(add);
      out = [...lenBytes(0xa, v.length), ...refs.flatMap((r) => [r >> 8, r & 255])];
    } else if (v && typeof v === 'object' && !(v instanceof Uint8Array) && !(v instanceof Date)) {
      const keys = Object.keys(v);
      const kr = keys.map((k) => add(k));
      const vr = keys.map((k) => add((v as { [k: string]: PlistValue })[k]));
      out = [...lenBytes(0xd, keys.length), ...[...kr, ...vr].flatMap((r) => [r >> 8, r & 255])];
    } else out = [0x00];
    objs[slot] = out;
    return slot;
  };
  const top = add(root);
  const body: number[] = [...new TextEncoder().encode('bplist00')];
  const offsets: number[] = [];
  for (const o of objs) {
    offsets.push(body.length);
    body.push(...o);
  }
  const tableOff = body.length;
  for (const o of offsets) body.push((o >> 8) & 255, o & 255);
  const trailer = new Uint8Array(32);
  const tv = new DataView(trailer.buffer);
  trailer[6] = 2;
  trailer[7] = refSize;
  tv.setBigUint64(8, BigInt(objs.length));
  tv.setBigUint64(16, BigInt(top));
  tv.setBigUint64(24, BigInt(tableOff));
  return new Uint8Array([...body, ...trailer]);
}

/** Writes a text (XML) plist. For test files. */
export function writeXmlPlist(root: PlistValue): string {
  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const w = (v: PlistValue, ind: string): string => {
    if (typeof v === 'boolean') return `${ind}<${v}/>\n`;
    if (typeof v === 'number') return `${ind}<integer>${v}</integer>\n`;
    if (typeof v === 'string') return `${ind}<string>${esc(v)}</string>\n`;
    if (Array.isArray(v)) return `${ind}<array>\n${v.map((x) => w(x, ind + '  ')).join('')}${ind}</array>\n`;
    if (v && typeof v === 'object' && !(v instanceof Uint8Array) && !(v instanceof Date)) {
      const o = v as { [k: string]: PlistValue };
      return `${ind}<dict>\n${Object.keys(o).map((k) => `${ind}  <key>${esc(k)}</key>\n${w(o[k], ind + '  ')}`).join('')}${ind}</dict>\n`;
    }
    return `${ind}<string></string>\n`;
  };
  return `<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">\n<plist version="1.0">\n${w(root, '')}</plist>\n`;
}
