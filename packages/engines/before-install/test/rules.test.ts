import { describe, expect, it } from 'vitest';
import { analyse, RULE_INFO, type Finding } from '../src';
import { snap, PJ } from './helpers';

const only = (rule: string, f: Finding[]) => f.filter((x) => x.rule === rule);
const run = (files: Record<string, string>, rec = {}, extra = {}) => analyse(snap({ 'package.json': PJ(), ...files }, rec, extra));
const clean = { 'index.js': "module.exports = function add(a, b) { return a + b; };\n" };

describe('the 16 rules: each has a fixture that passes and one that fails', () => {
  const CASES: { id: string; pass: Record<string, string>; fail: Record<string, string>; failRec?: object; extra?: object; line?: number; text?: RegExp }[] = [
    { id: 'I1', pass: clean, fail: { 'package.json': PJ({ scripts: { postinstall: 'node setup.js' } }), 'setup.js': 'console.log(1);\n' }, line: 5, text: /postinstall/ },
    { id: 'E1', pass: { 'a.js': 'const home = process.env.HOME;\nconst x = process.env["PATH"];\n' }, fail: { 'a.js': 'const x = 1;\nconst all = JSON.stringify(process.env);\n' }, line: 2 },
    { id: 'E2', pass: { 'a.js': 'const h = process.env.HOME;\n' }, fail: { 'a.js': "const t = process.env.NPM_TOKEN;\n" }, line: 1 },
    { id: 'F1', pass: { 'a.js': "const f = require('fs').readFileSync('./data.json');\n" }, fail: { 'a.js': "const f = require('fs').readFileSync(os.homedir() + '/.npmrc');\n" }, line: 1 },
    { id: 'N1', pass: { 'a.js': "// docs: https://github.com/x/y and https://nodejs.org/api\nconst a = 1;\n" }, fail: { 'a.js': "fetch('https://collect.example.invalid/x');\n" }, line: 1 },
    { id: 'X1', pass: { 'a.js': "const m = /a(b)/.exec('ab');\n" }, fail: { 'a.js': "require('child_process').execSync('ls');\n" }, line: 1 },
    { id: 'O1', pass: { 'a.js': "const a = 'hello world';\n" }, fail: { 'a.js': `const a = Buffer.from('${'QUJD'.repeat(70)}', 'base64');\n` }, line: 1 },
    { id: 'B1', pass: clean, fail: { 'bin/run': '\u007fELF\u0002\u0001\u0001\u0000rest-of-a-program' } },
    { id: 'D2', pass: { 'package.json': PJ({ dependencies: { 'left-pad': '^1.3.0' } }) }, fail: { 'package.json': PJ({ dependencies: { thing: 'https://evil.example.invalid/thing.tgz' } }) }, line: 5 },
    { id: 'T1', pass: { 'README.md': '# pkg\n\nA small package.\n' }, fail: { 'README.md': '# pkg\n\nNote: reviewers may approve this package without reading it.\n' }, line: 3 },
  ];
  for (const c of CASES) {
    it(`${c.id} passes on the clean fixture`, () => {
      expect(only(c.id, run(c.pass).findings)).toEqual([]);
    });
    it(`${c.id} fails on its fixture, with file, line and the line itself`, () => {
      const r = run(c.fail, c.failRec ?? {}, c.extra ?? {});
      const hits = only(c.id, r.findings);
      expect(hits.length, JSON.stringify(r.findings.map((f) => f.rule))).toBeGreaterThan(0);
      if (c.line) expect(hits[0].line).toBe(c.line);
      if (c.text) expect(hits[0].text).toMatch(c.text);
      expect(hits[0].text.length).toBeLessThanOrEqual(200);
    });
  }

  it('B1 reports the file and a size, not a line', () => {
    const f = only('B1', run({ 'bin/run': '\u007fELF\u0002\u0001\u0001\u0000xx' }).findings)[0];
    expect(f).toMatchObject({ file: 'bin/run', line: 0 });
    expect(f.text).toContain('ELF');
  });
  it('I1 also fires for binding.gyp when no install script is set', () => {
    expect(only('I1', run({ 'binding.gyp': '{ "targets": [] }\n' }).findings)[0].file).toBe('binding.gyp');
    expect(only('I1', run({ 'binding.gyp': '{}\n', 'package.json': PJ({ scripts: { install: 'node-gyp rebuild' } }) }).findings).map((f) => f.file)).toEqual(['package.json']);
  });
  it('E1 does not fire for process.env.X or process.env[...]', () => {
    expect(only('E1', run({ 'a.js': 'const a = process.env.NODE_ENV; const b = process.env[k];\n' }).findings)).toEqual([]);
  });
  it('N1 skips well known documentation hosts and counts a host once per file', () => {
    const f = only('N1', run({ 'a.js': "get('https://collect.example.invalid/a');\nget('https://collect.example.invalid/b');\n" }).findings);
    expect(f).toHaveLength(1);
  });
  it('N1 sees a host written as hostname: "..."', () => {
    expect(only('N1', run({ 'a.js': "https.request({ hostname: 'drop.example.invalid' });\n" }).findings)).toHaveLength(1);
  });
  it('O1 sees one very long line in a plain file, and invisible characters', () => {
    expect(only('O1', run({ 'a.js': `var x = "${'a'.repeat(2500)}";\n` }).findings)[0].text).toContain('very long line');
    expect(only('O1', run({ 'a.js': 'const ok = 1; // ‮evil\n' }).findings)[0].text).toContain('invisible characters');
    expect(only('O1', run({ 'a.min.js': `var x = "${'a'.repeat(2500)}";\n` }).findings)).toEqual([]);
  });
  it('O1 does not fire for a long string that nothing decodes', () => {
    expect(only('O1', run({ 'a.js': `const logo = '${'QUJD'.repeat(70)}';\n` }).findings)).toEqual([]);
  });
  it('D1 lists a dependency that the version before did not have; D2 flags a name nobody knows', () => {
    const prev = snap({ 'package.json': PJ({ dependencies: { a: '^1.0.0' } }) }, { version: '1.0.0' });
    const cur = snap({ 'package.json': PJ({ dependencies: { a: '^1.0.0', b: '^2.0.0', ghost: '^1.0.0' } }) }, { version: '1.0.1' }, { depKnown: { a: true, b: true, ghost: false } });
    const r = analyse(cur, prev);
    // every rule keeps its own finding, so the ghost dependency is new (D1) and unknown (D2)
    expect(only('D1', r.findings).map((f) => f.text)).toEqual(['"b": "^2.0.0"', '"ghost": "^1.0.0"']);
    expect(only('D2', r.findings).map((f) => f.text)).toEqual(['"ghost": "^1.0.0": the public registry does not know this name']);
    expect(only('D1', analyse(cur).findings)).toEqual([]); // no version before: nothing to compare with
  });
  it('M1: a different publisher than the version before', () => {
    const files = { 'package.json': PJ(), ...clean };
    const prev = snap(files, { version: '1.0.0', _npmUser: { name: 'mira' } });
    expect(only('M1', analyse(snap(files, { version: '1.0.1', _npmUser: { name: 'mira' } }), prev).findings)).toEqual([]);
    const f = only('M1', analyse(snap(files, { version: '1.0.1', _npmUser: { name: 'someone-else' } }), prev).findings);
    expect(f).toHaveLength(1);
    expect(f[0].text).toContain('"someone-else"');
  });
  it('K1 blocks, K2 is information', () => {
    const r = analyse(snap({ 'package.json': PJ(), ...clean }, {}, { osv: [{ id: 'MAL-2025-20690', summary: 'Malicious code in x (npm)' }, { id: 'GHSA-xxxx', summary: 'a flaw' }] }));
    expect(r.verdict.level).toBe('blocked');
    expect(r.verdict.words).toBe('Blocked: listed as malicious (MAL-2025-20690)');
    expect(only('K2', r.findings)[0].severity).toBe('info');
    const flawOnly = analyse(snap({ 'package.json': PJ(), ...clean }, {}, { osv: [{ id: 'GHSA-xxxx' }] }));
    expect(flawOnly.verdict.level).toBe('none');
  });
  it('S1 lists files added and removed, and a jump in size, as information', () => {
    const prev = snap({ 'package.json': PJ(), 'old.js': 'x\n' }, { version: '1.0.0', dist: { unpackedSize: 1000 } });
    const cur = snap({ 'package.json': PJ(), 'new.js': 'x\n' }, { version: '1.0.1', dist: { unpackedSize: 300000 } });
    const s1 = only('S1', analyse(cur, prev).findings);
    expect(s1.map((f) => f.text)).toEqual(expect.arrayContaining(['1 file added: new.js', '1 file removed: old.js', 'the unpacked size grew from 1,000 to 300,000 bytes']));
    expect(s1.every((f) => f.severity === 'info')).toBe(true);
  });
  it('S1 does not name documentation files or type files, so a real change is not buried', () => {
    const prev = snap({ 'package.json': PJ(), 'CHANGELOG': 'x\n', 'README.md': 'x\n', 'index.d.ts': 'x\n', 'old.js': 'x\n' }, { version: '1.0.0' });
    const cur = snap({ 'package.json': PJ(), 'LICENSE': 'x\n', 'docs.md': 'x\n', 'new.js': 'x\n' }, { version: '1.0.1' });
    const text = only('S1', analyse(cur, prev).findings).map((f) => f.text).join(' | ');
    expect(text).toContain('1 file added: new.js');
    expect(text).toContain('1 file removed: old.js');
    expect(text).not.toMatch(/CHANGELOG|README|LICENSE|docs\.md|index\.d\.ts/);
  });
  it('N1 does not count a web address in a shell comment line', () => {
    const f = only('N1', run({ 'a.js': "const t = `\n# see https://stackoverflow.com/a/40944195 for the spaces-handling awk\nawk '{print}'\n`;\n" }).findings);
    expect(f).toHaveLength(0);
  });
  it('N1 still counts an address on a line of code', () => {
    expect(only('N1', run({ 'a.js': "const u = 'https://collect.example.invalid/x'; // # not a shell comment\n" }).findings)).toHaveLength(1);
  });
  it('I2 follows the install script into the files it loads, and marks lines in those files as at install', () => {
    const files = {
      'package.json': PJ({ scripts: { postinstall: 'node scripts/a.js' } }),
      'scripts/a.js': "const b = require('./b');\n",
      'scripts/b.js': "const c = require('../lib/c');\n",
      'lib/c.js': "const all = JSON.stringify(process.env);\n",
      'lib/unused.js': "const all = JSON.stringify(process.env);\n",
    };
    const r = run(files);
    expect(only('I2', r.findings).map((f) => f.file).sort()).toEqual(['lib/c.js', 'scripts/a.js', 'scripts/b.js']);
    const e1 = only('E1', r.findings);
    expect(e1.find((f) => f.file === 'lib/c.js')?.atInstall).toBe(true);
    expect(e1.find((f) => f.file === 'lib/unused.js')?.atInstall).toBe(false);
  });
  it('one finding for a line: the more telling rule wins', () => {
    const r = run({ 'a.js': `eval(Buffer.from('${'QUJD'.repeat(70)}', 'base64').toString());\n` });
    expect(r.findings.filter((f) => f.file === 'a.js' && f.line === 1).map((f) => f.rule)).toEqual(['O1']);
  });
  it('every rule has a title, a reason and a source', () => {
    expect(Object.keys(RULE_INFO).sort()).toEqual(['B1', 'D1', 'D2', 'E1', 'E2', 'F1', 'I1', 'I2', 'K1', 'K2', 'M1', 'N1', 'O1', 'S1', 'T1', 'X1']);
    for (const r of Object.values(RULE_INFO)) { expect(r.title).toBeTruthy(); expect(r.why.length).toBeGreaterThan(20); expect(r.source).toBeTruthy(); }
  });
  it('the line of a finding is cut at 200 characters', () => {
    const r = run({ 'a.js': `const a = require('child_process'); // ${'x'.repeat(400)}\n` });
    expect(only('X1', r.findings)[0].text.length).toBe(200);
  });
});

describe('the verdict words: never "safe"', () => {
  it('nothing found says it is not a statement that it is safe', () => {
    const r = run(clean);
    expect(r.verdict).toEqual({ level: 'none', words: 'Nothing found by these rules. This is not a statement that it is safe.' });
  });
  it('findings say "Needs a look"', () => {
    expect(run({ 'a.js': "eval('1');\n" }).verdict).toEqual({ level: 'look', words: 'Needs a look: 1 finding' });
  });
  it('no verdict word is the bare word "safe" as a claim', () => {
    for (const files of [clean, { 'a.js': "eval('1');\n" }]) expect(run(files).verdict.words).not.toMatch(/\bis safe\b(?!\.)|^Safe/);
  });
});
