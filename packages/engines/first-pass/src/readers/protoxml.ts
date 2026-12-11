// The manifest inside an app bundle is the same XML as in an APK, written as Protocol Buffers. The message shapes are
// those of Android's resource tool (aapt2, "XmlNode"):
//   XmlNode      1 element, 2 text
//   XmlElement   1 namespace declaration, 2 namespace, 3 name, 4 attribute, 5 child
//   XmlAttribute 1 namespace, 2 name, 3 value, 4 source, 5 resource id, 6 compiled item
// Only the names, the values and the tree are read. Anything damaged is an error, never a guess.
import { AxmlError, type AttrValue, type XmlElement } from './axml';

const MAX_DEPTH = 40;
const ANDROID_NS = 'http://schemas.android.com/apk/res/android';
const NUMBERS = new Set(['versionCode', 'targetSdkVersion', 'minSdkVersion', 'maxSdkVersion', 'compileSdkVersion']);

/** The fields of one message that hold bytes (strings and nested messages). Numbers and fixed values are stepped over. */
function fields(b: Uint8Array): { field: number; body: Uint8Array }[] {
  const out: { field: number; body: Uint8Array }[] = [];
  let at = 0;
  const varint = () => {
    let v = 0;
    for (let shift = 0; shift < 64; shift += 7) {
      if (at >= b.length) throw new AxmlError('the bundle manifest ends too early');
      const byte = b[at++];
      v += (byte & 0x7f) * 2 ** shift;
      if (!(byte & 0x80)) return v;
    }
    throw new AxmlError('the bundle manifest holds a number that is too long');
  };
  while (at < b.length) {
    const tag = varint();
    const field = Math.floor(tag / 8);
    const kind = tag % 8;
    if (kind === 0) varint();
    else if (kind === 1) at += 8;
    else if (kind === 5) at += 4;
    else if (kind === 2) {
      const n = varint();
      if (n > b.length - at) throw new AxmlError('the bundle manifest ends too early');
      out.push({ field, body: b.subarray(at, at + n) });
      at += n;
    } else throw new AxmlError('the bundle manifest is not in the expected form');
    if (at > b.length) throw new AxmlError('the bundle manifest ends too early');
  }
  return out;
}

const text = (b: Uint8Array) => new TextDecoder('utf-8').decode(b);

function value(name: string, raw: string): AttrValue {
  if (NUMBERS.has(name) && /^\d{1,15}$/.test(raw)) return Number(raw);
  return raw === 'true' ? true : raw === 'false' ? false : raw;
}

function element(b: Uint8Array, depth: number): XmlElement {
  if (depth > MAX_DEPTH) throw new AxmlError('the bundle manifest is nested too deeply');
  const el: XmlElement = { name: '', attrs: {}, children: [] };
  for (const f of fields(b)) {
    if (f.field === 3) el.name = text(f.body);
    else if (f.field === 4) {
      const a = fields(f.body);
      const name = a.find((x) => x.field === 2);
      const raw = a.find((x) => x.field === 3);
      const space = a.find((x) => x.field === 1);
      const uri = space ? text(space.body) : '';
      // an attribute from another namespace never takes the place of the Android one
      const own = uri && uri !== ANDROID_NS ? `${uri.split('/').filter(Boolean).pop()}:` : '';
      if (name) el.attrs[`${own}${text(name.body)}`] = value(text(name.body), raw ? text(raw.body) : '');
    } else if (f.field === 5) {
      const child = fields(f.body).find((x) => x.field === 1); // a node with text only is not needed
      if (child) el.children.push(element(child.body, depth + 1));
    }
  }
  return el;
}

export function decodeProtoXml(bytes: Uint8Array): XmlElement {
  const root = fields(bytes).find((f) => f.field === 1);
  const el = root ? element(root.body, 0) : null;
  if (!el || el.name !== 'manifest') throw new AxmlError('the bundle manifest holds no manifest element');
  return el;
}
