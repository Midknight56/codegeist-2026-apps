// Behaviour held here: text.
import { describe, expect, it } from 'vitest';
import { P, setPresentation, isQuoted, OUTSIDE } from '../static/desk/src/model';
import { RULE_INFO } from '@cg/engine-before-install';

const BAD = /\b(sample|Sample|tests?|tested|made up|fake|left-pad|node-gyp|Windows|NPM_|npmrc|write-up)\b/;
describe('Presentation view words', () => {
  it('every rule text: no outside name, no broken address', () => {
    setPresentation(true);
    for (const r of Object.values(RULE_INFO)) for (const t of [r.title, r.why, r.source]) {
      const out = P(t);
      expect(out, t).not.toMatch(OUTSIDE);
      expect(out, t).not.toMatch(BAD);
      expect(out, t).not.toMatch(/NPM_|AWS_|GITHUB_|\.npmrc|docs\.the|using-the/);
      expect(P(out)).toBe(out);
    }
    setPresentation(false);
  });
  it('banners, errors and data from the server', () => {
    setPresentation(true);
    for (const t of ['Load the sample', 'Making the sample.', 'Only a Jira administrator may remove the sample.', 'Only the sample package can be checked from the sample.', 'Sample approver', 'No approval in Jira for this version', 'left-pad', 'package name, for example left-pad', 'npm compiles this package at install (node-gyp rebuild) because binding.gyp exists', 'a Windows program (100 bytes)']) {
      expect(P(t), t).not.toMatch(OUTSIDE);
      expect(P(t), t).not.toMatch(BAD);
    }
    setPresentation(false);
  });
  it('a line of code is quoted as it is; a sentence the app wrote about a file is not code', () => {
    expect(isQuoted({ line: 14, text: 'const all = JSON.stringify(process.env);' })).toBe(true);
    expect(isQuoted({ line: 1, text: 'npm compiles this package at install (node-gyp rebuild) because binding.gyp exists' })).toBe(false);
    expect(isQuoted({ line: 0, text: 'a Windows program (100 bytes)' })).toBe(false);
  });
});

describe('Presentation view: a swapped name at the start of a sentence keeps the capital', () => {
  it('capital at the start, small in the middle', () => {
    setPresentation(true);
    expect(P('npm records which dependencies may run install scripts in the allowScripts field of package.json.')).toBe('The package manager records which dependencies may run install scripts in the allowScripts field of package.json.');
    expect(P('Each line is pinned. npm reads it.')).toBe('Each line is pinned. The package manager reads it.');
    expect(P('The lines for npm')).toBe('The lines for the package manager');
    setPresentation(false);
  });
});

describe('Presentation view: the built in lockfile line reads well', () => {
  it('says a starter lockfile', () => {
    setPresentation(true);
    expect(P('Or use a sample lockfile:')).toBe('Or use a starter lockfile:');
    setPresentation(false);
  });
});
