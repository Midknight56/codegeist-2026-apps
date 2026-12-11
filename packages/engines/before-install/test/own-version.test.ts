// A package that writes its own version number into a line does not make that line new every release.
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { analyse, readTgz } from '../src';
import { snapshotOf } from './helpers-snapshot';

const saved = (f: string) => fs.readFileSync(path.join(__dirname, 'saved', f));
const real = async (version: string) => {
  const record = JSON.parse(saved(`esbuild-${version}.json`).toString());
  const a = await readTgz(new Uint8Array(saved(`esbuild-${version}.tgz`)));
  return { name: 'esbuild', version, record, files: a.files, notes: a.notes, osv: [], depKnown: {} };
};
const made = (version: string, line: string) => snapshotOf({ 'package.json': JSON.stringify({ name: 'self', version }), 'go.js': line });

describe('the real update from esbuild 0.25.11 to 0.25.12', () => {
  it('has the same findings and none of them is new', async () => {
    const c = analyse(await real('0.25.12'), await real('0.25.11'));
    expect(c.counts).toMatchObject({ found: 11, newFound: 0 });
    expect(c.line).toContain('0 are new since 0.25.11.');
  });
});

describe('only the package\'s own old and new number are read as the same', () => {
  const was = `child_process.execSync('tool --build=1.4.0');\n`;
  it('the same line with the new number is not new', async () => {
    const c = analyse(await made('1.4.1', was.replace('1.4.0', '1.4.1')), await made('1.4.0', was));
    expect(c.counts.newFound).toBe(0);
  });
  it('another number is a changed line', async () => {
    const c = analyse(await made('1.4.1', was.replace('1.4.0', '9.9.9')), await made('1.4.0', was));
    expect(c.counts.newFound).toBe(1);
  });
  it('a change beside the number is a changed line', async () => {
    const c = analyse(await made('1.4.1', `child_process.execSync('tool2 --build=1.4.1');\n`), await made('1.4.0', was));
    expect(c.counts.newFound).toBe(1);
  });
  it('a longer number that only holds the version is left alone', async () => {
    const c = analyse(await made('1.4.1', `child_process.execSync('tool --host=11.4.10');\n`), await made('1.4.0', `child_process.execSync('tool --host=11.4.00');\n`));
    expect(c.counts.newFound).toBe(1);
  });
});
