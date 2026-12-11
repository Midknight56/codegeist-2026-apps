// The dev only path that reads and resets the fair use count lives behind the self test secret and is in no committed manifest.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

const read = (p: string) => readFileSync(new URL(p, import.meta.url), 'utf8');

describe('the fair use count on a development install', () => {
  const src = read('../src/selftest.ts');
  it('can be read and reset only through the self test, after the secret is checked', () => {
    expect(src.indexOf("if (!selftestAllowed(req.headers, process.env.SELFTEST_KEY)) return json(403")).toBeLessThan(src.indexOf("mode === 'meter-reset'"));
    expect(src).toContain("if (mode === 'meter') return meterRead(false);");
    expect(src).toContain("if (mode === 'meter-reset') return meterRead(true);");
  });
  it('resets only this month, and only the two numbers of the meter', () => {
    expect(src).toContain('meter:${month}:gbSeconds');
    expect(src).toContain('meter:${month}:runs');
  });
  it('no committed manifest holds a web trigger', () => {
    expect(read('../manifest.yml')).not.toContain('webtrigger');
    expect(read('../manifest.yml')).not.toContain('SELFTEST');
  });
});
