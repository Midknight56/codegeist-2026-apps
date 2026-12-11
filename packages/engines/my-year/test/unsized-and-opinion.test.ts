// Work with no size, opinion sections and how a finish claim is worded.
import { describe, expect, it } from 'vitest';
import { checkSection, forgottenWork, ledgerRows, sampleYear, type Ledger, type Section } from '../src';
import { withGraph } from './with-graph';

const sam = withGraph(sampleYear());
const work: Section = sam.template.find((s) => s.type === 'work')!;
const opinion: Section = sam.template.find((s) => s.type === 'reflection')!;
const why = (text: string, section: Section = work, ledger: Ledger = sam.ledger) => checkSection(text, section, ledger).failures[0]?.reason ?? null;
const finishedKey = sam.ledger.items.find((i) => i.kinds.includes('finished') && i.source === 'jira')!.id;

describe('work with no size is still listed', () => {
  const noSize: Ledger = { ...sam.ledger, items: sam.ledger.items.map((i) => ({ ...i, size: 0, sizeKnown: false })) };
  const finished = noSize.items.filter((i) => i.kinds.includes('finished'));
  it('lists the finished work, oldest first, and says why', () => {
    const f = forgottenWork(noSize, new Set());
    expect(f.bySize).toBe(false);
    expect(f.largest.length).toBe(Math.min(10, finished.length));
    expect(f.largest[0].item.date <= f.largest[1].item.date).toBe(true);
    expect(f.line).toBe('Your draft names none of your work yet. No size is known, so the oldest come first.');
  });
  it('three items with no size, as in a new project', () => {
    const three: Ledger = { ...noSize, items: finished.slice(0, 3) };
    expect(forgottenWork(three, new Set()).line).toBe('Your draft names none of your work yet. No size is known, so the oldest come first.');
    expect(forgottenWork(three, new Set([three.items[0].id])).line).toBe('Your draft leaves out 2 of the 3 things you finished. No size is known, so the oldest come first.');
    expect(forgottenWork(three, new Set(three.items.map((i) => i.id))).line).toBe('Your draft names all of your 3 finished things.');
  });
  it('with sizes, the largest come first as before', () => {
    expect(forgottenWork(sam.ledger, new Set()).bySize).toBe(true);
  });
  it('lists the pages the draft does not name', () => {
    const pages = sam.ledger.items.filter((i) => i.kinds.includes('page-written'));
    const f = forgottenWork(sam.ledger, new Set([pages[0].id]));
    expect(f.pagesMissing.map((p) => p.id)).not.toContain(pages[0].id);
    expect(f.pagesMissing.length).toBe(Math.min(5, pages.length - 1));
  });
});

describe('an opinion section may name a year, a quarter or a version', () => {
  it.each([
    'In 2027 I want to lead a project.',
    'I want to ship version 2.1 in Q3.',
    'By 3 March 2027 I want to know the billing code.',
    'In FY27 I would like more time for reviews.',
  ])('passes: %s', (text) => expect(why(text, opinion)).toBeNull());
  it.each([
    'I closed 2026 tickets.',
    'I want to grow sign ups by 40%.',
    'I gave 12 reviews.',
    'I saved the firm 50,000 dollars.',
  ])('still refuses: %s', (text) => expect(why(text, opinion)).toBe('A reflection section may not name a count'));
});

describe('a finish claim needs finished work, however it is worded', () => {
  const unfinished = sam.ledger.items.find((i) => i.source === 'jira' && !i.kinds.includes('finished'))!;
  const team = sam.ledger.items.find((i) => i.kinds.includes('team'))!;
  const page = sam.ledger.items.find((i) => i.kinds.includes('page-written'))!;
  const mark = `[page ${page.id.slice(5)}]`;
  it('a bullet with no "I"', () => {
    expect(why(`- Delivered the billing export [${unfinished.id}]`)).toBe(`${unfinished.id} is not work you finished`);
    expect(why(`- Delivered the billing export [${finishedKey}]`)).toBeNull();
  });
  it('a team or a graph row proves nothing finished', () => {
    expect(why(`I delivered the migration [${team.id}].`)).toBe('No work you finished is marked');
  });
  it('a page proves a page was written, not that other work was finished', () => {
    expect(why(`I completed the onboarding guide ${mark}.`)).toBeNull();
    expect(why(`I delivered the migration ${mark}.`)).toBe('No work you finished is marked');
  });
});

describe('"(my figure)" covers one number', () => {
  it('the number before it, and no other', () => {
    expect(why(`I cut the cost by 35% (my figure) [${finishedKey}].`)).toBeNull();
    expect(why(`I saved 90 hours and cut the cost by 35% (my figure) [${finishedKey}].`)).toBe('The number 90 is not a count in your ledger');
    expect(why(`I cut 40% (my figure) of the cost and raised sales 60% [${finishedKey}].`)).toBe('The number 60% is not a count in your ledger');
  });
});

describe('a size in points is not a number of days', () => {
  it('"N days" is refused when sizes are story points', () => {
    const item = sam.ledger.items.find((i) => i.id === finishedKey)!;
    expect(why(`It took ${item.size} days [${finishedKey}].`)).toBeNull();
    expect(why(`It took ${item.size} days [${finishedKey}].`, work, { ...sam.ledger, sizeMode: 'points' })).toBe(`The number ${item.size} is not a count in your ledger`);
  });
});

describe('a long ledger can be read to the end', () => {
  const rows = (order?: 'oldest' | 'newest' | 'largest', offset = 0) => {
    const r = ledgerRows(sam.ledger, sam.ledger.person, 'all', 60, offset, order);
    if (!r.ok) throw new Error('no rows');
    return r;
  };
  it('takes an offset', () => {
    expect(rows('oldest', 60).rows[0].id).not.toBe(rows('oldest', 0).rows[0].id);
    expect(rows('oldest', rows().total - 1).rows.length).toBe(1);
  });
  it('takes an order', () => {
    expect(rows('newest').rows[0].date >= rows('newest').rows[59].date).toBe(true);
    expect(rows('largest').rows[0].size >= rows('largest').rows[59].size).toBe(true);
  });
});
