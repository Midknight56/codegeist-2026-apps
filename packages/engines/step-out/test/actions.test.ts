// The pure rules behind Step Out's actions (plan 06 section 7): the caller only, the keeper only, and the refusals.
import { describe, expect, it } from 'vitest';
import { DEFAULT_RULES, mustIStepOut, validateSameName, type Declaration } from '../src/index';

const D = (over: Partial<Declaration> = {}): Declaration => ({ id: 'd1', person: 'dana', counterparty: 'Northwind', otherNames: [], kind: 'ownership', share: 12, since: '2026-03-03', ...over });

describe('must_i_step_out answers about the caller only', () => {
  it('says yes with the sentence, for a firm the caller declared', () => {
    const r = mustIStepOut('dana', 'Northwind Ltd.', [D()], '2026-06-01', DEFAULT_RULES);
    expect(r).toEqual({ mustStepOut: true, because: 'You declared a 12% share in Northwind on 3 Mar 2026.', noted: false });
  });
  it('says no for another firm, and does not look at anyone else\'s declarations', () => {
    expect(mustIStepOut('dana', 'Acme', [D()], '2026-06-01', DEFAULT_RULES).mustStepOut).toBe(false);
    const others = [D({ person: 'omar' })];
    expect(mustIStepOut('dana', 'Northwind', others, '2026-06-01', DEFAULT_RULES)).toEqual({ mustStepOut: false, noted: false });
  });
  it('says noted, not blocking, for a declaration the keeper marked', () => {
    const noted = D({ noted: { reason: 'The shares are held in a blind trust', by: 'priya', at: '2026-03-10' } });
    expect(mustIStepOut('dana', 'Northwind', [noted], '2026-06-01', DEFAULT_RULES)).toEqual({ mustStepOut: false, noted: true });
  });
  it('says no for an empty name', () => {
    expect(mustIStepOut('dana', 'Ltd.', [D()], '2026-06-01', DEFAULT_RULES).mustStepOut).toBe(false);
  });
});

describe('propose_same_name refuses anyone but the keeper, and a pair that makes no sense', () => {
  it('accepts two different names for a keeper', () => {
    expect(validateSameName('Harbour Catering', 'Harbor Catering Inc.', 'priya', ['priya'])).toEqual({ ok: true });
  });
  it('refuses a caller who is not the keeper', () => {
    const r = validateSameName('A Co', 'B Co', 'rosa', ['priya']);
    expect(r).toEqual({ ok: false, reasons: ['Only the keeper may propose that two names are one firm'] });
  });
  it('refuses an empty name, two names that are already the same, and a very long name', () => {
    expect(validateSameName('', 'B Co', 'priya', ['priya']).ok).toBe(false);
    expect(validateSameName('Ltd.', 'B Co', 'priya', ['priya']).ok).toBe(false);
    const same = validateSameName('Northwind Ltd', 'northwind', 'priya', ['priya']);
    expect(same.ok).toBe(false);
    expect(!same.ok && same.reasons).toEqual(['These two names are already the same after cleaning']);
    expect(validateSameName('x'.repeat(201), 'B Co', 'priya', ['priya']).ok).toBe(false);
  });
});
