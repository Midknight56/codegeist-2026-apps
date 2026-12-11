// The pure rules behind the three actions of plan 05 section 7: get_my_ledger, save_section, get_forgotten_work.
import { describe, expect, it } from 'vitest';
import { ledgerRows, saveSection, checkDraftText, DEFAULT_TEMPLATE, sampleYear } from '../src/index';

const s = sampleYear();
const me = s.ledger.person;

describe('get_my_ledger returns only the caller\'s own rows', () => {
  it('refuses a ledger that belongs to another person', () => {
    const r = ledgerRows(s.ledger, 'someone-else');
    expect(r).toEqual({ ok: false, reasons: ['That ledger belongs to another person'] });
  });
  it('returns the rows of one kind, or all, up to a limit', () => {
    const all = ledgerRows(s.ledger, me, 'all', 5);
    expect(all.ok && all.rows).toHaveLength(5);
    const pages = ledgerRows(s.ledger, me, 'page-written');
    expect(pages.ok && pages.rows.length).toBe(9);
    expect(pages.ok && pages.rows.every((x) => x.kinds.includes('page-written'))).toBe(true);
  });
  it('returns the counts of the whole ledger, not only of the rows shown', () => {
    const r = ledgerRows(s.ledger, me, 'finished', 3);
    expect(r.ok && r.total).toBe(143);
    expect(r.ok && r.rows).toHaveLength(3);
  });
});

describe('save_section refuses any sentence the check refuses, and leaves the draft as it was', () => {
  const draft = { sections: { achievements: 'Old text [SAM-101].' } };
  it('saves a text that passes', () => {
    const r = saveSection(draft, DEFAULT_TEMPLATE, 'achievements', 'I delivered the billing export rewrite [SAM-101].', s.ledger, me);
    expect(r.ok).toBe(true);
    expect(r.ok && r.draft.sections.achievements).toBe('I delivered the billing export rewrite [SAM-101].');
    expect(draft.sections.achievements).toBe('Old text [SAM-101].'); // the old draft object is not changed
  });
  it('refuses a sentence with no proof mark, a mark that is not the person\'s, and a number for the wrong noun', () => {
    for (const [text, why] of [
      ['I led the billing rewrite.', 'It has no proof mark'],
      ['I led the billing rewrite [PG-999].', 'PG-999 is not in your ledger'],
      ['I gave 14 reviews [SAM-101].', 'The number 14 is not a count in your ledger'],
    ] as const) {
      const r = saveSection(draft, DEFAULT_TEMPLATE, 'achievements', text, s.ledger, me);
      expect(r.ok, text).toBe(false);
      expect(!r.ok && r.reasons.join(' '), text).toContain(why);
      expect(!r.ok && r.draft).toBe(draft); // the same draft comes back, unchanged
    }
  });
  it('refuses when the ledger is not the caller\'s, and for an unknown section', () => {
    expect(saveSection(draft, DEFAULT_TEMPLATE, 'achievements', 'x [SAM-101].', s.ledger, 'someone-else').ok).toBe(false);
    const r = saveSection(draft, DEFAULT_TEMPLATE, 'nope', 'x [SAM-101].', s.ledger, me);
    expect(!r.ok && r.reasons).toEqual(['There is no section "nope" in your form']);
  });
  it('refuses a text that is empty or very long', () => {
    expect(saveSection(draft, DEFAULT_TEMPLATE, 'achievements', '   ', s.ledger, me).ok).toBe(false);
    expect(saveSection(draft, DEFAULT_TEMPLATE, 'achievements', 'x [SAM-101]. '.repeat(3000), s.ledger, me).ok).toBe(false);
  });
  it('a reflection section saves a sentence with no mark, but not a count', () => {
    expect(saveSection(draft, DEFAULT_TEMPLATE, 'strengths', 'I hand work over with clear notes.', s.ledger, me).ok).toBe(true);
    expect(saveSection(draft, DEFAULT_TEMPLATE, 'strengths', 'I did 20 things.', s.ledger, me).ok).toBe(false);
  });
});

describe('check_my_draft judges a text without saving it', () => {
  it('returns each refused sentence with its reason, and the sentences that pass', () => {
    const r = checkDraftText('I delivered the billing export rewrite [SAM-101]. I led it alone.', DEFAULT_TEMPLATE, 'achievements', s.ledger, me);
    expect(r.ok).toBe(false);
    expect(r.ok === false && r.failures).toEqual([{ sentence: 'I led it alone.', reason: 'It has no proof mark' }]);
    expect(r.passed).toBe(1);
  });
  it('uses the achievements section when none is named', () => {
    expect(checkDraftText('I delivered the billing export rewrite [SAM-101].', DEFAULT_TEMPLATE, undefined, s.ledger, me).ok).toBe(true);
  });
  it('refuses a ledger that is not the caller\'s', () => {
    const r = checkDraftText('x [SAM-101].', DEFAULT_TEMPLATE, undefined, s.ledger, 'someone-else');
    expect(r.ok).toBe(false);
    expect(r.ok === false && r.failures).toEqual([]);
    expect(r.ok === false && r.reasons).toEqual(['That ledger belongs to another person']);
  });
});
