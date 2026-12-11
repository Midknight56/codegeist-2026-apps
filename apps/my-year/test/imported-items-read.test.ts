// The read, end to end against a fake Jira: a work item that was moved in already Done has no history, Jira's bulk history answers for it
// with nothing, and the app still counts it, marked "imported, no history". Found live, 9 Dec 2026: 30 imported items were not counted.
import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';

const { mem, calls } = vi.hoisted(() => ({ mem: new Map<string, unknown>(), calls: [] as { path: string; body?: any }[] }));
vi.mock('@forge/kvs', async () => (await import('./fake-kvs')).fakeKvs(mem));
vi.mock('../src/graph', () => ({ readGraph: async () => undefined }));
vi.mock('../src/jira', async (orig) => {
  const real = await orig<typeof import('../src/jira')>();
  const answer = (body: unknown, status = 200) => ({ ok: status < 300, status, json: async () => body, text: async () => JSON.stringify(body) });
  const issue = (n: number, resolved: string, assignee: string) => ({ id: String(5000 + n), key: `MSD-${n}`, fields: { summary: `Imported work ${n}`, created: '2026-01-05T09:00:00.000+0000', resolutiondate: `${resolved}T09:00:00.000+0000`, status: { name: 'Done' }, assignee: { accountId: assignee }, reporter: { accountId: assignee }, project: { key: 'MSD' }, issuetype: { name: 'Task' } } });
  return {
    ...real,
    jira: async (p: any, init: any = {}) => {
      const path = String(p.value ?? p.value_ ?? p);
      const body = init.body ? JSON.parse(init.body) : undefined;
      calls.push({ path, body });
      if (path.endsWith('/status')) return answer([{ name: 'Done', statusCategory: { key: 'done' } }, { name: 'In Progress', statusCategory: { key: 'indeterminate' } }]);
      if (path.endsWith('/field')) return answer([]);
      if (path.endsWith('/search/jql')) {
        return /statusCategory = Done/.test(body.jql) && /^\(status CHANGED/.test(body.jql)
          ? answer({ issues: [issue(51, '2026-01-13', 'acc-me'), issue(52, '2026-03-09', 'acc-me'), issue(53, '2026-04-09', 'acc-other')] })
          : answer({ issues: [] });
      }
      // Jira answers a bulk history only for items that have one: none of these three has.
      if (path.endsWith('/changelog/bulkfetch')) return answer({ issueChangeLogs: [] });
      return answer({});
    },
    confluence: async () => answer({ results: [] }),
  };
});
import { readLedger } from '../src/read';

describe('work moved in already done', () => {
  it('is counted when it is assigned to the person and resolved in the period, and marked', async () => {
    const { ledger } = await readLedger('acc-me', { start: '2026-01-01', end: '2026-12-06' });
    const ids = ledger.items.filter((i) => i.kinds.includes('finished')).map((i) => i.id).sort();
    expect(ids).toEqual(['MSD-51', 'MSD-52']);
    expect(ledger.items.find((i) => i.id === 'MSD-51')!.noHistory).toBe(true);
    expect(ledger.items.find((i) => i.id === 'MSD-52')!.date).toBe('2026-03-09');
    expect(ledger.noHistory).toBe(2);
    expect(ledger.counts.finished).toBe(2);
  });
  it('is spread over the months it was resolved in, not put into the month of the count', async () => {
    const { ledger } = await readLedger('acc-me', { start: '2026-01-01', end: '2026-12-06' });
    expect([...new Set(ledger.items.map((i) => i.date.slice(0, 7)))].sort()).toEqual(['2026-01', '2026-03']);
  });
  it('the screen says so, and marks each item', () => {
    const tabs = readFileSync(new URL('../static/ui/src/Tabs.tsx', import.meta.url), 'utf8');
    expect(tabs).toContain('data-testid="no-history-note"');
    expect(tabs).toContain('imported, no history');
  });
});
