// Writes small PDFs by hand, so the tests and the bench use files we made ourselves.
// It can write text pages, blank pages, scanned pages (one picture), a password lock (RC4, 128 bit)
// and a "saved again" update section with a second %%EOF and a Prev entry.
import { createHash } from 'node:crypto';
import { deflateSync } from 'node:zlib';
import type { RawImage } from '../src/types';

export interface PdfPageSpec {
  /** Text lines. No lines and no image means a blank page. */
  lines?: string[];
  image?: RawImage;
  /** Draw a light grey full page rectangle (a scanner background) before the rest. */
  greyBackground?: boolean;
  /** Draw this many outlined boxes (a form with no text). */
  boxes?: number;
}

export interface PdfInfo {
  Title?: string;
  Producer?: string;
  Creator?: string;
  CreationDate?: string;
  ModDate?: string;
}

export interface PdfSpec {
  pages: PdfPageSpec[];
  info?: PdfInfo;
  userPassword?: string;
  /** Append an update section: new info, a Prev entry, a second end of file mark, a new second ID. */
  update?: { info: PdfInfo };
}

const PAD = Buffer.from('28BF4E5E4E758A4164004E56FFFA01082E2E00B6D0683E802F0CA9FE6453697A', 'hex');

function rc4(key: Buffer, data: Buffer): Buffer {
  const s = new Uint8Array(256);
  for (let i = 0; i < 256; i++) s[i] = i;
  let j = 0;
  for (let i = 0; i < 256; i++) {
    j = (j + s[i] + key[i % key.length]) & 255;
    [s[i], s[j]] = [s[j], s[i]];
  }
  const out = Buffer.alloc(data.length);
  let a = 0;
  let b = 0;
  for (let k = 0; k < data.length; k++) {
    a = (a + 1) & 255;
    b = (b + s[a]) & 255;
    [s[a], s[b]] = [s[b], s[a]];
    out[k] = data[k] ^ s[(s[a] + s[b]) & 255];
  }
  return out;
}

const md5 = (b: Buffer) => createHash('md5').update(b).digest();
const padPw = (pw: string) => Buffer.concat([Buffer.from(pw, 'latin1'), PAD]).subarray(0, 32);

function xorKey(key: Buffer, n: number): Buffer {
  return Buffer.from(key.map((v) => v ^ n));
}

interface Crypt {
  O: Buffer;
  U: Buffer;
  P: number;
  key: Buffer;
  objectKey(num: number): Buffer;
}

function makeCrypt(userPw: string, id0: Buffer): Crypt {
  const ownerPw = 'owner-' + userPw;
  const P = -4;
  const pBytes = Buffer.alloc(4);
  pBytes.writeInt32LE(P);
  // Algorithm 3: the O entry.
  let h = md5(padPw(ownerPw));
  for (let i = 0; i < 50; i++) h = md5(h);
  const okey = h.subarray(0, 16);
  let O = rc4(okey, padPw(userPw));
  for (let i = 1; i <= 19; i++) O = rc4(xorKey(okey, i), O);
  // Algorithm 2: the file key.
  let k = md5(Buffer.concat([padPw(userPw), O, pBytes, id0]));
  for (let i = 0; i < 50; i++) k = md5(k.subarray(0, 16));
  const key = k.subarray(0, 16);
  // Algorithm 5: the U entry.
  let U = rc4(key, md5(Buffer.concat([PAD, id0])));
  for (let i = 1; i <= 19; i++) U = rc4(xorKey(key, i), U);
  U = Buffer.concat([U, Buffer.alloc(16)]);
  return {
    O,
    U,
    P,
    key,
    objectKey(num: number) {
      const ext = Buffer.from([num & 255, (num >> 8) & 255, (num >> 16) & 255, 0, 0]);
      return md5(Buffer.concat([key, ext])).subarray(0, 16);
    },
  };
}

class Writer {
  private chunks: Buffer[] = [];
  length = 0;
  offsets = new Map<number, number>();
  write(b: Buffer | string) {
    const buf = typeof b === 'string' ? Buffer.from(b, 'latin1') : b;
    this.chunks.push(buf);
    this.length += buf.length;
  }
  object(num: number, body: Buffer | string) {
    this.offsets.set(num, this.length);
    this.write(`${num} 0 obj\n`);
    this.write(body);
    this.write('\nendobj\n');
  }
  bytes(): Buffer {
    return Buffer.concat(this.chunks);
  }
}

const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');

function pdfString(value: string, crypt: Crypt | null, objNum: number): string {
  if (!crypt) return `(${esc(value)})`;
  const enc = rc4(crypt.objectKey(objNum), Buffer.from(value, 'latin1'));
  return `<${enc.toString('hex')}>`;
}

function infoBody(info: PdfInfo, crypt: Crypt | null, num: number): string {
  const parts = Object.entries(info).map(([k, v]) => `/${k} ${pdfString(v as string, crypt, num)}`);
  return `<< ${parts.join(' ')} >>`;
}

function streamObject(dict: string, data: Buffer, crypt: Crypt | null, num: number): Buffer {
  const body = crypt ? rc4(crypt.objectKey(num), data) : data;
  return Buffer.concat([
    Buffer.from(`<< ${dict} /Length ${body.length} >>\nstream\n`, 'latin1'),
    body,
    Buffer.from('\nendstream', 'latin1'),
  ]);
}

function xrefTable(w: Writer, nums: number[]): number {
  const pos = w.length;
  const sorted = [...nums].sort((a, b) => a - b);
  // Group into runs of consecutive numbers.
  const runs: number[][] = [];
  for (const n of sorted) {
    const last = runs[runs.length - 1];
    if (last && last[last.length - 1] === n - 1) last.push(n);
    else runs.push([n]);
  }
  w.write('xref\n');
  const withZero = sorted[0] === 0;
  void withZero;
  for (const run of runs) {
    w.write(`${run[0]} ${run.length}\n`);
    for (const n of run) {
      if (n === 0) w.write('0000000000 65535 f \n');
      else w.write(`${String(w.offsets.get(n)).padStart(10, '0')} 00000 n \n`);
    }
  }
  return pos;
}

export function buildPdf(spec: PdfSpec): Uint8Array {
  const id0 = createHash('md5').update(JSON.stringify(spec.info ?? {}) + spec.pages.length + (spec.userPassword ?? '')).digest();
  const crypt = spec.userPassword ? makeCrypt(spec.userPassword, id0) : null;
  const w = new Writer();
  w.write('%PDF-1.6\n%\xE2\xE3\xCF\xD3\n');

  const pageCount = spec.pages.length;
  // Object numbers: 1 catalog, 2 pages, 3 font, 4 info, 5 encrypt (if any), then pages.
  const encNum = 5;
  let next = crypt ? 6 : 5;
  const pageNums: number[] = [];
  const objs: { num: number; body: Buffer | string }[] = [];

  for (let i = 0; i < pageCount; i++) {
    const p = spec.pages[i];
    const pageNum = next++;
    const contentNum = next++;
    const imgNum = p.image ? next++ : 0;
    pageNums.push(pageNum);
    let content = '';
    if (p.greyBackground) content += 'q 0.87 0.87 0.86 rg 0 0 595 842 re f Q\n';
    for (let b = 0; b < (p.boxes ?? 0); b++) content += `${50 + (b % 6) * 80} ${100 + Math.floor(b / 6) * 60} 60 40 re S
`;
    if (p.lines && p.lines.length) {
      content += 'BT /F1 12 Tf 72 760 Td 18 TL\n';
      for (const line of p.lines) content += `(${esc(line)}) Tj T*\n`;
      content += 'ET\n';
    }
    if (p.image) {
      content += 'q 595 0 0 842 0 0 cm /Im1 Do Q\n';
    }
    const resources = `/Resources << /Font << /F1 3 0 R >>${p.image ? ` /XObject << /Im1 ${imgNum} 0 R >>` : ''} >>`;
    objs.push({
      num: pageNum,
      body: `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] ${resources} /Contents ${contentNum} 0 R >>`,
    });
    objs.push({ num: contentNum, body: streamObject('', Buffer.from(content, 'latin1'), crypt, contentNum) });
    if (p.image) {
      const rgb = Buffer.alloc(p.image.width * p.image.height * 3);
      for (let k = 0; k < p.image.width * p.image.height; k++) {
        rgb[k * 3] = p.image.data[k * 4];
        rgb[k * 3 + 1] = p.image.data[k * 4 + 1];
        rgb[k * 3 + 2] = p.image.data[k * 4 + 2];
      }
      objs.push({
        num: imgNum,
        body: streamObject(
          `/Type /XObject /Subtype /Image /Width ${p.image.width} /Height ${p.image.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /FlateDecode`,
          deflateSync(rgb),
          crypt,
          imgNum,
        ),
      });
    }
  }

  w.object(1, '<< /Type /Catalog /Pages 2 0 R >>');
  w.object(2, `<< /Type /Pages /Kids [${pageNums.map((n) => `${n} 0 R`).join(' ')}] /Count ${pageCount} >>`);
  w.object(3, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
  w.object(4, infoBody(spec.info ?? {}, crypt, 4));
  if (crypt) {
    w.object(
      encNum,
      `<< /Filter /Standard /V 2 /R 3 /Length 128 /P ${crypt.P} /O <${crypt.O.toString('hex')}> /U <${crypt.U.toString('hex')}> >>`,
    );
  }
  for (const o of objs) w.object(o.num, o.body);

  const allNums = [0, 1, 2, 3, 4, ...(crypt ? [encNum] : []), ...objs.map((o) => o.num)];
  const size = Math.max(...allNums) + 1;
  const idHex = (b: Buffer) => `<${b.toString('hex')}>`;
  const startXref1 = xrefTable(w, allNums);
  w.write(
    `trailer\n<< /Size ${size} /Root 1 0 R /Info 4 0 R ${crypt ? `/Encrypt ${encNum} 0 R ` : ''}/ID [${idHex(id0)} ${idHex(id0)}] >>\nstartxref\n${startXref1}\n%%EOF\n`,
  );

  if (spec.update) {
    const id1 = createHash('md5').update('updated' + JSON.stringify(spec.update.info)).digest();
    const newInfoNum = 4;
    w.object(newInfoNum, infoBody(spec.update.info, crypt, newInfoNum));
    const pos2 = xrefTable(w, [newInfoNum]);
    w.write(
      `trailer\n<< /Size ${size} /Root 1 0 R /Info 4 0 R ${crypt ? `/Encrypt ${encNum} 0 R ` : ''}/Prev ${startXref1} /ID [${idHex(id0)} ${idHex(id1)}] >>\nstartxref\n${pos2}\n%%EOF\n`,
    );
  }
  return new Uint8Array(w.bytes());
}

export function pdfDate(iso: string): string {
  // 2026-11-01T12:00:00Z -> D:20261101120000Z
  return 'D:' + iso.replace(/[-:]/g, '').replace('T', '').replace(/\.\d+/, '');
}
