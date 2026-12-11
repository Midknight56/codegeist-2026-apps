// What a second reader found in the new parts of the write-up: each line here said more than the code does.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const read = (path: string) => readFileSync(fileURLToPath(new URL(`../../../${path}`, import.meta.url)), 'utf8');
const doc = (name: string) => read(`docs/submission/cold-verdict/${name}`);

describe('Cold Verdict write-up against the code', () => {
  it('says the Lots screen prints both numbers for the lot on screen', () => {
    expect(doc('devpost.md')).toContain('so the "Lots" screen prints both for the lot on screen');
  });
  it('names a script that makes the choices the result needs', () => {
    expect(read('docs/evidence/cold-verdict/run-logs.ts')).toContain("readLogger(text, { unit: 'C', leaveBlanksOut: true })");
  });
  it('does not call the cost of a full site a most, since reads past the cap are still counted', () => {
    expect(doc('devpost.md')).not.toContain('costs at most 500');
    expect(doc('devpost.md')).toContain('costs about 500 x $0.000025 = $0.0125 a month');
  });
  it('says a person chose the unit, which the headers do not name', () => {
    expect(doc('REAL-DATA.md')).not.toContain('The unit and the columns were read');
    expect(doc('REAL-DATA.md')).toContain('The headers name no unit, so a person chose Celsius.');
  });
  it('says the 17 lots are built from the logs', () => {
    expect(doc('devpost.md')).toContain('17 lots built from those logs');
  });
});
