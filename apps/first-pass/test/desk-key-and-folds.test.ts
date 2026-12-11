// The release desk keeps a key of the rule codes beside the stamp, and warnings and past rejections start folded.
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { codeLetters } from '../static/desk/src/model';

const desk = fs.readFileSync(path.join(__dirname, '../static/desk/src/App.tsx'), 'utf8');

describe('the key of the rule codes', () => {
  it('lists each letter with its store, for the stores that are on', () => {
    const name = (s: string) => ({ apple: 'The phone store', google: 'The other phone store' } as Record<string, string>)[s];
    expect(codeLetters(['apple', 'google'], name as any)).toEqual([{ letter: 'A', store: 'The phone store' }, { letter: 'G', store: 'The other phone store' }]);
    expect(codeLetters([], name as any)).toEqual([]);
  });
  it('is in the frame around every tab, so every picture shows it', () => {
    const shell = desk.slice(desk.indexOf('function Shell('), desk.indexOf('function Shell(') + 1200);
    expect(shell).toContain('className="codekey"');
    expect(shell).toContain('codeLetters(stores, SN)');
  });
  it('is no longer a second box in the row of the stamp', () => {
    const row = desk.slice(desk.indexOf('className="stamprow"'), desk.indexOf('className="stamprow"') + 500);
    expect(row).not.toContain('codekey');
    expect(row).toContain('<Stamp');
  });
});

describe('what starts folded', () => {
  it('warnings and past rejections are <details> without "open"', () => {
    expect(desk).toMatch(/<details className="foldwarn"><summary>/);
    expect(desk).toMatch(/<details className="finding memory-box">/);
    expect(desk).not.toMatch(/<details className="(foldwarn|finding memory-box)" open/);
  });
  it('the manual checks and the table of all checks are folded', () => {
    expect(desk).toMatch(/<details className="foldmanual"><summary><h3>Manual checks<\/h3><\/summary>/);
    expect(desk).toMatch(/<details className="foldall"><summary><h3>All checks<\/h3><\/summary>/);
  });
  it('blockers are not folded', () => {
    expect(desk.slice(desk.indexOf('{blockers.map('), desk.indexOf('{blockers.map(') + 120)).not.toContain('<details');
  });
});
