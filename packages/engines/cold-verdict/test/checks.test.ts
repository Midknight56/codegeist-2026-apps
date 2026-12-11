import { describe, it, expect } from 'vitest';
import { checkNote, checkColumnMapping, checkProfileProposal, decideHold, judge, readLogger, type ReadResult } from '../src/index';
import { series, flat, sampleProfile, csvText } from './helpers';

const read = (temps: number[]): ReadResult => {
  const r = readLogger(csvText(series(temps)));
  if (!r.ok) throw new Error(r.reason);
  return r;
};
const holdCase = () => {
  const profile = sampleProfile();
  const j = judge({ read: read([5, ...flat(11, 51), 5]), profile, ledgerBefore: { b1: 50 } });
  return { profile, j };
};

describe('save_note checks', () => {
  it('accepts a note whose numbers and verdict word come from the code', () => {
    const { profile, j } = holdCase();
    expect(checkNote('Lot is at 76 of 72 allowed hours. Verdict: hold.', j, profile).ok).toBe(true);
  });
  it('refuses a number that is not in the result', () => {
    const { profile, j } = holdCase();
    const r = checkNote('Used 74 of 72 hours. Hold.', j, profile);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reasons.join(' ')).toMatch(/74/);
  });
  it('refuses a verdict word that differs from the code', () => {
    const { profile, j } = holdCase();
    const r = checkNote('Within limits, release.', j, profile);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reasons.join(' ')).toMatch(/release/);
  });
  it('refuses a claim of "within limits" when the verdict is not release', () => {
    const { profile, j } = holdCase();
    expect(checkNote('The lot is within its allowance. Hold.', j, profile).ok).toBe(false);
  });
  it('refuses a rule or source the profile does not hold', () => {
    const { profile, j } = holdCase();
    const r = checkNote('Hold, per letter SL-9999.', j, profile);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reasons.join(' ')).toMatch(/SL-9999/);
    expect(checkNote('Hold, per letter SL-0417.', j, profile).ok).toBe(true);
  });
  it('refuses a note on a lot that was released when it says hold, and the other way round', () => {
    const profile = sampleProfile();
    const j = judge({ read: read(flat(5, 5)), profile });
    expect(j.verdict.verdict).toBe('release');
    expect(checkNote('Hold this lot.', j, profile).ok).toBe(false);
  });
});

describe('propose_columns check', () => {
  const text = ['A,B,C', '2026-03-01,08:00,5.0', '2026-03-01,08:30,5.5'].join('\n');
  it('accepts columns that give rising times and real temperatures', () => {
    expect(checkColumnMapping(text, { date: 0, time: 1, temperature: 2 }, 'C')).toBeNull();
  });
  it('refuses columns that do not give rising times', () => {
    const bad = ['A,B,C', '2026-03-01,08:00,5.0', '2026-03-01,07:00,5.5', '2026-03-01,09:00,5.0'].join('\n');
    expect(checkColumnMapping(bad, { date: 0, time: 1, temperature: 2 }, 'C')).toMatch(/do not give rising times/);
  });
  it('refuses a temperature column with values outside -100 to 100', () => {
    const bad = ['A,B,C', '2026-03-01,08:00,500', '2026-03-01,08:30,600'].join('\n');
    expect(checkColumnMapping(bad, { date: 0, time: 1, temperature: 2 }, 'C')).not.toBeNull();
  });
});

describe('propose_profile check', () => {
  const base = {
    product: 'P', kind: 'fridge' as const, labelRange: { min: 2, max: 8 }, source: 'Letter SL-1',
    bands: [{ name: 'above 8 and up to 15 degrees', lo: 8, hi: 15, hours: 72 }],
  };
  it('accepts a profile with hours and a source', () => {
    expect(checkProfileProposal(base)).toEqual({ ok: true });
  });
  it('refuses a band with no hours and not marked not allowed', () => {
    const r = checkProfileProposal({ ...base, bands: [{ name: 'x', lo: 8, hi: 15, hours: null }] });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reasons.join(' ')).toMatch(/hours/);
  });
  it('refuses a profile with no source', () => {
    const r = checkProfileProposal({ ...base, source: '  ' });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reasons.join(' ')).toMatch(/source/);
  });
  it('refuses a range that is the wrong way round', () => {
    expect(checkProfileProposal({ ...base, labelRange: { min: 8, max: 2 } }).ok).toBe(false);
  });
});

describe('a hold needs a named person', () => {
  const hold = { id: 'H1', ticket: 'T3', lot: 'L-2291', status: 'waiting' as const };
  const people = ['Quality lead'];
  it('releases or rejects with a written reason by a named quality person', () => {
    const r = decideHold(hold, { by: 'Quality lead', decision: 'release', reason: 'Maker confirmed in writing that 80 hours are fine.' }, people);
    expect(r).toMatchObject({ ok: true, hold: { status: 'released', decidedBy: 'Quality lead' } });
  });
  it('refuses an empty reason, an unnamed person and a person not on the list', () => {
    expect(decideHold(hold, { by: 'Quality lead', decision: 'release', reason: '  ' }, people).ok).toBe(false);
    expect(decideHold(hold, { by: '', decision: 'reject', reason: 'x' }, people).ok).toBe(false);
    expect(decideHold(hold, { by: 'Someone', decision: 'reject', reason: 'x' }, people).ok).toBe(false);
  });
  it('does not decide twice', () => {
    const first = decideHold(hold, { by: 'Quality lead', decision: 'reject', reason: 'Not safe.' }, people);
    if (!first.ok) throw new Error('first');
    expect(decideHold(first.hold, { by: 'Quality lead', decision: 'release', reason: 'Changed mind.' }, people).ok).toBe(false);
  });
});
