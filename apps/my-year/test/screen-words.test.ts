// Every sentence on the screens says only what the app does.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { DEFAULT_TEMPLATE, headline, periodOf, sampleYear } from '@cg/engine-my-year';
import { OUTSIDE_NAMES, copy, scrub } from '../static/ui/src/copy';

const { mem } = vi.hoisted(() => ({ mem: new Map<string, unknown>() }));
vi.mock('@forge/kvs', async () => (await import('./fake-kvs')).fakeKvs(mem));
const readLedger = vi.fn();
vi.mock('../src/read', () => ({ readLedger: (...a: unknown[]) => readLedger(...a) }));
vi.mock('../src/sampleproject', () => ({ isSiteAdmin: async () => false, getSampleProject: async () => null, makeSampleProject: vi.fn(), removeSampleProject: vi.fn() }));

import { myCounts, myForgottenWork, myLedger } from '../src/actions';
import { handler } from '../src/resolvers';

const sam = sampleYear();
const ctx = { principal: { accountId: sam.ledger.person } };
const call = (functionKey: string, payload: object = {}) => handler({ call: { functionKey, payload }, context: {} } as any, ctx as any);
const read = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

beforeEach(() => { mem.clear(); readLedger.mockReset(); });

describe('Presentation view reaches everything a person reads', () => {
  it('scrub swaps every outside name in any case, and the words about made up data', () => {
    const line = `${OUTSIDE_NAMES.join(', ')}. jira and CONFLUENCE. No Confluence on this site. Confluence pages. A sample, a test, made up, fake.`;
    const out = scrub(line, true);
    for (const n of OUTSIDE_NAMES) expect(out.toLowerCase()).not.toContain(n.toLowerCase());
    expect(out).not.toMatch(/\b(sample|tests?|made up|fake)\b/i);
    expect(scrub('no Confluence on this site, counted Jira only', true)).toBe('no wiki on this site, counted the work tracker only');
  });
  it('the first screen error is scrubbed like the others', () => {
    for (const f of readdirSync(new URL('../static/ui/src/', import.meta.url)).filter((x) => x.endsWith('.tsx'))) expect(read(`static/ui/src/${f}`), f).not.toMatch(/>\{error\}</);
  });
  it('the agent answers name no outside product when the view is on', async () => {
    mem.set(`presentation:${sam.ledger.person}`, true);
    readLedger.mockResolvedValue({ ledger: { ...sam.ledger, couldNotRead: [{ source: 'Confluence pages', reason: 'no Confluence on this site, counted Jira only' }, { source: 'reviews', reason: 'the Teamwork Graph gave no answer' }] }, notes: { ms: 1 } });
    for (const fn of [myCounts, myLedger, myForgottenWork]) {
      const out = await fn({}, ctx);
      for (const n of ['Jira', 'Confluence', 'Teamwork Graph']) expect(out, n).not.toContain(n);
    }
  });
  it('the agent prompt and the skills use plain words', () => {
    const prompt = read('manifest.yml').split('prompt: |')[1].split('conversationStarters')[0];
    const skills = readdirSync(new URL('../skills/', import.meta.url)).map((d) => read(`skills/${d}/SKILL.md`)).join('\n');
    expect(prompt + skills).not.toMatch(/\b(Jira|Confluence|Rovo)\b/);
  });
  it('the sample page titles hold no word about testing', () => {
    expect(sam.ledger.items.map((i) => i.title).join(' ')).not.toMatch(/\btest(s|ing)?\b/i);
  });
});

describe('what is stored is said as it is', () => {
  it('no claim that nothing but the draft is stored', () => {
    for (const p of [true, false]) {
      const all = JSON.stringify(copy(p));
      expect(all).not.toContain('Nothing is stored but');
      expect(copy(p).privacyStored).toMatch(/form/);
      expect(copy(p).privacyStored).toMatch(/two days/);
    }
  });
});

describe('the sample numbers of plan section 13', () => {
  it('"You finished 3 things in the last 30 days."', () => {
    const l = { ...sam.ledger, items: [], counts: { ...sam.ledger.counts, finished: 3 } };
    expect(headline(l, { sections: {} }, DEFAULT_TEMPLATE, '30d')).toMatch(/^You finished 3 things in the last 30 days\./);
    expect(periodOf('30d', '2026-12-07')).toEqual({ start: '2026-11-08', end: '2026-12-07' });
  });
  it('the screen and the agent can count the last 30 days', async () => {
    readLedger.mockResolvedValue({ ledger: { ...sam.ledger, counts: { ...sam.ledger.counts, finished: 3 } }, notes: { ms: 1 } });
    const out: any = await call('countMine', { kind: '30d' });
    expect(out.headline).toContain('in the last 30 days');
    expect(await myCounts({ period: '30d' }, ctx)).toContain('in the last 30 days');
  });
  it('the mock screen of "my own work" shows 3', () => {
    const m = JSON.parse(read('static/ui/src/mock-state.json'));
    expect(m.mine.ledger.counts.finished).toBe(3);
    expect(m.mine.headline).toMatch(/^You finished 3 things in the last 30 days\./);
  });
});
