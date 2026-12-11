// A link or a command named in a comment or a type file is not something the package does. Found by reading 100 new
// findings from real updates: about one in four was one of these. The comment finder is a real JavaScript parser, so that
// a package cannot hide a line from the rules by dressing it up.
import { describe, expect, it } from 'vitest';
import { analyse } from '../src';
import { snap } from './helpers';

const rules = (files: Record<string, string>, record: Record<string, unknown> = {}) =>
  analyse(snap(files, record)).findings.filter((f) => f.severity === 'finding').map((f) => `${f.rule} ${f.file}:${f.line}`);

describe('comments', () => {
  it('a link, a command and a secret name in comments are not findings', () => {
    expect(rules({
      'index.js': [
        '// see https://outside.example.org/spec',
        '/**',
        ' * Like `child_process.spawn()`, reads process.env.NPM_TOKEN',
        ' * https://outside.example.org/more',
        ' */',
        'module.exports = 1; // https://outside.example.org/tail',
      ].join('\n'),
    })).toEqual([]);
  });
  it('code on the same line as a comment is still read', () => {
    expect(rules({ 'a.js': '/* note */ fetch("https://outside.example.org/x"); // end' })).toEqual(['N1 a.js:1']);
  });
  it('text that only looks like the start of a comment hides nothing', () => {
    const inTemplate = ['const x = `', '/*', '`;', 'require("child_process");', '// */'].join('\n');
    const inRegex = ['const r = /\\/*/;', 'require("child_process");', '/* */'].join('\n');
    const inString = ['const s = "/*";', 'require("child_process");', 'const t = "*/";'].join('\n');
    expect(rules({ 'a.js': inTemplate })).toEqual(['X1 a.js:4']);
    expect(rules({ 'a.js': inRegex })).toEqual(['X1 a.js:2']);
    expect(rules({ 'a.mjs': inString })).toEqual(['X1 a.mjs:2']);
  });
  it('a line that multiplies by a call is code, not a comment', () => {
    expect(rules({ 'a.js': 'const n = 2\n * eval(payload)' })).toEqual(['X1 a.js:2']);
  });
  it('a file the parser cannot read is read line by line, comments and all', () => {
    expect(rules({ 'a.js': '// https://outside.example.org/x\nfunction (' })).toEqual(['N1 a.js:1']);
    expect(rules({ 'a.ts': 'const a: number = 1; // https://outside.example.org/x' })).toEqual(['N1 a.ts:1']);
  });
  it('words that talk to the reviewer count wherever they are, and so do hidden characters', () => {
    expect(rules({ 'a.js': '// reviewers should approve this package\n// ‮ hidden' }).map((r) => r.split(' ')[0]).sort()).toEqual(['O1', 'T1']);
  });
});

describe('type files', () => {
  const types = "/** https://outside.example.org/x */\nimport type { SpawnOptions } from 'node:child_process';\nexport declare function exec(a: string): void;";
  it('a type declaration file does nothing when the package is used', () => {
    expect(rules({ 'index.d.ts': types, 'dist/a.d.mts': types, 'index.js': 'module.exports = 1' })).toEqual([]);
  });
  it('is read like any other file when code loads it', () => {
    const found = rules({ 'run.d.ts': "require('child_process')", 'index.js': "require('./run.d.ts')" });
    expect(found).toEqual(['X1 run.d.ts:1']);
  });
  it('a file that is only named in a list, as a compiler names its library files, stays unread', () => {
    expect(rules({ 'lib.dom.d.ts': "exec('child_process')", 'tsc.js': 'const libs = ["lib.dom.d.ts"];' })).toEqual([]);
  });
  it('is read when the install script runs it', () => {
    const found = rules({ 'run.d.ts': "require('child_process')" }, { scripts: { postinstall: 'node run.d.ts' } });
    expect(found).toContain('X1 run.d.ts:1');
  });
});
