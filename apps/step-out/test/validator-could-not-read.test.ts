// When the function validator cannot read, it lets the change through (a fault here must never stop a team's work), and now it says so:
// the keeper sees a red line on the work item until a later check reads again. Nothing is written to the work item.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';

const { mem } = vi.hoisted(() => ({ mem: new Map<string, unknown>() }));
vi.mock('@forge/kvs', async () => (await import('./fake-kvs')).fakeKvs(mem));
const props = new Map<string, unknown>();
const writes: string[] = [];
vi.mock('../src/jira', async (orig) => {
  const real = await orig<typeof import('../src/jira')>();
  return {
    ...real,
    jira: async (p: { value: string }, init?: { method?: string; body?: string }) => {
      const path = (p as any).value as string;
      const ok = (body: unknown, status = 200) => ({ ok: status < 300, status, json: async () => body });
      if (init?.method && init.method !== 'GET') writes.push(`${init.method} ${path}`);
      const prop = path.match(/^\/rest\/api\/3\/issue\/([A-Z]+-\d+)\/properties\/(.+)$/);
      if (prop) return props.has(`${prop[1]}:${prop[2]}`) ? ok({ value: props.get(`${prop[1]}:${prop[2]}`) }) : ok({}, 404);
      if (path === '/rest/api/3/field') return ok([]);
      if (path.startsWith('/rest/api/3/issue/') && path.includes('?fields=')) return ok({ fields: { summary: 'A purchase' } });
      if (path.startsWith('/rest/api/3/user/bulk')) return ok({ values: [] });
      return ok({});
    },
  };
});
import { conflictValidate } from '../src/validator';
import { panelFor } from '../src/panel';
import { lookupFailedAt, setKeepers } from '../src/store';

const decl = (person: string) => ({ id: `d-${person}`, person, counterparty: 'Northwind', otherNames: [], kind: 'ownership', share: 12, since: '2026-03-01' });
const call = (accountId: string) => conflictValidate({ issue: { id: '1', key: 'AB-1' }, user: { accountId }, transition: {}, context: {} });

beforeEach(async () => {
  mem.clear(); props.clear(); writes.length = 0;
  mem.set('decl:dana', [decl('dana')]); mem.set('declidx:dana', true);
  props.set('AB-1:stepout.counterparty', 'Northwind Ltd');
  props.set('AB-1:stepout.approvers', ['dana', 'omar']);
  await setKeepers(['priya']);
});

describe('a check that could not read', () => {
  it('lets the change through and remembers that it could not read', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    mem.set('decl:dana', 'not a list');
    expect(await call('dana')).toEqual({ result: true });
    expect(typeof (await lookupFailedAt('AB-1'))).toBe('string');
    expect(writes).toEqual([]);
    log.mockRestore();
  });
  it('the keeper sees a red line on the work item, and nobody else does', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    mem.set('decl:dana', 'not a list');
    await call('dana');
    log.mockRestore();
    mem.set('decl:dana', [decl('dana')]);
    const keeper = await panelFor('AB-1', 'priya');
    expect(keeper.lookupFailed).toContain('could not read');
    expect(keeper.lookupFailed).toContain('allowed');
    expect((await panelFor('AB-1', 'omar')).lookupFailed).toBeUndefined();
  });
  it('a later check that reads clears it', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    mem.set('decl:dana', 'not a list');
    await call('dana');
    log.mockRestore();
    mem.set('decl:dana', [decl('dana')]);
    expect((await call('dana')).result).toBe(false);
    expect(await lookupFailedAt('AB-1')).toBeNull();
    expect((await panelFor('AB-1', 'priya')).lookupFailed).toBeUndefined();
  });
  it('a check that reads fine never leaves a mark', async () => {
    await call('omar');
    expect(await lookupFailedAt('AB-1')).toBeNull();
  });
});

describe('the screen', () => {
  it('shows the keeper the line in red', () => {
    const p = readFileSync(new URL('../static/ui/src/Panel.tsx', import.meta.url), 'utf8');
    expect(p).toContain('data-testid="lookup-failed"');
    expect(p).toContain('v.lookupFailed');
  });
});
