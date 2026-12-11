// What a first reader meets: the guide counts its own steps, and the page says who it is for in two short sentences
// before the way to try it.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = join(__dirname, '..', '..', '..');
const read = (p: string) => readFileSync(join(root, p), 'utf8').replace(/\r/g, '');

describe('the guide for judges', () => {
  it('names as many steps in its heading as the main path lists', () => {
    const guide = read('apps/cold-verdict/JUDGES.md');
    const [, said, body] = guide.match(/## The main path, (\d+) steps\n([\s\S]*?)\n## /)!;
    expect(body.split('\n').filter((l) => /^\d+\. /.test(l)).length).toBe(Number(said));
  });
});

describe('the submission page', () => {
  const page = read('docs/submission/cold-verdict/devpost.md');
  it('opens with two short plain sentences', () => {
    const lead = page.match(/^# Cold Verdict\n\n\*\*([^*]+)\*\*\n/)![1];
    const sentences = lead.split(/(?<=\.)\s+/);
    expect(sentences.length).toBe(2);
    for (const s of sentences) expect(s.split(/\s+/).length).toBeLessThanOrEqual(24);
    expect(lead).not.toMatch(/\bAI\b|allowance|excursion|\bband\b/i);
  });
  it('puts the way to try it before the word list', () => {
    expect(page.indexOf('## Try it')).toBeGreaterThan(0);
    expect(page.indexOf('## Try it')).toBeLessThan(page.indexOf('Words used here'));
  });
  it('says why seven rules make 11 lines, and which record the live picture is', () => {
    expect(page).toContain('Rule 6 has four parts, so the table on "Method" has 11 lines.');
    expect(page).toMatch(/record NWD-104, a fourth record/);
  });
});
