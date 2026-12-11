// The held-out number in the write-up is the number in its results file, and the file's sources hold a hash for every payment file.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

const read = (u: string) => readFileSync(new URL(u, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const post = read('../../../docs/submission/step-out/devpost.md');
const results = read('./REAL-REGISTERS-HELDOUT.md');
const sources = JSON.parse(read('./real-registers-heldout-sources.json'));

describe('the held-out check of the near names', () => {
  it('the write-up and the results file give the same count', () => {
    expect(results).toContain('14 of 22');
    expect(results).toContain('64%');
    expect(post).toContain('14 of 22 names of the same firm');
    expect(post).toContain('6 of 6');
    expect(post).not.toContain('PLACEHOLDER');
  });
  it('gives 14 of 22 as the score from before the two rules, and says they were added after reading its misses', () => {
    expect(post).toContain('That score is from before two rules we added after reading its misses');
    expect(post).toContain('One reader, two bodies');
    // a held-out claim must be exactly true: the step did change after the read
    for (const text of [post, results]) expect(text).not.toMatch(/not changed after|nothing was changed after/);
  });
  it('every payment file has an address, a size and a SHA-256', () => {
    expect(sources[0].files.length).toBe(32);
    expect(sources[1].files.length).toBe(28);
    for (const f of [...sources[0].files, ...sources[1].files]) {
      expect(f.url).toMatch(/^https:\/\//);
      expect(f.bytes).toBeGreaterThan(0);
      expect(f.sha256).toMatch(/^[0-9a-f]{64}$/);
    }
    expect(sources[0].files.reduce((n: number, f: any) => n + f.paymentRows, 0)).toBe(4090);
    expect(sources[1].files.reduce((n: number, f: any) => n + f.paymentRows, 0)).toBe(3494);
  });
  it('the results file keeps no name of a person', () => {
    expect(results).not.toMatch(/helen|vernon/i);
    expect(post).not.toMatch(/helen|vernon/i);
  });
});

describe('the second read, after two rules were added', () => {
  const held = read('../../../docs/submission/step-out/REAL-REGISTERS-HELDOUT.md');
  it('says that 16 of 22 is no longer held out, and that a third body is still owed', () => {
    expect(held).toContain('| Same-firm names caught of 22 | 14 (64%) | 16 (73%) |');
    expect(held).toContain('so this is no longer a held-out number');
    expect(held).toContain('A third body, read after these rules were fixed, is still owed');
    expect(post).not.toMatch(/16 of 22|8 of the 22/);
    expect(post).toContain('Later rules and the other figures are in `REAL-REGISTERS-HELDOUT.md`');
  });
});
