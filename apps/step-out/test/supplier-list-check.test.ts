// "Check a supplier list": the keeper pastes suppliers and learns which declared firms are on it. Only the keeper may ask, and the answer holds
// firm names and counts, never an account id or a person.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';

const { mem } = vi.hoisted(() => ({ mem: new Map<string, unknown>() }));
vi.mock('@forge/kvs', async () => (await import('./fake-kvs')).fakeKvs(mem));
vi.mock('../src/jira', async (orig) => {
  const real = await orig<typeof import('../src/jira')>();
  return { ...real, jira: async () => ({ ok: true, status: 200, json: async () => ({}) }) };
});
import { handler } from '../src/resolvers';

const call = (functionKey: string, payload: object = {}, accountId = 'priya') => handler({ call: { functionKey, payload }, context: {} } as any, { principal: { accountId } } as any);
const decl = (person: string, counterparty: string, extra: object = {}) => ({ id: `d-${person}`, person, counterparty, otherNames: [], kind: 'ownership', share: 12, since: '2026-03-03', ...extra });

beforeEach(() => {
  mem.clear();
  mem.set('keepers', ['priya']);
  mem.set('decl:dana', [decl('dana', 'Northwind Traders Ltd')]);
  mem.set('decl:omar', [decl('omar', 'Acme Cleaning')]);
  mem.set('declidx:dana', true);
  mem.set('declidx:omar', true);
});

describe('check a supplier list', () => {
  it('refuses a person who is not the keeper, on the server', async () => {
    await expect(call('checkSupplierList', { text: 'Northwind Traders' }, 'snoop')).rejects.toThrow('Only the keeper');
  });
  it('tells the keeper how many suppliers were read, and which declared firms are on the list', async () => {
    const out: any = await call('checkSupplierList', { text: 'Date,Supplier Name,Total\n1/1/2026,Northwind Traders,10\n2/1/2026,Other Co,20\n3/1/2026,Acme Cleaning Services,5' });
    expect(out.suppliersRead).toBe(3);
    expect(out.exact).toEqual([{ firm: 'Northwind Traders Ltd', supplier: 'Northwind Traders' }]);
    expect(out.near).toEqual([{ firm: 'Acme Cleaning', supplier: 'Acme Cleaning Services' }]);
    expect(out.exactPeople).toBe(1);
    expect(out.line).toBe('3 suppliers read. 1 is a firm someone declared (the same name). 1 more has a close name.');
  });
  it('never returns an account id or the name of a person', async () => {
    const out = JSON.stringify(await call('checkSupplierList', { text: 'Northwind Traders\nAcme Cleaning' }));
    expect(out).not.toMatch(/dana|omar|priya|d-dana|d-omar/);
  });
  it('writes nothing', async () => {
    const before = JSON.stringify([...mem]);
    await call('checkSupplierList', { text: 'Northwind Traders' });
    expect(JSON.stringify([...mem])).toBe(before);
  });
  it('says plainly when the list is empty or too long', async () => {
    expect(((await call('checkSupplierList', { text: '  ' })) as any).line).toBe('Paste a list of suppliers first.');
    const big = Array.from({ length: 5100 }, (_, i) => `Firm ${i}`).join('\n');
    expect(((await call('checkSupplierList', { text: big })) as any).line).toMatch(/first 5,000/);
  });
});

describe('the Register screen has the check for the keeper', () => {
  const page = readFileSync(new URL('../static/ui/src/Page.tsx', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  it('calls it from the keeper register screen only', () => {
    const comp = page.slice(page.indexOf('function SupplierListCheck'), page.indexOf('function LiveRegister'));
    expect(comp).toContain("invoke('checkSupplierList'");
    expect(comp).toContain('Check a supplier list');
    const live = page.slice(page.indexOf('function LiveRegister'), page.indexOf('function LiveRegister') + 4500);
    expect(live).toContain('<SupplierListCheck');
    expect(page).toContain("['register', 'Register']");
  });
});

describe('one row for each firm, however many people declared it', () => {
  it('two people, one firm: one row, one firm in the line', async () => {
    mem.set('decl:omar', [decl('omar', 'Northwind Traders Limited')]);
    const out: any = await call('checkSupplierList', { text: 'Northwind Traders' });
    expect(out.exact).toHaveLength(1);
    expect(out.exact[0].supplier).toBe('Northwind Traders');
    expect(out.exactPeople).toBe(2);
    expect(out.line).toContain('1 is a firm someone declared');
  });
});
