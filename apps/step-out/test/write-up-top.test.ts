// The top of the write-up is short and plain, the criteria come as one short paragraph each, and the long proof comes last. No heading is repeated.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

const post = readFileSync(new URL('../../../docs/submission/step-out/devpost.md', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const top = post.slice(0, post.indexOf('## Judging criteria at a glance')).replace(/^!\[.*\]\(.*\)\n/gm, '');

describe('the top of the write-up', () => {
  it('is about 150 words, with no file name, picture number or section number', () => {
    // Raised 10 Dec 2026: the try path now says what the site needs (the hackathon manager asked entrants to list it).
    expect(top.split(/\s+/).length).toBeLessThan(215);
    expect(top).not.toMatch(/\.(md|png|json|ts)\b|section \d/i);
  });
  it('has the result line, who it is for and how to try it', () => {
    for (const w of ['Dana must step out. Declared a 12% share in Northwind on 3 Mar 2026. Omar decides instead.', '**For:**', '**Try it:**']) expect(top).toContain(w);
  });
});

describe('the criteria and the proof', () => {
  it('are one short paragraph each, then the proof for judges', () => {
    const glance = post.slice(post.indexOf('## Judging criteria at a glance'), post.indexOf('## Proof for judges'));
    for (const c of ['Technological Implementation', 'Design', 'Potential Impact', 'Innovation/Idea', 'Presentation']) expect(glance).toContain(`**${c}.**`);
    for (const para of glance.split('\n\n').filter((x) => x.startsWith('**'))) expect(para.split(/\s+/).length).toBeLessThan(65);
  });
  it('no heading appears twice', () => {
    const heads = post.split('\n').filter((l) => /^#{1,3} /.test(l));
    expect(heads.length).toBe(new Set(heads).size);
  });
  it('Technological Implementation is three bullets', () => {
    const tech = post.slice(post.indexOf('### Technological Implementation'), post.indexOf('### Design'));
    expect(tech.match(/^- \*\*/gm)?.length).toBe(3);
  });
  it('the 82 and 58 percent detail is in REAL-REGISTERS.md, not in the write-up', () => {
    expect(post).not.toMatch(/\b82%|\b58%/);
  });
});
