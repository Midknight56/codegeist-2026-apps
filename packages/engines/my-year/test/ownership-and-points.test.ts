// A claim to have led needs work that was yours, story points and pull requests.
import { describe, expect, it } from 'vitest';
import { buildLedger, checkSection, draftMarks, parseTemplate, sampleYear, type Ledger, type Section } from '../src';

const sam = sampleYear();
const work: Section = sam.template.find((s) => s.type === 'work')!;
const why = (text: string, ledger: Ledger = sam.ledger) => checkSection(text, work, ledger).failures[0]?.reason ?? null;
const finished = sam.ledger.items.find((i) => i.kinds.includes('finished') && i.source === 'jira')!;
const only = sam.ledger.items.find((i) => i.source === 'jira' && !i.kinds.includes('finished') && !i.kinds.includes('given'))!;

describe('a claim to have led or built something needs work that was yours', () => {
  it.each(['led', 'built', 'architected', 'owned', 'launched', 'implemented', 'migrated', 'designed'])('I %s', (verb) => {
    expect(why(`I ${verb} the billing export [${only.id}].`)).toBe(`${only.id} is not work you finished or were given`);
    // The claim must also be seen in the work it cites. Leading is never seen there: only the person can say it.
    expect(why(`I ${verb} the ${finished.title} [${finished.id}].`)).toBe(verb === 'led' ? 'A work item cannot show that you led it. Say what you did with it, or add (my words) to show the claim is yours' : null);
  });
  it('helping to build it is not a claim to have built it', () => expect(why(`I helped build the billing export [${only.id}].`)).toBeNull());
});

describe('story points can be said when sizes are points', () => {
  const points: Ledger = { ...sam.ledger, sizeMode: 'points', items: sam.ledger.items.map((i) => (i.id === finished.id ? { ...i, size: 8, sizeKnown: true } : i)) };
  it('the points of the marked item pass', () => {
    expect(why(`It was 8 story points [${finished.id}].`, points)).toBeNull();
    expect(why(`It was 8 points [${finished.id}].`, points)).toBeNull();
    expect(why(`It was 13 points [${finished.id}].`, points)).toBe('The number 13 is not a count in your ledger');
  });
  it('points are refused when sizes are days', () => expect(why(`It was 8 story points [${finished.id}].`)).toBe('The number 8 is not a count in your ledger'));
});

describe('the graph counts pull requests, not reviews', () => {
  it('"N pull requests" passes, "N reviews" does not', () => {
    const n = sam.ledger.counts.reviews;
    expect(why(`I worked on ${n} pull requests [${finished.id}].`)).toBeNull();
    expect(why(`I gave ${n} reviews [${finished.id}].`)).toBe(`The number ${n} is not a count in your ledger`);
  });
});

describe('a goal set before the period still counts', () => {
  it('is kept, dated to the start of the period', () => {
    const l = buildLedger({
      person: 'p', period: { start: '2026-01-01', end: '2026-12-31' }, inProgressStatuses: [], doneStatuses: [], finished: [], given: [], reported: [], touched: [], histories: {}, commentDates: {}, worklogs: {}, pagesWritten: [], pagesImproved: [],
      graph: { reviews: [], goals: [{ id: 'graph:g1', title: 'Cut billing errors', date: '2024-03-01' }, { id: 'graph:g2', title: 'Next year', date: '2027-02-01' }], teams: [] },
    } as any);
    expect(l.items.map((i) => [i.id, i.date])).toEqual([['graph:g1', '2026-01-01']]);
  });
});

describe('a new form keeps what was written', () => {
  const first = parseTemplate('What did you ship?\nHow did you help? (reflection)');
  it('a question that stays keeps its id wherever it moves', () => {
    const next = parseTemplate('How did you help? (reflection)\nWhat did you ship?\nWhat next?', first);
    expect(next[0].id).toBe(first[1].id);
    expect(next[1].id).toBe(first[0].id);
  });
  it('a new question never takes the id of another, so no text lands under it', () => {
    const next = parseTemplate('What did you break?', first);
    expect(first.map((s) => s.id)).not.toContain(next[0].id);
    expect(next[0].id).toMatch(/^[a-z0-9-]{1,40}$/);
  });
  it('two equal questions get two ids', () => {
    const t = parseTemplate('Same?\nSame?');
    expect(new Set(t.map((s) => s.id)).size).toBe(2);
  });
});

describe('the sample draft reads like a person', () => {
  it('no two sentences of a section start the same way, and all pass', () => {
    for (const [id, text] of Object.entries(sam.draft.sections)) {
      const starts = text.split(/(?<=\.)\s+/).map((s) => s.split(' ').slice(0, 3).join(' '));
      expect(new Set(starts).size, id).toBe(starts.length);
      expect(checkSection(text, sam.template.find((s) => s.id === id)!, sam.ledger).failures, id).toEqual([]);
    }
    expect(draftMarks(sam.draft, sam.template, sam.ledger).size).toBe(12);
  });
});
