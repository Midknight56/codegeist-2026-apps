// Behaviour held here: decisions and obfuscation.
import { describe, expect, it } from 'vitest';
import { analyse, createRegistry, record, writeTgz, type Approval } from '../src';
import { gardenFetch, GARDEN } from '../src/fixtures';
import { snapshotOf } from './helpers-snapshot';

const entry = (state: Approval['state'], fingerprint: string): Approval => ({ name: 'p', version: '1.0.0', fingerprint, state, reasons: {} });

describe('a newer decision ends the older one, whichever it was', () => {
  it('an approval after a refusal leaves no live refusal', () => {
    const list = record([entry('refused', 'a')], entry('approved', 'b'));
    expect(list.map((x) => x.state)).toEqual(['replaced', 'approved']);
  });
  it('a refusal after an approval, as before', () => {
    expect(record([entry('approved', 'a')], entry('refused', 'a')).map((x) => x.state)).toEqual(['replaced', 'refused']);
  });
});

describe('the lines around a finding', () => {
  it('come with it, with their numbers', async () => {
    const { cur, prev } = await createRegistry({ fetch: gardenFetch() }).pair(GARDEN, '2.3.1');
    const f = analyse(cur, prev).findings.find((x) => x.rule === 'E1')!;
    expect(f.around!.map((l) => l.n)).toContain(f.line);
    expect(f.around!.length).toBeGreaterThanOrEqual(3);
    expect(f.around!.every((l) => l.text.length <= 160)).toBe(true);
  });
});

describe('code that tries to slip past one line patterns', () => {
  it('a very long line in dist/ counts when the install script reaches it', async () => {
    const s = await snapshotOf({ 'package.json': JSON.stringify({ name: 'p', version: '1.0.0', scripts: { postinstall: 'node dist/run.min.js' } }), 'dist/run.min.js': `var a=1;${'a=a+1;'.repeat(500)}` });
    expect(analyse(s, null).findings.some((f) => f.rule === 'O1' && f.file === 'dist/run.min.js')).toBe(true);
  });
  it('the environment read with brackets is still the environment', async () => {
    const s = await snapshotOf({ 'package.json': '{"name":"p","version":"1.0.0"}', 'x.js': "const all = JSON.stringify(process['env']);" });
    expect(analyse(s, null).findings.some((f) => f.rule === 'E1')).toBe(true);
  });
  it('writeTgz is the helper the test needs', () => expect(typeof writeTgz).toBe('function'));
});
