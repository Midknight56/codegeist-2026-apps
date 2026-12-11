// Two writes at the same moment lose nothing; and a person's hand over reads the same whether or not their
// named deputy must also step out (then the item goes to the register keeper). Written first.
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { mem } = vi.hoisted(() => ({ mem: new Map<string, unknown>() }));
vi.mock('@forge/kvs', async () => (await import('./fake-kvs')).fakeKvs(mem));
const props = new Map<string, unknown>();
const comments: string[] = [];
vi.mock('../src/graph', () => ({ teamMates: async () => ({ ids: [], couldNotRead: null }) }));
vi.mock('../src/jira', async (orig) => {
  const real = await orig<typeof import('../src/jira')>();
  return {
    ...real,
    jira: async (p: any, init?: { method?: string; body?: string }) => {
      const path = String(p.value_ ?? p.value);
      const ok = (body: unknown, status = 200) => ({ ok: status < 300, status, json: async () => body });
      const prop = path.match(/^\/rest\/api\/3\/issue\/([A-Z]+-\d+)\/properties\/(.+)$/);
      if (prop) {
        const k = `${prop[1]}:${prop[2]}`;
        if (init?.method === 'PUT') { props.set(k, JSON.parse(init.body!)); return ok({}); }
        return props.has(k) ? ok({ value: props.get(k) }) : ok({}, 404);
      }
      if (path === '/rest/api/3/field') return ok([]);
      if (path.includes('?fields=')) return ok({ fields: { summary: 'A purchase' } });
      if (path.startsWith('/rest/api/3/user?')) return ok({}, 404);
      if (path.endsWith('/comment')) { comments.push(JSON.parse(init!.body!).body.content[0].content[0].text); return ok({}); }
      return ok({});
    },
  };
});

import { handOver, panelFor } from '../src/panel';
import { handler } from '../src/resolvers';
import { allAccountIds, eraseAccount, getDeputies, saveDecls, setKeepers } from '../src/store';

const call = (functionKey: string, payload: object, accountId: string) => handler({ call: { functionKey, payload }, context: {} } as any, { principal: { accountId } } as any);
const decl = (person: string) => ({ id: `d-${person}`, person, counterparty: 'Acme', otherNames: [], kind: 'ownership' as const, share: 40, since: '2026-01-01' });

beforeEach(() => { mem.clear(); props.clear(); comments.length = 0; });

describe('two writes at the same moment lose nothing', () => {
  it('two first declarations both stay in the register', async () => {
    await Promise.all([saveDecls('one', [decl('one')]), saveDecls('two', [decl('two')]), saveDecls('three', [decl('three')])]);
    expect((await allAccountIds()).sort()).toEqual(['one', 'three', 'two']);
  });
  it('two deputies set at once both stay', async () => {
    await setKeepers(['keeper']);
    await Promise.all([call('setDeputy', { person: 'dana', deputies: ['omar'] }, 'keeper'), call('setDeputy', { person: 'rosa', deputies: ['ines'] }, 'keeper')]);
    expect(await getDeputies()).toEqual({ dana: ['omar'], rosa: ['ines'] });
  });
  it('reads what was stored before, and a change wins over it', async () => {
    mem.set('declIndex', ['old']);
    mem.set('deputies', { dana: ['omar'], rosa: ['ines'] });
    await setKeepers(['keeper']);
    await call('setDeputy', { person: 'dana', deputies: [] }, 'keeper');
    await saveDecls('new', [decl('new')]);
    expect((await allAccountIds()).sort()).toEqual(['new', 'old']);
    expect(await getDeputies()).toEqual({ rosa: ['ines'] });
    await eraseAccount('ines');
    expect(await getDeputies()).toEqual({});
  });
});

describe('a person hands over: the same words whether their deputy is free or not', () => {
  const HANDED = 'Handed over. The person who decides is set by the register keeper.';
  async function run(deputyAlsoOut: boolean) {
    mem.clear(); props.clear(); comments.length = 0;
    await setKeepers(['keeper']);
    mem.set('deputies', { dana: ['omar'] });
    mem.set('decl:dana', [decl('dana')]);
    if (deputyAlsoOut) mem.set('decl:omar', [decl('omar')]);
    props.set('PG-1:stepout.counterparty', 'Acme');
    props.set('PG-1:stepout.approvers', ['dana']);
    const before = await panelFor('PG-1', 'dana');
    const after = await handOver('PG-1', 'dana');
    const bystander = await panelFor('PG-1', 'rosa');
    return {
      words: { beforeLine: before.line, canHandOver: before.canHandOver, valid: before.valid, decides: before.decides, afterLine: after.line, comment: comments[0], bystander: bystander.line },
      approvers: props.get('PG-1:stepout.approvers'),
    };
  }
  it('says the same in both cases, and the item goes to the keeper when the deputy must also step out', async () => {
    const free = await run(false);
    const out = await run(true);
    expect(out.words).toEqual(free.words);
    expect(free.words.afterLine).toBe(HANDED);
    expect(free.approvers).toEqual(['omar']);
    expect(out.approvers).toEqual(['keeper']);
  });
  it('before the hand over the panel gives the own reason and names no one', async () => {
    const r = await run(false);
    expect(r.words.beforeLine).toMatch(/^You must step out\. .*40% share in Acme/);
    expect(r.words.beforeLine).toContain('Hand over: keeper will name who decides instead.');
    expect(r.words.beforeLine).not.toContain('omar');
    expect(r.words.decides).toEqual([]);
  });
  it('with no keeper set, nobody can hand over, whatever the deputy declared', async () => {
    for (const alsoOut of [false, true]) {
      mem.clear(); props.clear();
      mem.set('deputies', { dana: ['omar'] });
      mem.set('decl:dana', [decl('dana')]);
      if (alsoOut) mem.set('decl:omar', [decl('omar')]);
      props.set('PG-1:stepout.counterparty', 'Acme');
      props.set('PG-1:stepout.approvers', ['dana']);
      await expect(handOver('PG-1', 'dana')).rejects.toThrow('No keeper is set');
    }
  });
});
