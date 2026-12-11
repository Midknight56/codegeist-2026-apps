// Rule 49: one set of study numbers everywhere. The headline numbers are worked out from the rows of studies S4 (the
// first 370 work items) and S7 (a random 300 of the 1,541 the cap left out), by scripts/headline.mjs. Every judge file
// that gives a headline number gives these, and none gives an S4-only figure as if it were the whole study.
import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
// @ts-expect-error a plain JavaScript module
import { headline } from '../scripts/headline.mjs';

const ROOT = resolve(__dirname, '../../..');
const read = (f: string) => readFileSync(resolve(ROOT, f), 'utf8');
const JUDGE = ['docs/submission/out-for-delivery/devpost.md', 'docs/submission/out-for-delivery/TEST-RUN.md', 'apps/out-for-delivery/JUDGES.md', 'docs/submission/out-for-delivery/JUDGES-MORE.md',
  'docs/submission/out-for-delivery/help.md', 'docs/submission/out-for-delivery/listing/listing.md', 'docs/submission/out-for-delivery/PAGE-CHECK.md']
  .filter((f) => existsSync(resolve(ROOT, f))); // a working file is not in the public copy

describe('rule 49: one set of study numbers', () => {
  // the rows of the studies are working files; where they are not there (the public copy) these checks skip
  const h = existsSync(resolve(ROOT, 'docs/reports/out-for-delivery/studies')) ? headline() : null;
  it('the numbers come from the rows: 670 read, 31 arrived, about 72 likely, 11 silent, median 32.4 days', ({ skip }) => {
    skip(!h, 'needs docs/reports/out-for-delivery/studies, a working file that is not in the public copy');
    expect([h.read, h.arrived, h.likely, h.silent, h.median]).toEqual([670, 31, 72, 11, 32.4]);
    expect(h.population).toBe(1911);
  });
  // rule 59: the one-team line in Potential Impact comes from the same rows
  it('24 of the 170 projects read had a fix arrive while a work item waited on it, and the write-up and STUDIES say so', ({ skip }) => {
    skip(!h, 'needs docs/reports/out-for-delivery/studies, a working file that is not in the public copy');
    expect([h.projects, h.projectsWithArrival]).toEqual([170, 24]);
    expect(read('docs/submission/out-for-delivery/devpost.md')).toContain('24 of the 170 projects');
    expect(read('docs/submission/out-for-delivery/STUDIES.md')).toContain('24 of the 170 projects');
  });
  it('the derivation is in STUDIES.md, not in the write-up (rule 51)', () => {
    const st = read('docs/submission/out-for-delivery/STUDIES.md');
    for (const s of ['1,911', '370', '300 of the 1,541', '21 + 10 = 31', '670', '21 + 10 x 1,541 / 300']) expect(st, s).toContain(s);
  });
  it('the judge files give these numbers and no S4-only figure', () => {
    const bad: string[] = [];
    for (const f of JUDGE) {
      const t = read(f);
      for (const old of [/\b39\.7\b/, /\b8 of (?:the )?21\b/, /\b370 work items\b(?! read first)/, /median 40 days/]) if (old.test(t)) bad.push(`${f}: ${old}`);
    }
    expect(bad).toEqual([]);
    const d = read(JUDGE[0]);
    for (const s of ['31 of the 670', '11 of those 31', '32.4 days']) expect(d, s).toContain(s);
    expect(read(JUDGE[1])).toContain('670 work items');
  });
});
