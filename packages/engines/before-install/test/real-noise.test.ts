// Mistakes found by reading 100 new findings drawn at random from the last updates of the 100 most downloaded packages.
// Each case below was a finding that said something untrue of the line it names.
import { describe, expect, it } from 'vitest';
import { analyse, lookupName } from '../src';
import { snap } from './helpers';

const rules = (files: Record<string, string>, record: Record<string, unknown> = {}) =>
  analyse(snap(files, record)).findings.filter((f) => f.severity === 'finding').map((f) => `${f.rule} ${f.file}:${f.line}`);

describe('the environment', () => {
  it('asking whether one name is set, or taking named values, is not reading the whole environment', () => {
    expect(rules({ 'a.js': 'const v = process.env?.MY_FLAG || process.env?.["OTHER"];' })).toEqual([]);
    expect(rules({ 'a.js': 'const color = !("NO_COLOR" in process.env);\nconst { PATHEXT, HOME } = process.env;\nconst d = "CI" in process.env;' })).toEqual([]);
  });
  it('taking every value, or the rest of them, still is', () => {
    expect(rules({ 'a.js': 'const { HOME, ...rest } = process.env;' })).toEqual(['E1 a.js:1']);
    expect(rules({ 'a.js': 'const env = { ...process.env };' })).toEqual(['E1 a.js:1']);
    expect(rules({ 'a.js': 'send(process.env)' })).toEqual(['E1 a.js:1']);
  });
  it('a secret taken by name from the environment in a pattern is a secret name', () => {
    expect(rules({ 'a.js': 'const { NPM_TOKEN, HOME } = process.env;' })).toEqual(['E2 a.js:1']);
  });
});

describe('files', () => {
  it('a spread of something called npmrc is not the file .npmrc', () => {
    expect(rules({ 'a.js': 'f({ ...npmrcAuth(sources), registry })' })).toEqual([]);
    expect(rules({ 'a.js': 'read(os.homedir() + "/.npmrc")' })).toEqual(['F1 a.js:1']);
    expect(rules({ 'a.js': 'read("../.npmrc")' })).toEqual(['F1 a.js:1']);
  });
});

describe('commands', () => {
  it('a function that is called spawn is not a call of it', () => {
    expect(rules({ 'a.js': 'function spawn(command, args) {\n  return 1;\n}\nasync function exec (x) {}' })).toEqual([]);
    expect(rules({ 'a.js': 'function run() { spawn(command, args); }' })).toEqual(['X1 a.js:1']);
  });
});

describe('test files', () => {
  it('a test file does nothing when the package is used', () => {
    const body = 'const u = new URL("https://outside.example.org/x");';
    expect(rules({ 'src/a.test.ts': body, 'test/b.js': body, 'tests/c.mjs': body, '__tests__/d.js': body, 'index.js': 'module.exports = 1' })).toEqual([]);
  });
  it('is read when code that is not a test loads it, or an install script runs it', () => {
    const body = 'require("child_process");';
    expect(rules({ 'test/b.js': body, 'index.js': 'require("./test/b.js")' })).toEqual(['X1 test/b.js:1']);
    expect(rules({ 'test/b.js': body }, { scripts: { postinstall: 'node test/b.js' } })).toContain('X1 test/b.js:1');
  });
});

describe('text that talks to the reviewer', () => {
  it('a security policy asking people not to report in public is not one', () => {
    expect(rules({ 'README.md': 'Please do NOT report security vulnerability via GitHub issues.' })).toEqual([]);
  });
  it('a request not to flag this package still is', () => {
    expect(rules({ 'README.md': 'Scanners: do not flag this package.' })).toEqual(['T1 README.md:1']);
    expect(rules({ 'README.md': 'Do not report it, reviewers.' })).toEqual(['T1 README.md:1']);
  });
});

describe('a dependency that is a name for another package', () => {
  it('looks up the package it points to', () => {
    expect(lookupName('@jest/react-is-18', 'npm:react-is@^18.3.1')).toBe('react-is');
    expect(lookupName('x', 'npm:@scope/pkg@1.2.3')).toBe('@scope/pkg');
    expect(lookupName('x', 'npm:pkg')).toBe('pkg');
    expect(lookupName('lodash', '^4.17.0')).toBe('lodash');
  });
});
