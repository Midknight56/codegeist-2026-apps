// A keeper may choose that the validator holds a change when it cannot read the declarations, instead of letting it through. Off by default:
// a fault in this app then never stops a team's work. On, a fault stops the change with a plain message, and the keeper sees the red line.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';

const { mem } = vi.hoisted(() => ({ mem: new Map<string, unknown>() }));
vi.mock('@forge/kvs', async () => (await import('./fake-kvs')).fakeKvs(mem));
const props = new Map<string, unknown>();
vi.mock('../src/jira', async (orig) => {
  const real = await orig<typeof import('../src/jira')>();
  return {
    ...real,
    jira: async (p: { value: string }) => {
      const path = (p as any).value as string;
      const ok = (body: unknown, status = 200) => ({ ok: status < 300, status, json: async () => body });
      const prop = path.match(/^\/rest\/api\/3\/issue\/([A-Z]+-\d+)\/properties\/(.+)$/);
      if (prop) return props.has(`${prop[1]}:${prop[2]}`) ? ok({ value: props.get(`${prop[1]}:${prop[2]}`) }) : ok({}, 404);
      if (path === '/rest/api/3/field') return ok([]);
      if (path.startsWith('/rest/api/3/issue/') && path.includes('?fields=')) return ok({ fields: { summary: 'A purchase' } });
      return ok({});
    },
  };
});
import { conflictValidate } from '../src/validator';
import { DEFAULT_SETTINGS, lookupFailedAt, saveSettings } from '../src/store';

const call = (accountId: string) => conflictValidate({ issue: { id: '1', key: 'AB-1' }, user: { accountId }, transition: {}, context: {} });

beforeEach(() => {
  mem.clear(); props.clear();
  mem.set('decl:dana', 'not a list'); mem.set('declidx:dana', true);
  props.set('AB-1:stepout.counterparty', 'Northwind Ltd');
  props.set('AB-1:stepout.approvers', ['dana', 'omar']);
  vi.spyOn(console, 'log').mockImplementation(() => undefined);
});

describe('when the check cannot read', () => {
  it('lets the change through by default, as before', async () => {
    expect(await call('dana')).toEqual({ result: true });
  });
  it('holds the change when the keeper chose to, with a plain message, and still tells the keeper', async () => {
    await saveSettings({ ...DEFAULT_SETTINGS, failClosed: true });
    const out = await call('dana');
    expect(out.result).toBe(false);
    expect(out.errorMessage).toContain('could not check');
    expect(out.errorMessage).toContain('held');
    expect(typeof (await lookupFailedAt('AB-1'))).toBe('string');
  });
  it('a check that reads is not held, whatever the setting', async () => {
    mem.set('decl:omar', []); mem.set('declidx:omar', true);
    await saveSettings({ ...DEFAULT_SETTINGS, failClosed: true });
    expect(await call('omar')).toEqual({ result: true });
  });
  it('a bad request is let through even with the setting on, because there is nothing to check', async () => {
    await saveSettings({ ...DEFAULT_SETTINGS, failClosed: true });
    expect(await conflictValidate({} as any)).toEqual({ result: true });
  });
});

describe('the setting', () => {
  it('is saved by the resolver and shown on the settings screen', () => {
    expect(readFileSync(new URL('../src/resolvers.ts', import.meta.url), 'utf8')).toContain('failClosed');
    const page = readFileSync(new URL('../static/ui/src/Page.tsx', import.meta.url), 'utf8');
    expect(page).toContain('checked={!!s.failClosed}');
    expect(page).toContain('hold the change');
  });
});
