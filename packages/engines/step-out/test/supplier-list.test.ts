// A keeper pastes a list of suppliers (one name a line, or a table of payments with a supplier column). The check says which declared
// firms are on it: exact (the same name after case, punctuation and endings, or an accepted other name) and close (only a question).
import { describe, expect, it } from 'vitest';
import { DEFAULT_RULES, checkSupplierList, supplierNames, type Declaration } from '../src';

const d = (id: string, counterparty: string, extra: Partial<Declaration> = {}): Declaration => ({ id, person: `p-${id}`, counterparty, otherNames: [], kind: 'ownership', share: 12, since: '2026-03-03', ...extra });
const decls = [d('1', 'Northwind Traders Ltd'), d('2', 'Acme Cleaning'), d('3', 'Old Firm Ltd', { until: '2025-01-01' }), d('4', 'Brightside Catering', { otherNames: ['Brightside Events'] })];
const day = '2026-12-09';

describe('reading the list', () => {
  it('takes one name a line, and drops blanks and repeats', () => {
    expect(supplierNames('Northwind Traders\n\n  Acme Cleaning \nNorthwind Traders')).toEqual({ names: ['Northwind Traders', 'Acme Cleaning'], cut: false });
  });
  it('takes the supplier column of a table that has a header', () => {
    const csv = 'Date,Expense Type,Supplier Name,Total\n01/01/2026,Hire,"Northwind Traders, Ltd","1,000"\n02/01/2026,Hire,Acme Cleaning,500';
    expect(supplierNames(csv).names).toEqual(['Northwind Traders, Ltd', 'Acme Cleaning']);
  });
  it('stops at 5,000 names and says it did', () => {
    const r = supplierNames(Array.from({ length: 5200 }, (_, i) => `Firm ${i}`).join('\n'));
    expect(r.names.length).toBe(5000);
    expect(r.cut).toBe(true);
  });
  it('drops a name longer than 200 characters', () => {
    expect(supplierNames('x'.repeat(201)).names).toEqual([]);
  });
});

describe('the check', () => {
  it('finds a declared firm by exact name, with its endings set aside', () => {
    const r = checkSupplierList(['NORTHWIND TRADERS LIMITED', 'Nobody Ltd'], decls, day, DEFAULT_RULES);
    expect(r.exact.map((x) => x.declarationId)).toEqual(['1']);
    expect(r.suppliersRead).toBe(2);
  });
  it('uses an accepted other name', () => {
    expect(checkSupplierList(['Brightside Events'], decls, day, DEFAULT_RULES).exact.map((x) => x.declarationId)).toEqual(['4']);
  });
  it('does not count a declaration that has ended', () => {
    expect(checkSupplierList(['Old Firm Ltd'], decls, day, DEFAULT_RULES).exact).toEqual([]);
  });
  it('a close name is a question, never an exact match', () => {
    const r = checkSupplierList(['Northwind Traders Services'], decls, day, DEFAULT_RULES);
    expect(r.exact).toEqual([]);
    expect(r.near.map((x) => x.declarationId)).toEqual(['1']);
  });
  it('a name that is exact is not listed again as close', () => {
    const r = checkSupplierList(['Northwind Traders', 'Northwind Traders Services'], decls, day, DEFAULT_RULES);
    expect(r.exact.length).toBe(1);
    expect(r.near.every((x) => x.supplier !== 'Northwind Traders')).toBe(true);
  });
  it('counts firms and people, so a keeper sees how many are behind the lines', () => {
    const more = [...decls, d('5', 'Northwind Traders Ltd')];
    const r = checkSupplierList(['Northwind Traders'], more, day, DEFAULT_RULES);
    expect(r.exact.length).toBe(2);
    expect(r.exactFirms).toBe(1);
    expect(r.exactPeople).toBe(2);
  });
  it('nothing matches an empty list or an empty register', () => {
    expect(checkSupplierList([], decls, day, DEFAULT_RULES).exact).toEqual([]);
    expect(checkSupplierList(['Northwind Traders'], [], day, DEFAULT_RULES).exact).toEqual([]);
  });
});
