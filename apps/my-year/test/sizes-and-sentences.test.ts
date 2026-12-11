// Unknown sizes, sentences as a person writes them, and what the agent is told.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { DRAFT_KEEP_DAYS, checkSection, parseTemplate, sampleYear, splitSentences } from '@cg/engine-my-year';
import { daysInProgress } from '../../../packages/engines/my-year/src/size';

const { mem } = vi.hoisted(() => ({ mem: new Map<string, unknown>() }));
vi.mock('@forge/kvs', async () => (await import('./fake-kvs')).fakeKvs(mem));
const readLedger = vi.fn();
vi.mock('../src/read', () => ({ readLedger: (...a: unknown[]) => readLedger(...a) }));
vi.mock('../src/sampleproject', () => ({ isSiteAdmin: async () => false, getSampleProject: async () => null, makeSampleProject: vi.fn(), removeSampleProject: vi.fn() }));

import { handler } from '../src/resolvers';
import { checkMyDraft, myCounts, myForgottenWork } from '../src/actions';
import { pageBody } from '../src/exportpage';

const sam = sampleYear();
const work = sam.template[0];
const me = sam.ledger.person;
const ctx = { principal: { accountId: me } };
const call = (functionKey: string, payload: object = {}) => handler({ call: { functionKey, payload }, context: {} } as any, ctx as any) as Promise<any>;
const src = (f: string) => readFileSync(`apps/my-year/${f}`, 'utf8').replace(/\r\n/g, '\n');
const doc = (f: string) => readFileSync(`docs/submission/my-year/${f}`, 'utf8').replace(/\r\n/g, '\n');

beforeEach(() => { mem.clear(); readLedger.mockReset(); readLedger.mockResolvedValue({ ledger: sam.ledger, notes: { ms: 1 } }); });

describe('the skills say what the code does', () => {
  it("a firm's questions are named by their real ids", () => {
    const skill = src('skills/fit-the-firms-form/SKILL.md');
    expect(parseTemplate('What did you deliver?')[0].id).not.toBe('q1');
    expect(skill).not.toContain('`q1`');
    expect(skill).toContain('`sections`');
    expect(src('skills/fit-the-firms-form/SKILL.md')).toContain('my-counts');
  });
  it('no example the checker refuses, and a total is shown with one example of it', () => {
    const skill = src('skills/draft-my-review/SKILL.md');
    expect(skill).not.toContain('"18 reviews"');
    expect(skill).toContain('"18 pull requests"');
    expect(skill).toContain('such as');
  });
});

describe('the agent is told what the screen is told', () => {
  const item = sam.ledger.items.find((i) => i.id === 'SAM-106')!;
  it('the hint about a mark that does not fit', async () => {
    const out = JSON.parse(await checkMyDraft({ text: 'I delivered the payment gateway migration [SAM-106].', section: 'achievements' }, ctx));
    expect(JSON.stringify(out.hints)).toContain(item.title);
  });
  it('no size is said as no size, and the pages left out are named', async () => {
    const items = sam.ledger.items.map((i) => (i.source === 'jira' ? { ...i, size: 0, sizeKnown: false } : i));
    readLedger.mockResolvedValue({ ledger: { ...sam.ledger, items }, notes: { ms: 1 } });
    const out = JSON.parse(await myForgottenWork({}, ctx));
    expect(out.largest[0].days).toBeNull();
    expect(out.bySize).toBe(false);
    expect(out.pagesMissing.length).toBeGreaterThan(0);
  });
  it('a count made on screen since a date, in points, is the one it answers from', async () => {
    await call('countMine', { kind: 'since', since: '2026-03-01', sizeMode: 'points' });
    await myCounts({}, ctx);
    expect(readLedger.mock.calls.length).toBe(1);
  });
});

describe('a size nobody knows is not zero', () => {
  const issue = { id: '1', key: 'A-1', created: '2026-03-01T00:00:00Z', resolved: '2026-03-05', status: 'Done', assignee: me } as any;
  const period = { start: '2026-01-01', end: '2026-12-31' };
  const move = (at: string, from: string, to: string) => ({ created: at, items: [{ field: 'status', fromString: from, toString: to }] });
  it('work that never entered an in progress step has no size', () => {
    expect(daysInProgress(issue, [move('2026-03-05T00:00:00Z', 'To Do', 'Done')], me, ['In Progress'], period)).toEqual({ days: 0, known: false });
  });
  it('work that did has one', () => {
    expect(daysInProgress(issue, [move('2026-03-02T00:00:00Z', 'To Do', 'In Progress'), move('2026-03-04T00:00:00Z', 'In Progress', 'Done')], me, ['In Progress'], period)).toEqual({ days: 2, known: true });
  });
});

describe('the checker reads sentences as a person writes them', () => {
  it.each([
    'I rewrote the vendor forms, e.g. The onboarding one [SAM-101].',
    'I paired with Dr. Chen on the audit [SAM-101].',
    'We picked the new tool vs. The old one [SAM-101].',
  ])('one sentence: %s', (t) => expect(splitSentences(t)).toEqual([t]));
  it('a company name at the end of a sentence still ends it', () => {
    expect(splitSentences('I moved us off Acme Inc. I built the new form [SAM-101].')).toHaveLength(2);
  });
});

describe('a lower case mark is still a link on the page', () => {
  it('and is written in capitals', () => {
    const body = pageBody([work], { sections: { [work.id]: 'I delivered it [sam-101].' } });
    expect(body).toContain('<a href="/browse/SAM-101">SAM-101</a>');
  });
});

describe('reading runs side by side, so one slow part does not spend the time of the others', () => {
  it('the pages and the graph are asked before the comments are waited for', () => {
    const read = src('src/read.ts');
    expect(read.indexOf('const pagesAsked')).toBeGreaterThan(0);
    expect(read.indexOf('const pagesAsked')).toBeLessThan(read.indexOf('await pool('));
    expect(read.indexOf('const graphAsked')).toBeLessThan(read.indexOf('await pool('));
  });
});

describe('the screens', () => {
  const tabs = () => src('static/ui/src/Tabs.tsx');
  it('the form tab shows all ten questions and says whose form it is after a save', () => {
    expect(tabs()).toContain('rows={10}');
    expect(tabs()).toContain('onForm');
    expect(tabs()).toContain("Back to your company's form.");
  });
  it('pages and work items open from the ledger and from forgotten work', () => {
    expect(tabs().match(/<ItemLink /g)?.length).toBeGreaterThanOrEqual(3);
    expect(tabs()).toContain('/wiki/pages/viewpage.action?pageId=');
  });
  it('an empty section does not ask to be picked, and the assistant is told which one and which period', () => {
    expect(tabs()).not.toContain('Pick a section to start.');
    expect(tabs()).toMatch(/section id \$\{section\.id\}/);
    expect(tabs()).toMatch(/period \$\{data\.periodKind\}/);
  });
});

describe('the made up year looks like a year', () => {
  const months = () => {
    const done = new Array(12).fill(0);
    for (const i of sam.ledger.items) if (i.kinds.includes('finished')) done[Number(i.date.slice(5, 7)) - 1]++;
    return done;
  };
  it('busy months and quiet ones', () => {
    expect(Math.max(...months())).toBeGreaterThanOrEqual(Math.min(...months()) * 3);
    expect(months().reduce((a, b) => a + b, 0)).toBe(143);
  });
  it('is the work of a business team', () => {
    const words = sam.ledger.items.map((i) => i.title).join(' ').toLowerCase();
    expect(words).not.toMatch(/\bbilling export\b|\blogin\b|\bsearch index\b|\bon call\b|\bsign in\b/);
    expect(words).toContain('supplier onboarding');
    expect(src('src/sampleproject.ts')).not.toMatch(/billing export|sign in loop/i);
  });
});

describe('a half year draft is still there at the year end', () => {
  it('a draft is kept for a year unopened', () => {
    expect(DRAFT_KEEP_DAYS).toBe(365);
    for (const f of ['help.md', 'help-listing.md', 'privacy.md', 'marketplace.md']) expect(doc(f), f).not.toContain('180 days');
  });
});

describe('the write up', () => {
  it('says the listing difference once, and names the chat picture', () => {
    expect(doc('devpost.md').match(/Marketplace copy/g)?.length ?? 0).toBeLessThanOrEqual(1);
    expect(doc('devpost.md')).toContain('20-rovo-chat');
  });
});

describe('a total still needs to be the real total', () => {
  it('is refused when it is not', () => expect(checkSection('I finished 26 things [SAM-101].', work, sam.ledger).ok).toBe(false));
  it('passes when it is', () => expect(checkSection('I finished 143 things, such as this one [SAM-101].', work, sam.ledger).ok).toBe(true));
});
