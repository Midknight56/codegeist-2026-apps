// Names that are nearly the same: code asks, a person decides.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { looksLike } from '@cg/engine-step-out';

const { mem, world } = vi.hoisted(() => ({ mem: new Map<string, unknown>(), world: { props: new Map<string, unknown>() } }));
vi.mock('@forge/kvs', async () => (await import('./fake-kvs')).fakeKvs(mem));
vi.mock('@forge/bridge', () => ({ invoke: async () => ({}), router: {}, view: {}, rovo: {} }));
vi.mock('@forge/events', () => ({ Queue: class { async push() {} } }));
vi.mock('../src/graph', () => ({ TEAMS_UNREAD: 'x', teamMates: async () => ({ ids: [], couldNotRead: null }) }));
vi.mock('../src/jira', async (orig) => {
  const real = await orig<typeof import('../src/jira')>();
  const ok = (body: unknown, status = 200) => ({ ok: status < 300, status, json: async () => body });
  return {
    ...real,
    jira: async (p: any) => {
      const path = String(p.value_ ?? p.value ?? p);
      const prop = path.match(/\/properties\/(.+)$/);
      if (prop) return world.props.has(prop[1]) ? ok({ value: world.props.get(prop[1]) }) : ok({}, 404);
      if (path === '/rest/api/3/field') return ok([]);
      if (path.includes('?fields=')) return ok({ fields: { summary: 'A purchase' } });
      return ok({ values: [] });
    },
  };
});

import { panelFor } from '../src/panel';
import { saveDecls, setKeepers, addAlias } from '../src/store';

const decl = (counterparty: string) => ({ id: 'd', person: 'dana', counterparty, otherNames: [] as string[], kind: 'ownership' as const, share: 40, since: '2026-01-01' });
const file = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');

beforeEach(async () => {
  mem.clear();
  world.props = new Map<string, unknown>([['stepout.counterparty', 'Harbor Catering Ltd'], ['stepout.approvers', ['dana']]]);
  await setKeepers(['keeper']);
  await saveDecls('dana', [decl('Harbour Catering')]);
});

describe('names that are nearly the same', () => {
  it.each([
    ['Harbor Catering', 'Harbour Catering'],
    ['Northwind Traders', 'Northwind'],
    ['Acme Logistics Ltd', 'ACME'],
  ])('%s looks like %s', (a, b) => expect(looksLike(a, b)).toBe(true));
  it.each([
    ['Harbour Catering', 'Harbour Catering Ltd'], // the same, not merely alike
    ['Acme', 'Apex'],
    ['City Bank', 'City Cleaning'],
    ['AB Group', 'AC Group'],
  ])('%s does not look like %s', (a, b) => expect(looksLike(a, b)).toBe(false));
});

describe('the keeper is asked, and nothing is decided', () => {
  it('sees the near name an approver declared', async () => {
    const v = await panelFor('PG-1', 'keeper');
    expect(v.near).toEqual([{ declared: 'Harbour Catering', name: 'dana' }]);
    expect(v.mustStepOut).toBe(false);
    expect(v.canHandOver).toBe(false);
  });
  it('is not asked once the two are one firm: then it matches', async () => {
    await addAlias('Harbor Catering Ltd', 'Harbour Catering');
    const v = await panelFor('PG-1', 'keeper');
    expect([v.near ?? [], v.canHandOver]).toEqual([[], true]);
  });
  it('nobody else is told, not even the person', async () => {
    expect((await panelFor('PG-1', 'dana')).near).toBeUndefined();
    expect((await panelFor('PG-1', 'rosa')).near).toBeUndefined();
  });
  it('one button says they are one firm', () => {
    expect(file('static/ui/src/Panel.tsx')).toContain('Yes, one firm');
    expect(file('static/ui/src/Panel.tsx')).toContain("run('oneFirm'");
  });
});
