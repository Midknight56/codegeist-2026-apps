// The agent says the period the screen shows, and the Draft tab offers "Say it stronger" and groups the ledger by size.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { sampleYear } from '@cg/engine-my-year';

const { mem } = vi.hoisted(() => ({ mem: new Map<string, unknown>() }));
vi.mock('@forge/kvs', async () => (await import('./fake-kvs')).fakeKvs(mem));
const readLedger = vi.fn();
vi.mock('../src/read', () => ({ readLedger: (...a: unknown[]) => readLedger(...a) }));
vi.mock('../src/sampleproject', () => ({ isSiteAdmin: async () => false, getSampleProject: async () => null, makeSampleProject: vi.fn(), removeSampleProject: vi.fn() }));

import { myCounts, myLedger } from '../src/actions';
import { handler } from '../src/resolvers';

const sam = sampleYear();
const ctx = { principal: { accountId: sam.ledger.person } };
const call = (functionKey: string, payload: object = {}) => handler({ call: { functionKey, payload }, context: {} } as any, ctx as any);
const read = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const data = (s: string) => { const o = JSON.parse(s); return o.data ?? o; };

beforeEach(() => { mem.clear(); readLedger.mockReset(); readLedger.mockResolvedValue({ ledger: { ...sam.ledger, counts: { ...sam.ledger.counts, finished: 29 } }, notes: { ms: 1 } }); });

describe('the agent says the period the screen shows', () => {
  it('counts and rows carry the period in words, and follow the screen', async () => {
    expect(data(await myCounts({}, ctx)).periodWords).toBe('this year');
    await call('countMine', { kind: '30d' });
    expect(data(await myCounts({}, ctx)).periodWords).toBe('in the last 30 days');
    expect(data(await myLedger({ kind: 'finished' }, ctx)).periodWords).toBe('in the last 30 days');
  });
  it('the skill tells the agent to use those words and never to say "this year" for another period', () => {
    const skill = read('skills/draft-my-review/SKILL.md');
    expect(skill).toContain('periodWords');
    expect(skill).toMatch(/never say "this year"/i);
  });
});

describe('the draft is grouped, largest first', () => {
  it('the skill asks for the largest first and groups by the row group', () => {
    const skill = read('skills/draft-my-review/SKILL.md');
    expect(skill).toContain('order` `largest`');
    expect(skill).toContain('group');
    expect(skill).toMatch(/largest first/i);
  });
  it('rows asked largest first carry a group', async () => {
    const rows = data(await myLedger({ kind: 'finished', order: 'largest' }, ctx)).rows;
    expect(rows[0].group).toBe('The 5 largest');
  });
});

describe('Say it stronger is a button for the person, not an action for the agent', () => {
  it('the Draft tab uses the engine function and puts the person\'s words in the draft', () => {
    const tabs = read('static/ui/src/Tabs.tsx');
    expect(tabs).toContain('strengthen(');
    expect(tabs).toContain('Say it stronger');
    expect(tabs).toContain('Use this sentence');
  });
  it('the agent still may not write (my words), and the skill says the button exists for the person', () => {
    expect(read('skills/draft-my-review/SKILL.md')).toContain('Say it stronger');
    expect(read('manifest.yml')).not.toMatch(/strengthen|say-it-stronger/i);
  });
});

describe('the three real years in the write-up are the numbers in the results file', () => {
  const json = JSON.parse(read('test/real-years-three.json'));
  const post = readFileSync(new URL('../../../docs/submission/my-year/devpost.md', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  const names = ['A quieter year', 'A middle year', 'A busier year'];
  const years = read('test/REAL-YEARS.md');
  it('each row of the table in REAL-YEARS.md matches the file', () => {
    json.years.forEach((y: any, i: number) => {
      expect(years).toContain(`| ${names[i]} | ${y.finished} | ${y.closedInLastSixWeeks} | ${y.ofTenLargestInLastSixWeeks} | ${y.ofTenLargestBeforeJuly} |`);
    });
  });
  it('no name, title or work item number is in the file', () => {
    const text = JSON.stringify(json);
    expect(text).not.toMatch(/[A-Z]{2,}-\d+/);
    expect(Object.keys(json.years[0].tenLargest[0]).sort()).toEqual(['days', 'lastSixWeeks', 'month']);
  });
  it('the write-up has the short Technological part, the checker file and the Graph statement', () => {
    expect(post).toContain('`CHECKER.md`');
    const tech = post.slice(post.indexOf('### Technological Implementation'), post.indexOf('### Design'));
    expect(tech.match(/^- \*\*/gm)?.length).toBe(5);
    expect(post).toContain('refused every query');
    expect(post).not.toContain('Best apps with Teamwork Graph integration');
  });
});

describe('the top of the write-up is short and plain, and the proof comes last', () => {
  const post = readFileSync(new URL('../../../docs/submission/my-year/devpost.md', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  const top = post.slice(0, post.indexOf('## Judging criteria at a glance')).replace(/^!\[.*\]\(.*\)\n/gm, '');
  it('is about 150 words, with no file name, picture number or section number', () => {
    // Raised 10 Dec 2026: the try path now says what the site needs (the hackathon manager asked entrants to list it).
    expect(top.split(/\s+/).length).toBeLessThan(205);
    expect(top).not.toMatch(/\.(md|png|json|ts)\b|section \d/i);
  });
  it('has an example, what it costs, who it is for and how to try it', () => {
    for (const w of ['PG-999', 'nobody will credit', '**For:**', '**Try it:**']) expect(top).toContain(w);
  });
  it('the criteria are one short paragraph each, then the proof for judges', () => {
    const glance = post.slice(post.indexOf('## Judging criteria at a glance'), post.indexOf('## Proof for judges'));
    for (const c of ['Technological Implementation', 'Design', 'Potential Impact', 'Innovation/Idea', 'Presentation']) expect(glance).toContain(`**${c}.**`);
    for (const para of glance.split('\n\n').filter((x) => x.startsWith('**'))) expect(para.split(/\s+/).length).toBeLessThan(40);
    expect(post.indexOf('## Proof for judges')).toBeGreaterThan(post.indexOf('## Judging criteria at a glance'));
  });
});
