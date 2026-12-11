// Behaviour held here: zip64 and frameworks.
import { describe, expect, it } from 'vitest';
import { RULES, readIpa, writeZip, zipEntries, zipEntry, type Context } from '../src';
import { ipaClean } from '../src/fixtures';
import { NOW } from './helpers';

const enc = (s: string) => new TextEncoder().encode(s);

/** The same small zip, rewritten in the 64 bit form: the classic counts and offsets say "look elsewhere". */
function zip64Of(zip: Uint8Array): Uint8Array {
  const dv = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);
  const eocd = zip.length - 22;
  const count = dv.getUint16(eocd + 10, true);
  const cdSize = dv.getUint32(eocd + 12, true);
  const cdOffset = dv.getUint32(eocd + 16, true);
  const end64 = new Uint8Array(56 + 20 + 22);
  const v = new DataView(end64.buffer);
  v.setUint32(0, 0x06064b50, true); v.setBigUint64(4, 44n, true); v.setBigUint64(24, BigInt(count), true); v.setBigUint64(32, BigInt(count), true);
  v.setBigUint64(40, BigInt(cdSize), true); v.setBigUint64(48, BigInt(cdOffset), true);
  v.setUint32(56, 0x07064b50, true); v.setBigUint64(64, BigInt(eocd), true); v.setUint32(72, 1, true);
  v.setUint32(76, 0x06054b50, true); v.setUint16(84, 0xffff, true); v.setUint16(86, 0xffff, true); v.setUint32(88, 0xffffffff, true); v.setUint32(92, 0xffffffff, true);
  const out = new Uint8Array(eocd + end64.length);
  out.set(zip.subarray(0, eocd), 0);
  out.set(end64, eocd);
  return out;
}

describe('a zip in the 64 bit form is read', () => {
  it('finds the entries and their bytes', async () => {
    const z = zip64Of(writeZip([{ name: 'a.txt', data: enc('hello') }, { name: 'b.txt', data: enc('there') }]));
    const entries = zipEntries(z);
    expect(entries.map((e) => e.name)).toEqual(['a.txt', 'b.txt']);
    expect(new TextDecoder().decode((await zipEntry(z, entries, 'b.txt'))!)).toBe('there');
  });
});

describe('a framework inside an app answers for its own required reason APIs', () => {
  const rule = RULES.find((r) => r.id === 'A11')!;
  const run = async (withApi: boolean) => {
    const base = ipaClean();
    const files = await Promise.all(zipEntries(base).map(async (e) => ({ name: e.name, data: (await zipEntry(base, zipEntries(base), e.name))! })));
    const app = /^Payload\/[^/]+\.app\//.exec(files[0].name)![0];
    files.push({ name: `${app}Frameworks/Kit.framework/Kit`, data: enc(withApi ? 'xx NSUserDefaults xx' : 'xx nothing xx') });
    const ios = await readIpa(writeZip(files));
    return rule.check({ now: NOW, ios, answers: {}, links: {} } as unknown as Context);
  };
  it('fails when its binary uses one its privacy file does not declare', async () => {
    const out = await run(true);
    expect(out.status).toBe('fail');
    expect(out.message).toContain('Kit.framework uses UserDefaults');
  });
  it('does not fail for a framework that uses none', async () => {
    expect((await run(false)).message).not.toContain('Kit.framework');
  });
});

describe('a ticked link is called ticked, not opened', () => {
  it('does not claim an answer from the web', () => {
    const rule = RULES.find((r) => r.id === 'G4')!;
    const q = 'google.privacyUrl';
    const url = 'https://example.com/p';
    const out = rule.check({ now: NOW, answers: { [q]: { value: url, answeredAt: '2026-12-01', by: 'a', version: '1' } }, links: { [url]: 200 } } as unknown as Context);
    expect(out.status).toBe('pass');
    expect(out.message).not.toContain('200');
    expect(out.message).toContain('ticked');
  });
});
