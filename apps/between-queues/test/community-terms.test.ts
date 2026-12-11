// Atlassian's Community terms (https://www.atlassian.com/legal/community-platform-terms-of-use, sections 1 and 9) do not
// let us copy or pass on posts. So the public copy keeps, per thread, only the link, the title, the day we read it and
// our own counts and notes. The post text stays in the private repository (docs/reports/between-queues/real/).
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const ROOT = path.resolve(__dirname, '../../..');
const S = 'docs/submission/between-queues';
const read = (f: string) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const PRIVATE_POSTS = path.join(ROOT, 'docs/reports/between-queues/real/community-threads.json');

/** The tracked paths tools/public-export-check.py puts in the public copy, of the ones given. */
function publicOf(paths: string[]): string[] {
  const out = execFileSync('python', ['-I', path.join(ROOT, 'tools/public-export-check.py'), 'filter'], { cwd: ROOT, input: paths.join('\n') + '\n', encoding: 'utf8' });
  return out.split('\n').map((l) => l.trim()).filter(Boolean);
}
const tracked = () => execFileSync('git', ['ls-files'], { cwd: ROOT, encoding: 'utf8' }).split('\n').filter(Boolean);

describe('Community terms: no post text in the public copy', () => {
  it('the thread record keeps only the link, title, day read and our own counts and notes', () => {
    expect(fs.existsSync(path.join(ROOT, S, 'records/community-threads.json'))).toBe(false);
    const j = JSON.parse(read(`${S}/records/community-threads-index.json`));
    expect(j.threads).toHaveLength(10);
    for (const t of j.threads) {
      expect(Object.keys(t).sort()).toEqual(['answers', 'answersWrong', 'askerRules', 'askerWrong', 'note', 'read', 'title', 'unread', 'url']);
      expect(t.url).toMatch(/^https:\/\/community\.atlassian\.com\//);
    }
  });

  it('the records with rule text from Community posts and other sites stay out of the public copy', () => {
    const inner = [`${S}/raw/community-checked.json`, `${S}/records/community-checked.json`, `${S}/raw/rules-in-the-wild-checked.json`,
      `${S}/raw/rules-in-the-wild-jql.json`, 'apps/between-queues/tools/community-check.ts', 'apps/between-queues/tools/community-rules.py'];
    for (const f of inner) expect(tracked(), f).toContain(f);
    expect(publicOf(inner)).toEqual([]);
    expect(publicOf([`${S}/records/community-threads-index.json`])).toEqual([`${S}/records/community-threads-index.json`]);
  });

  it('PROOF and SOURCES say those records are in the private repository only', () => {
    for (const f of [`${S}/PROOF.md`, `${S}/SOURCES.md`]) expect(read(f), f).toMatch(/not in the public copy/);
  });

  it('the engine fixture is our own rule; the Community link only says where the shape was seen', () => {
    const s = read('packages/engines/between-queues/src/fixtures/public.ts');
    expect(s).not.toMatch(/USER_REPORT|rule a Jira user asked about/);
    expect(s).toMatch(/seenAt: 'https:\/\/community\.atlassian\.com\//);
  });

  // 8 words in a row from any post (titles aside) is a copied sentence or rule
  it.skipIf(!fs.existsSync(PRIVATE_POSTS))('no public file holds 8 words in a row from a Community post', () => {
    const words = (s: string) => s.replace(/https?:\/\/\S+/g, ' ').toLowerCase().match(/[a-z0-9]+/g) ?? []; // links are not post text
    const grams = (w: string[]) => { const g = new Set<string>(); for (let i = 0; i + 8 <= w.length; i++) g.add(w.slice(i, i + 8).join(' ')); return g; };
    const posts = JSON.parse(fs.readFileSync(PRIVATE_POSTS, 'utf8')).threads as { title: string; question_start?: string; posts: string[] }[];
    const titles = new Set<string>(); for (const t of posts) for (const g of grams(words(t.title))) titles.add(g);
    const source = new Set<string>();
    for (const t of posts) for (const p of [t.question_start ?? '', ...t.posts]) for (const g of grams(words(p))) if (!titles.has(g)) source.add(g);
    const files = publicOf(tracked().filter((f) => /^(apps\/between-queues|packages\/engines\/between-queues|docs\/submission\/between-queues)\//.test(f)
      && /\.(md|ts|tsx|json|mjs|py|txt|yml)$/.test(f) && !f.endsWith('/community-terms.test.ts')));
    const hits: string[] = [];
    for (const f of files) for (const g of grams(words(read(f)))) if (source.has(g)) { hits.push(`${f}: ${g}`); break; }
    expect(hits).toEqual([]);
  });
});
