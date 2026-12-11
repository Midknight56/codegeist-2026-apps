// Rule 44: every test count a judge reads comes from the last fresh run (docs/submission/out-for-delivery/TEST-RUN.md,
// written by scripts/test-run.mjs only when every test passes). A judge file that says another number fails here.
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const repo = path.join(__dirname, '..', '..', '..');
const read = (f: string) => fs.readFileSync(path.join(repo, f), 'utf8');
const JUDGE_FILES = [
  'docs/submission/out-for-delivery/devpost.md',
  'docs/submission/out-for-delivery/help.md',
  'docs/submission/out-for-delivery/SOURCES.md',
  'docs/submission/out-for-delivery/TESTS.md',
  'docs/submission/out-for-delivery/PROOFS.md',
  'docs/submission/out-for-delivery/listing/listing.md',
  'docs/submission/out-for-delivery/gallery/CAPTIONS.md',
  'apps/out-for-delivery/JUDGES.md',
  'docs/submission/out-for-delivery/JUDGES-MORE.md',
];
const run = () => {
  const m = /\| \*\*All\*\* \| \| \*\*(\d+)\*\* \| \*\*(\d+)\*\* \| \*\*(\d+)\*\* \|/.exec(read('docs/submission/out-for-delivery/TEST-RUN.md'));
  return m ? { passed: Number(m[1]), failed: Number(m[2]), skipped: Number(m[3]) } : null;
};

describe('rule 44: test counts in the judge files', () => {
  it('the test run record has one total, with none failed', () => {
    expect(run()).not.toBeNull();
    expect(run()!.failed).toBe(0);
  });
  it('every whole-run count in a judge file is the last fresh run', () => {
    const { passed, skipped } = run()!;
    const found: string[] = [];
    for (const f of JUDGE_FILES) {
      if (!fs.existsSync(path.join(repo, f))) continue;
      const text = read(f);
      // a count of one file or one group names it ("5 tests" beside a file name); whole-run counts are 100 or more
      for (const m of text.matchAll(/\b(\d[\d,]*) (?:tests|passed|pass)\b/g)) {
        const n = Number(m[1].replace(/,/g, ''));
        if (n >= 100 && n !== passed && n !== passed + skipped) found.push(`${f}: "${m[0]}" but the run has ${passed} passed`);
      }
      for (const m of text.matchAll(/\b(\d+) (?:skipped|more are skipped|recorder tests)\b/g)) {
        if (Number(m[1]) !== skipped) found.push(`${f}: "${m[0]}" but the run has ${skipped} skipped`);
      }
    }
    expect(found).toEqual([]);
  });
});
