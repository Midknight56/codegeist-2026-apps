// Rule 71: one name for each thing. The work item panel is titled "Out for Delivery", as the texts call it. The field is
// "Upstream fix", and every judge text calls it the "Upstream fix" field (or quotes the screen or the search exactly).
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(__dirname, '../../..');
const read = (f: string) => readFileSync(resolve(root, f), 'utf8');
const TEXTS = ['docs/submission/out-for-delivery/devpost.md', 'docs/submission/out-for-delivery/help.md', 'apps/out-for-delivery/JUDGES.md', 'docs/submission/out-for-delivery/JUDGES-MORE.md',
  'docs/submission/out-for-delivery/gallery/CAPTIONS.md', 'docs/submission/out-for-delivery/listing/listing.md'];

describe('rule 71: one name for each thing', () => {
  it('the work item panel is titled and labelled "Out for Delivery" in the manifest', () => {
    const m = read('apps/out-for-delivery/manifest.yml');
    const block = m.slice(m.indexOf('jira:issueContext:'), m.indexOf('jira:customField:'));
    expect(block).toMatch(/\n\s+title: Out for Delivery\n/);
    expect(block).toMatch(/\n\s+label: Out for Delivery\n/);
  });
  it('no text calls the panel by another name', () => {
    for (const f of TEXTS) expect(read(f), f).not.toMatch(/"Upstream fix" panel|Upstream fix panel/);
  });
  it('every mention of the field is "the "Upstream fix" field", or the exact search or screen words', () => {
    const ok = [/"Upstream fix" field/, /`"Upstream fix" = /, /Show "Upstream fix" on a project/, /"Upstream fix" is missing/];
    for (const f of TEXTS) {
      const t = read(f);
      for (const m of t.matchAll(/.{0,30}"Upstream fix".{0,30}/g)) expect(ok.some((r) => r.test(m[0])), `${f}: ${m[0]}`).toBe(true);
    }
  });
});
