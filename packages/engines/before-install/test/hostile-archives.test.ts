// Behaviour held here: hostile archives.
import { describe, expect, it } from 'vitest';

const mod = async () => (await import(process.env.TAR_MODULE ?? '../src/tar')) as typeof import('../src/tar');
const enc = (s: string) => new TextEncoder().encode(s);

/** a 512 byte header with a right check value; `sizeField` is written as given, so a hostile size can be sent */
function raw(name: string, sizeField: string, type = '0'): Uint8Array {
  const h = new Uint8Array(512);
  h.set(enc(name).subarray(0, 100), 0);
  h.set(enc('0000644\0'), 100);
  h.set(enc(sizeField.padEnd(11, '\0').slice(0, 12)), 124);
  h.set(enc('        '), 148);
  h[156] = type.charCodeAt(0);
  h.set(enc('ustar\0'), 257);
  const sum = h.reduce((s, x) => s + x, 0);
  h.set(enc(`${sum.toString(8).padStart(6, '0')}\0 `), 148);
  return h;
}
const pad = (b: Uint8Array) => { const o = new Uint8Array(Math.ceil(b.length / 512) * 512); o.set(b); return o; };
const entry = (name: string, body: Uint8Array | string = '', type = '0', sizeField?: string) => {
  const b = typeof body === 'string' ? enc(body) : body;
  return [raw(name, sizeField ?? b.length.toString(8).padStart(11, '0'), type), pad(b)];
};
async function tgz(parts: Uint8Array[], end = true): Promise<Uint8Array> {
  const all = end ? [...parts, new Uint8Array(1024)] : parts;
  const tar = new Uint8Array(all.reduce((s, b) => s + b.length, 0));
  let o = 0;
  for (const b of all) { tar.set(b, o); o += b.length; }
  return new Uint8Array(await new Response(new Blob([tar]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer());
}

describe('a size that is not a plain octal number is refused, not followed', () => {
  // an old reader loops for ever on these four types, so each one is checked with a hard stop
  it.each(['5', 'g', 'L', 'x', '2', '0'])('negative size "-1000" on type %s', async (type) => {
    const { readTgz } = await mod();
    const bytes = await tgz([raw('package/a', '-1000', type), ...entry('package/b.js', 'x')]);
    await expect(readTgz(bytes)).rejects.toMatchObject({ kind: 'broken' });
  }, 8000);
  it.each(['999', '12ab', '0x10', ' ', '1e3', '--5'])('size text "%s"', async (sz) => {
    const { readTgz } = await mod();
    const bytes = await tgz([raw('package/a.js', sz.trim() === '' ? '77777777777' : sz), ...entry('package/b.js', 'x')]);
    await expect(readTgz(bytes)).rejects.toMatchObject({ kind: 'broken' });
  }, 8000);
  it('a size larger than the whole archive is refused', async () => {
    const { readTgz } = await mod();
    await expect(readTgz(await tgz([raw('package/a.js', '77777777777')]))).rejects.toMatchObject({ kind: 'broken' });
  });
});

describe('PAX and long name headers: a body is capped and read in one pass', () => {
  it('a 200,000 digit PAX body is refused at once (an unanchored regex took minutes)', async () => {
    const { readTgz } = await mod();
    const t0 = Date.now();
    const bytes = await tgz([...entry('package/pax', '1'.repeat(200_000), 'x'), ...entry('package/a.js', 'x')]);
    await expect(readTgz(bytes)).rejects.toMatchObject({ kind: 'broken' });
    expect(Date.now() - t0).toBeLessThan(1500);
  }, 8000);
  it('a 60,000 digit PAX body that is under the cap is read in well under a second', async () => {
    const { readTgz } = await mod();
    const t0 = Date.now();
    const a = await readTgz(await tgz([...entry('package/pax', '1'.repeat(60_000), 'x'), ...entry('package/a.js', 'x')]));
    expect([...a.files.keys()]).toEqual(['a.js']);
    expect(Date.now() - t0).toBeLessThan(1500);
  }, 8000);
  it('a real PAX path record still names the file', async () => {
    const { readTgz } = await mod();
    const rec = (k: string, v: string) => { const base = ` ${k}=${v}\n`; let n = base.length + 1; while (`${n}${base}`.length !== n) n = `${n}${base}`.length; return `${n}${base}`; };
    const a = await readTgz(await tgz([...entry('package/pax', rec('path', 'package/deep/named.js'), 'x'), ...entry('package/short', 'ok')]));
    expect([...a.files.keys()]).toEqual(['deep/named.js']);
  });
  it('a long name entry over the cap is refused', async () => {
    const { readTgz } = await mod();
    await expect(readTgz(await tgz([...entry('package/L', 'a'.repeat(70_000), 'L'), ...entry('x', 'y')]))).rejects.toMatchObject({ kind: 'broken' });
  });
});

describe('a path that leaves the package is skipped, whatever its first part is', () => {
  it.each(['../evil.js', '../../evil.js', '/etc/evil.js', 'package/../../evil.js', 'package\\..\\evil.js', 'package/a/../../../evil.js', 'evil.js'])('%s', async (name) => {
    const { readTgz } = await mod();
    const a = await readTgz(await tgz([...entry(name, 'x'), ...entry('package/ok.js', 'y')]));
    expect([...a.files.keys()]).toEqual(['ok.js']);
    expect(a.notes.join(' ')).toContain('leaves the package');
  });
});

describe('every header counts toward the limit, and the notes stay short', () => {
  it('12 folders and 12 links with a limit of 10', async () => {
    const { readTgz, LIMITS } = await mod();
    const dirs = Array.from({ length: 12 }, (_, i) => entry(`package/d${i}/`, '', '5')).flat();
    const links = Array.from({ length: 12 }, (_, i) => entry(`package/l${i}`, '', '2')).flat();
    await expect(readTgz(await tgz(dirs), { ...LIMITS, files: 10 })).rejects.toMatchObject({ kind: 'too_large' });
    await expect(readTgz(await tgz(links), { ...LIMITS, files: 10 })).rejects.toMatchObject({ kind: 'too_large' });
  });
  it('4,000 skipped links keep at most 51 notes, each cut at 200 characters', async () => {
    const { readTgz } = await mod();
    const links = Array.from({ length: 4000 }, (_, i) => entry(`package/${'long'.repeat(20)}${i}`, '', '2')).flat();
    const a = await readTgz(await tgz([...links, ...entry('package/a.js', 'x')]));
    expect(a.files.has('a.js')).toBe(true);
    expect(a.notes.length).toBeLessThanOrEqual(51);
    expect(a.notes.every((n) => n.length <= 260)).toBe(true);
    expect(a.notes.join(' ')).toMatch(/more skipped/);
  });
  it('a 60,000 character link name is cut in the note', async () => {
    const { readTgz } = await mod();
    const a = await readTgz(await tgz([...entry('package/L', 'a'.repeat(60_000), 'L'), ...entry('x', '', '2'), ...entry('package/a.js', 'x')]));
    expect(a.notes[0].length).toBeLessThanOrEqual(260);
  });
});

describe('an archive shorter than one header is damaged, not empty', () => {
  it('gzip of "hello"', async () => {
    const { readTgz } = await mod();
    const bytes = new Uint8Array(await new Response(new Blob([enc('hello')]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer());
    await expect(readTgz(bytes)).rejects.toMatchObject({ kind: 'broken' });
  });
});
