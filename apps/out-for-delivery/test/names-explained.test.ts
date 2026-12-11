// Rule 65: a judge file that uses an internal name (a test work item key such as MP-10 or OFDS-3, a study code S1 to
// S8, or "rule N") explains those names once, in one "Names used here:" line, before the first use.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(__dirname, '../../..');
const FILES = ['devpost.md', 'help.md', 'SOURCES.md', 'STUDIES.md', 'TESTS.md', 'TEST-RUN.md', 'RULES-OFF.md', 'PROOFS.md', 'gallery/CAPTIONS.md', 'listing/listing.md', 'JUDGES-MORE.md']
  .map((f) => `docs/submission/out-for-delivery/${f}`).concat('apps/out-for-delivery/JUDGES.md');
const NAME = /\b(?:MP|MOB|MOBL|OFDS)-\d+\b|\bS[1-8]\b|\b[Rr]ule \d+\b/;
// OFDS-1 in the write-up's "Try it" steps is explained where it stands
const INLINE_OK = ['OFDS-1, the first work item of the starter project', 'OFDS-3, the third work item of the starter project'];

describe('rule 65: internal names are explained once, before the first use', () => {
  for (const f of FILES) {
    it(f, () => {
      let text = readFileSync(resolve(root, f), 'utf8');
      for (const w of INLINE_OK) text = text.replace(w, '');
      const first = text.search(NAME);
      if (first < 0) return;
      // the write-up may keep the names line in its last section, with a pointer to it before the first name
      const pointer = text.indexOf('are explained in the last section');
      if (pointer > -1 && pointer < first) { expect(text.lastIndexOf('\n## ')).toBeLessThan(text.indexOf('Names used here:')); return; }
      const at = text.indexOf('Names used here:');
      expect(at, `${f}: first name "${text.slice(first, first + 8)}" has no "Names used here:" line before it`).toBeGreaterThan(-1);
      expect(at, `${f}: "Names used here:" comes after the first name "${text.slice(first, first + 8)}"`).toBeLessThan(first);
      const line = text.slice(at, text.indexOf('\n', at));
      for (const w of ['development site', 'starter project', 'STUDIES.md', 'RULES-OFF.md']) expect(line, w).toContain(w);
    });
  }
});
