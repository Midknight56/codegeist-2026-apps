// Rule 58: help.md says what the code does. The fourth stop reads five registries (types.ts RegistrySystem), and the
// read limit it names is the app's own cap (reader.ts hourlyCap) beside GitHub's limit as measured from Forge.
import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(__dirname, '../../..');
const help = readFileSync(resolve(root, 'docs/submission/out-for-delivery/help.md'), 'utf8');
const types = readFileSync(resolve(root, 'packages/engines/out-for-delivery/src/types.ts'), 'utf8');
const reader = readFileSync(resolve(root, 'apps/out-for-delivery/server/reader.ts'), 'utf8');
const MEASURED = resolve(root, 'docs/reports/out-for-delivery/github-rate-limit.json');
const measured = existsSync(MEASURED) ? JSON.parse(readFileSync(MEASURED, 'utf8')) : null;

describe('rule 58: help.md matches the code', () => {
  it('the registries it names are the five the code reads', () => {
    expect(types).toMatch(/RegistrySystem = 'npm' \| 'pypi' \| 'go' \| 'cargo' \| 'maven'/);
    for (const name of ['npm', 'PyPI', 'Go', 'crates.io', 'Maven']) expect(help).toContain(name);
    expect(help).toMatch(/On the registry[^\n]*npm, PyPI, Go, crates\.io (and|or) Maven/);
  });
  it('the read limit is the app cap in reader.ts and GitHub\'s measured limit, with its record named', ({ skip }) => {
    skip(!measured, 'needs docs/reports/out-for-delivery/github-rate-limit.json, a working file that is not in the public copy');
    const cap = Number(/hasGithubKeys\(\) \? (\d+) :/.exec(reader)![1]);
    const gh = measured.answer.core.limit as number;
    expect(gh).toBe(5000);
    const line = help.split('\n').find((l) => /reads an hour/.test(l))!;
    expect(line).toContain(cap.toLocaleString('en-US'));
    expect(line).toContain(gh.toLocaleString('en-US'));
    expect(line).not.toMatch(/\bAbout 1,200\b/);
  });
});
