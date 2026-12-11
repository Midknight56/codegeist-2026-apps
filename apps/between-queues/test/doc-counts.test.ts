// Every test count a judge reads comes from the last fresh run (docs/submission/between-queues/TEST-RUN.md, written
// by tools/test-run.mjs only when every test passes). A file that says another number fails here.
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const repo = path.join(__dirname, '..', '..', '..');
const read = (f: string) => fs.readFileSync(path.join(repo, f), 'utf8');
const JUDGE_FILES = [
  'docs/submission/between-queues/devpost.md',
  'docs/submission/between-queues/listing.md',
  'docs/submission/between-queues/help.md',
  'docs/submission/between-queues/PROOF.md',
  'docs/reports/between-queues/PRODUCTION.md',
  'docs/submission/between-queues/gallery/CAPTIONS.md',
  'apps/between-queues/JUDGES.md',
  'apps/between-queues/README.md',
];

describe('test counts in the judge files', () => {
  it('the test run record has one total', () => {
    const m = /\| \*\*All\*\* \| \| \*\*(\d+)\*\* \| \*\*0\*\* \|/.exec(read('docs/submission/between-queues/TEST-RUN.md'));
    expect(m, 'TEST-RUN.md total row').not.toBeNull();
  });
  it('every "N tests" in a judge file is the total of the last fresh run', () => {
    const total = Number(/\| \*\*All\*\* \| \| \*\*(\d+)\*\* \|/.exec(read('docs/submission/between-queues/TEST-RUN.md'))![1]);
    const found: string[] = [];
    for (const f of JUDGE_FILES) {
      if (!fs.existsSync(path.join(repo, f))) continue;
      for (const m of read(f).matchAll(/\b(\d[\d,]*) tests\b/g)) {
        const n = Number(m[1].replace(/,/g, ''));
        // a count of one file or one group says which ("3 tests" beside a file name); only whole-run counts are 100 or more
        if (n >= 100 && n !== total) found.push(`${f}: "${m[0]}" but the run has ${total}`);
      }
    }
    expect(found).toEqual([]);
  });
});
