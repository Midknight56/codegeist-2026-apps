// A proved line turned into a stronger sentence with the person's own words, and the ledger rows grouped largest first.
import { describe, expect, it } from 'vitest';
import { checkSection, ledgerRows, sampleYear, splitSentences, strengthen } from '../src';

const sam = sampleYear();
const work = sam.template[0];
const me = sam.ledger.person;
const proved = splitSentences(sam.draft.sections.achievements)[0];

describe('say it stronger', () => {
  it('starts from a line that is proved', () => {
    expect(checkSection(proved, work, sam.ledger).ok).toBe(true);
  });
  it('adds the person\'s own words and marks them as theirs, in one sentence with the same proof mark', () => {
    const r = strengthen(proved, 'it cut the wait for a new customer', work, sam.ledger);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.sentence).toContain('(my words)');
    expect(r.sentence).toContain('it cut the wait for a new customer');
    const mark = proved.match(/\[[^\]]+\]/)![0];
    expect(r.sentence.split(mark).length - 1).toBe(1);
    expect(checkSection(r.sentence, work, sam.ledger).ok).toBe(true);
  });
  it('keeps the work and the words apart: the proved part is the line the ledger supports, unchanged', () => {
    const r = strengthen(proved, 'it cut the wait for a new customer', work, sam.ledger);
    expect(r.ok && r.sentence.startsWith(proved.replace(/[.!?]+$/, ''))).toBe(true);
  });
  it('refuses a base line the ledger does not support', () => {
    const r = strengthen('I gave 14 reviews [PG-1].', 'it was big', work, sam.ledger);
    expect(r).toEqual({ ok: false, reason: 'PG-1 is not in your ledger' });
  });
  it('refuses a base line with no proof mark', () => {
    const r = strengthen('I finished the work.', 'it was big', work, sam.ledger);
    expect(r.ok).toBe(false);
  });
  it('refuses empty words, a proof mark inside the words, and a second "(my words)"', () => {
    expect(strengthen(proved, '   ', work, sam.ledger).ok).toBe(false);
    expect(strengthen(proved, 'it also covered [PG-999]', work, sam.ledger).ok).toBe(false);
    expect(strengthen(proved, 'it was (my words) big', work, sam.ledger).ok).toBe(false);
  });
  it('refuses words that run to a second sentence or past 240 characters', () => {
    expect(strengthen(proved, 'it was big. It was also late.', work, sam.ledger).ok).toBe(false);
    expect(strengthen(proved, 'x'.repeat(241), work, sam.ledger).ok).toBe(false);
  });
  it('a number in the words must be marked as the person\'s own figure, or it is refused with the check\'s reason', () => {
    const bad = strengthen(proved, 'it cut the wait by 35%', work, sam.ledger);
    expect(bad.ok).toBe(false);
    if (!bad.ok) expect(bad.reason).toMatch(/my figure/);
    const good = strengthen(proved, 'it cut the wait by 35% (my figure)', work, sam.ledger);
    expect(good.ok).toBe(true);
  });
  it('never makes a claim of leading look proved: the words stay marked as the person\'s own', () => {
    const r = strengthen(proved, 'I led the team that did it', work, sam.ledger);
    expect(r.ok && r.sentence.endsWith('(my words).')).toBe(true);
  });
});

describe('ledger rows grouped for a draft', () => {
  it('largest first, with the five largest in one group and the rest by month', () => {
    const out = ledgerRows(sam.ledger, me, 'finished', 200, 0, 'largest');
    expect(out.ok).toBe(true);
    if (!out.ok) return;
    const groups = out.rows.map((r) => (r as any).group);
    expect(groups.slice(0, 5).every((g) => g === 'The 5 largest')).toBe(true);
    expect(groups.slice(5).every((g) => /^\d{4}-\d{2}$/.test(g))).toBe(true);
    const sizes = out.rows.map((r) => r.size);
    expect([...sizes].sort((a, b) => b - a)).toEqual(sizes);
  });
  it('gives no group for the other orders', () => {
    const out = ledgerRows(sam.ledger, me, 'finished', 10, 0, 'newest');
    expect(out.ok && (out.rows[0] as any).group).toBeUndefined();
  });
  it('a later page keeps the rank of the whole list, so the group of a row does not change', () => {
    const a = ledgerRows(sam.ledger, me, 'finished', 200, 0, 'largest');
    const b = ledgerRows(sam.ledger, me, 'finished', 3, 4, 'largest');
    expect(a.ok && b.ok).toBe(true);
    if (a.ok && b.ok) expect(b.rows.map((r: any) => r.group)).toEqual(a.rows.slice(4, 7).map((r: any) => r.group));
  });
});
