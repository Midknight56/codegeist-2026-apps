// Nothing unproved leaves the app, and the form, the ledger filter and the ring.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import { sampleYear } from '@cg/engine-my-year';

const { mem, jiraState } = vi.hoisted(() => ({
  mem: new Map<string, unknown>(),
  jiraState: { pages: [] as { method: string; body: any }[], confluence: 200, worklogs: 0, graphFails: '' },
}));
vi.mock('@forge/kvs', async () => (await import('./fake-kvs')).fakeKvs(mem));
vi.mock('@forge/bridge', () => ({ invoke: async () => ({}), router: { navigate: async () => {} } }));
const ledgerOfSam = sampleYear();
const readLedger = vi.fn(async () => ({ ledger: ledgerOfSam.ledger, notes: { ms: 1, couldNotRead: [] } }));
vi.mock('../src/read', async (orig) => ({ ...(await orig<typeof import('../src/read')>()), readLedger: (...a: unknown[]) => (readLedger as any)(...a) }));
vi.mock('../src/jira', async (orig) => {
  const answer = (status: number, body: unknown) => ({ ok: status < 300, status, json: async () => body, text: async () => JSON.stringify(body) });
  return {
    ...(await orig<typeof import('../src/jira')>()),
    confluence: async (path: any, init: any = {}) => {
      const p = String(path.value_ ?? path.value ?? path);
      if (p.includes('/spaces')) return answer(200, { results: [{ id: '5' }] });
      jiraState.pages.push({ method: init.method ?? 'GET', body: init.body ? JSON.parse(init.body) : undefined });
      return answer(200, { title: 'My review' });
    },
    teamworkGraph: async (q: string) => {
      if (jiraState.graphFails && q.includes(jiraState.graphFails)) throw new Error('no');
      return { atlassianUserPullRequests: { edges: [] }, atlassianUserGoalsAndProjects: { edges: [] }, atlassianUserInTeams: { edges: [{ node: { id: 't', displayName: 'Billing' } }] } };
    },
  };
});

import { handler } from '../src/resolvers';
import { pageBody } from '../src/exportpage';
import { readGraph } from '../src/graph';
import { draftText, ledgerView, sentenceFor } from '../static/ui/src/words';
import { Ring } from '../static/ui/src/Ring';

const sam = ledgerOfSam;
const call = (functionKey: string, payload: object = {}) => handler({ call: { functionKey, payload }, context: {} } as any, { principal: { accountId: sam.ledger.person } } as any) as Promise<any>;
const src = (f: string) => readFileSync(new URL(`../static/ui/src/${f}`, import.meta.url), 'utf8');

beforeEach(() => { mem.clear(); jiraState.pages.length = 0; jiraState.graphFails = ''; });

describe('nothing unproved leaves the app, by copy or by page', () => {
  const bad = { ...sam.draft.sections, achievements: `${sam.draft.sections.achievements} I led the billing rewrite [PG-999].` };
  it('Copy the text refuses while any sentence is refused, and names each', () => {
    const out = draftText(sam.template, { sections: bad }, sam.ledger);
    expect(out.ok).toBe(false);
    expect(out.ok === false && out.refused.join(' ')).toContain('PG-999 is not in your ledger');
    expect(draftText(sam.template, sam.draft, sam.ledger).ok).toBe(true);
    expect(src('Tabs.tsx')).toContain('draftText(data.template, data.draft, data.ledger)');
  });
  it('the page export checks and writes the words on the screen, not an older saved draft', async () => {
    await call('saveDraft', { sections: sam.draft.sections });
    await expect(call('exportPage', { spaceKey: 'TEAM', kind: 'year', sections: bad })).rejects.toThrow('Not exported');
    expect(jiraState.pages.length).toBe(0);
    const edited = { ...sam.draft.sections, support: 'I would like a mentor next year.' };
    await call('exportPage', { spaceKey: 'TEAM', kind: 'year', sections: edited });
    expect(jiraState.pages[0].body.body.value).toContain('I would like a mentor next year.');
    expect(src('Tabs.tsx')).toContain('sections: data.draft.sections, kind: data.periodKind');
  });
  it('a proof mark on the page is a link a manager can open', () => {
    const body = pageBody(sam.template.slice(0, 1), { sections: { [sam.template[0].id]: 'I built it [PG-212] and wrote it up [page 81].' } });
    expect(body).toContain('[<a href="/browse/PG-212">PG-212</a>]');
    expect(body).toContain('<a href="/wiki/pages/viewpage.action?pageId=81">page 81</a>');
  });
});

describe('the form', () => {
  it('"Back to the default" is saved, not only shown', () => {
    expect(src('Tabs.tsx')).toMatch(/await invoke\('saveTemplate', \{ text: '' \}\)/);
  });
});

describe('the ledger filter', () => {
  it('shows the graph rows when a graph kind is picked, and filters them like the others', () => {
    const ledger = { ...sam.ledger, items: [...sam.ledger.items.filter((i) => i.source === 'jira').slice(0, 3), { id: 'graph:t', kinds: ['team' as const], date: '2026-01-01', title: 'Billing', source: 'graph' as const, size: 0, sizeKnown: false }] };
    expect(ledgerView(ledger, '', 'team')).toMatchObject({ rows: [], graph: [{ id: 'graph:t' }] });
    expect(ledgerView(ledger, '2026-05', '').graph).toEqual([]);
    expect(ledgerView(ledger, '', 'finished').graph).toEqual([]);
  });
});

describe('the ring', () => {
  it('puts each month where the month is on a year, and says what the marks mean', () => {
    const html = renderToStaticMarkup(createElement(Ring, { months: [{ month: '2026-10', done: 2, named: 1 }, { month: '2026-11', done: 1, named: 0 }], total: 3, noun: 'things finished' }));
    const oct = html.match(/<text x="([\d.]+)" y="([\d.]+)"[^>]*>Oct</)!;
    expect(Number(oct[1])).toBeLessThan(150); // October is on the left of the ring, not at twelve o'clock
    expect(src('App.tsx')).toContain('Gold dot: your draft names work from that month.');
  });
});

describe('the work you forgot can go into the draft', () => {
  it('offers a sentence the check passes', () => {
    const item = sam.ledger.items.find((i) => i.kinds.includes('finished'))!;
    expect(sentenceFor(item)).toBe(`I finished the ${item.title} [${item.id}].`);
    expect(src('Tabs.tsx')).toContain('Add to draft');
  });
});

describe('screens', () => {
  it('hold no button that can never be pressed, and the draft list can be searched', () => {
    expect(src('Tabs.tsx')).not.toContain('>Draft for me<');
    expect(src('Tabs.tsx')).toContain('aria-label="Search your work"');
  });
});

describe('a source that is only partly read says so', () => {
  it('one failing graph query is named while the others answer', async () => {
    jiraState.graphFails = 'myYearReviews';
    expect((await readGraph('me', 365)).failed).toEqual(['reviews']);
  });
});

describe('the export screen promises only what it shows', () => {
  it('in the example year it names no page button', async () => {
    const { ExportTab } = await import('../static/ui/src/Tabs');
    const data = { mode: 'sample' as const, ledger: sam.ledger, headline: '', forgotten: { largest: [], missing: [], line: '', byMonth: [] }, template: sam.template, draft: sam.draft, periodKind: 'year' as const };
    const html = renderToStaticMarkup(createElement(ExportTab, { data, present: false }));
    expect(html).not.toContain('write it to a page you pick');
    expect(html).toContain('With your own work counted, you can also write it to a page.');
  });
});
