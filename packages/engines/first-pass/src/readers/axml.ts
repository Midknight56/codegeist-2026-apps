// Reader and writer of Android binary XML (the form of AndroidManifest.xml inside an APK).

export type AttrValue = string | number | boolean;
export interface XmlElement {
  name: string;
  attrs: Record<string, AttrValue>;
  children: XmlElement[];
}

const T_STRING_POOL = 0x0001;
const T_START_ELEMENT = 0x0102;
const T_END_ELEMENT = 0x0103;
const T_RESOURCE_MAP = 0x0180;
const DT_REF = 0x01;
const DT_STRING = 0x03;
const DT_INT_DEC = 0x10;
const DT_INT_HEX = 0x11;
const DT_BOOL = 0x12;

export class AxmlError extends Error {
  constructor(m: string) { super(m); this.name = 'AxmlError'; }
}

function readPool(dv: DataView, start: number, end: number): string[] {
  const count = dv.getUint32(start + 8, true);
  const flags = dv.getUint32(start + 16, true);
  const stringsStart = dv.getUint32(start + 20, true);
  const utf8 = (flags & 0x100) !== 0;
  if (count > 200_000 || start + 28 + count * 4 > end) throw new AxmlError('Damaged string table in manifest');
  const out: string[] = [];
  const base = start + stringsStart;
  const within = (o: number, n: number) => {
    if (o < start || o + n > end) throw new AxmlError('Damaged string table in manifest');
  };
  for (let i = 0; i < count; i++) {
    let p = base + dv.getUint32(start + 28 + i * 4, true);
    within(p, 2);
    if (utf8) {
      let n = dv.getUint8(p++);
      if (n & 0x80) n = ((n & 0x7f) << 8) | dv.getUint8(p++);
      let bl = dv.getUint8(p++);
      if (bl & 0x80) bl = ((bl & 0x7f) << 8) | dv.getUint8(p++);
      within(p, bl);
      out.push(new TextDecoder().decode(new Uint8Array(dv.buffer, dv.byteOffset + p, bl)));
    } else {
      let n = dv.getUint16(p, true);
      p += 2;
      if (n & 0x8000) {
        within(p, 2);
        n = ((n & 0x7fff) << 16) | dv.getUint16(p, true);
        p += 2;
      }
      within(p, n * 2);
      let s = '';
      for (let k = 0; k < n; k++) s += String.fromCharCode(dv.getUint16(p + k * 2, true));
      out.push(s);
    }
  }
  return out;
}

const ANDROID_NS = 'http://schemas.android.com/apk/res/android';
/** Android attributes that are found by resource id when the string table holds no name (resource optimised builds). */
const KNOWN_RES: Record<number, string> = {
  0x01010003: 'name', 0x0101021b: 'versionCode', 0x0101021c: 'versionName', 0x0101020c: 'minSdkVersion', 0x01010270: 'targetSdkVersion',
};

export function decodeAxml(bytes: Uint8Array): XmlElement {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.length < 8 || dv.getUint16(0, true) !== 0x0003) throw new AxmlError('Not Android binary XML');
  try {
    let pool: string[] = [];
    let resIds: number[] = [];
    const stack: XmlElement[] = [];
    let root: XmlElement | null = null;
    let p = dv.getUint16(2, true);
    while (p + 8 <= bytes.length) {
      const type = dv.getUint16(p, true);
      const hdr = dv.getUint16(p + 2, true);
      const size = dv.getUint32(p + 4, true);
      if (size < 8 || p + size > bytes.length) throw new AxmlError('Damaged chunk in manifest');
      if (type === T_STRING_POOL) pool = readPool(dv, p, p + size);
      else if (type === T_RESOURCE_MAP) {
        resIds = [];
        for (let o = p + hdr; o + 4 <= p + size; o += 4) resIds.push(dv.getUint32(o, true));
      } else if (type === T_START_ELEMENT) {
        const ext = p + hdr;
        const nameIdx = dv.getInt32(ext + 4, true);
        const attrStart = dv.getUint16(ext + 8, true);
        const attrSize = dv.getUint16(ext + 10, true);
        const attrCount = dv.getUint16(ext + 12, true);
        if (attrSize < 20 || ext + attrStart + attrCount * attrSize > p + size) throw new AxmlError('Damaged element in manifest');
        const el: XmlElement = { name: pool[nameIdx] ?? '?', attrs: {}, children: [] };
        for (let i = 0; i < attrCount; i++) {
          const a = ext + attrStart + i * attrSize;
          const nsIdx = dv.getInt32(a, true);
          const an = dv.getInt32(a + 4, true);
          const raw = dv.getInt32(a + 8, true);
          const dt = dv.getUint8(a + 15);
          const data = dv.getUint32(a + 16, true);
          let key = pool[an];
          if (!key) key = KNOWN_RES[resIds[an]] ?? `attr${an}`;
          const uri = nsIdx >= 0 ? pool[nsIdx] : undefined;
          // an attribute from another namespace never takes the place of the Android one
          if (uri && uri !== ANDROID_NS) key = `${uri.split('/').filter(Boolean).pop()}:${key}`;
          let val: AttrValue;
          if (dt === DT_STRING) val = pool[data] ?? '';
          else if (dt === DT_BOOL) val = data !== 0;
          else if (dt === DT_INT_DEC) val = data | 0;
          else if (dt === DT_INT_HEX) val = data;
          else if (dt === DT_REF) val = `@0x${data.toString(16)}`;
          else val = raw >= 0 ? (pool[raw] ?? '') : data;
          el.attrs[key] = val;
        }
        if (stack.length) stack[stack.length - 1].children.push(el);
        else root = el;
        stack.push(el);
      } else if (type === T_END_ELEMENT) stack.pop();
      p += size;
    }
    if (!root) throw new AxmlError('Manifest has no root element');
    return root;
  } catch (e) {
    if (e instanceof AxmlError) throw e;
    throw new AxmlError(`Damaged manifest (${(e as Error).message})`);
  }
}

export function walk(el: XmlElement, fn: (e: XmlElement) => void): void {
  fn(el);
  for (const c of el.children) walk(c, fn);
}

// ---- writer (test file maker) ----
export interface EncodeOptions {
  /** write the string table as UTF-8 */
  utf8?: boolean;
  /** leave the names of known Android attributes empty in the string table and give them in the resource map */
  resourceIds?: boolean;
  /** give attributes written as "prefix:name" their own namespace */
  namespaces?: boolean;
}
const RES_OF: Record<string, number> = Object.fromEntries(Object.entries(KNOWN_RES).map(([id, n]) => [n, Number(id)]));

export function encodeAxml(root: XmlElement, opt: EncodeOptions = {}): Uint8Array {
  const strings: string[] = [];
  const special = new Map<number, number>(); // pool index -> resource id
  const idx = (s: string) => {
    let i = strings.indexOf(s);
    if (i < 0) {
      strings.push(s);
      i = strings.length - 1;
    }
    return i;
  };
  const attrNameIdx = (k: string) => {
    if (opt.resourceIds && RES_OF[k] !== undefined) {
      const key = `\u0000res:${k}`;
      const i = idx(key);
      special.set(i, RES_OF[k]);
      return i;
    }
    return idx(k);
  };
  const body: number[][] = [];
  const u32 = (n: number) => [n & 255, (n >> 8) & 255, (n >> 16) & 255, (n >>> 24) & 255];
  const u16 = (n: number) => [n & 255, (n >> 8) & 255];
  const emit = (el: XmlElement) => {
    const nameI = idx(el.name);
    const attrs = Object.entries(el.attrs).map(([k, v]) => {
      let ns = -1;
      let local = k;
      if (opt.namespaces) {
        const m = /^([a-z]+):(.+)$/.exec(k);
        if (m) {
          ns = idx(`http://schemas.android.com/${m[1]}`);
          local = m[2];
        } else ns = idx(ANDROID_NS);
      }
      const ni = attrNameIdx(local);
      if (typeof v === 'string') {
        const si = idx(v);
        return [...u32(ns), ...u32(ni), ...u32(si), ...u16(8), 0, DT_STRING, ...u32(si)];
      }
      if (typeof v === 'boolean') return [...u32(ns), ...u32(ni), ...u32(-1), ...u16(8), 0, DT_BOOL, ...u32(v ? 0xffffffff : 0)];
      return [...u32(ns), ...u32(ni), ...u32(-1), ...u16(8), 0, DT_INT_DEC, ...u32(v)];
    });
    const size = 36 + attrs.length * 20;
    body.push([
      ...u16(T_START_ELEMENT), ...u16(16), ...u32(size), ...u32(1), ...u32(-1),
      ...u32(-1), ...u32(nameI), ...u16(20), ...u16(20), ...u16(attrs.length), ...u16(0), ...u16(0), ...u16(0),
      ...attrs.flat(),
    ]);
    el.children.forEach(emit);
    body.push([...u16(T_END_ELEMENT), ...u16(16), ...u32(24), ...u32(1), ...u32(-1), ...u32(-1), ...u32(nameI)]);
  };
  emit(root);
  // string pool
  const strBytes: number[][] = strings.map((raw, i) => {
    const s = special.has(i) ? '' : raw;
    if (opt.utf8) {
      const b = [...new TextEncoder().encode(s)];
      const lenB = (n: number) => (n < 128 ? [n] : [(n >> 8) | 0x80, n & 255]);
      return [...lenB([...s].length), ...lenB(b.length), ...b, 0];
    }
    const o = [...u16(s.length)];
    for (let k = 0; k < s.length; k++) o.push(...u16(s.charCodeAt(k)));
    o.push(0, 0);
    return o;
  });
  const offsets: number[] = [];
  let acc = 0;
  for (const b of strBytes) {
    offsets.push(acc);
    acc += b.length;
  }
  while (acc % 4) {
    strBytes.push([0]);
    acc++;
  }
  const stringsStart = 28 + strings.length * 4;
  const poolSize = stringsStart + acc;
  const pool = [
    ...u16(T_STRING_POOL), ...u16(28), ...u32(poolSize), ...u32(strings.length), ...u32(0), ...u32(opt.utf8 ? 0x100 : 0),
    ...u32(stringsStart), ...u32(0), ...offsets.flatMap((o) => u32(o)), ...strBytes.flat(),
  ];
  const resChunk: number[] = [];
  if (special.size) {
    const n = Math.max(...special.keys()) + 1;
    const ids = Array.from({ length: n }, (_, i) => special.get(i) ?? 0);
    resChunk.push(...u16(T_RESOURCE_MAP), ...u16(8), ...u32(8 + n * 4), ...ids.flatMap((x) => u32(x)));
  }
  const all = [...pool, ...resChunk, ...body.flat()];
  return new Uint8Array([...u16(0x0003), ...u16(8), ...u32(all.length + 8), ...all]);
}
