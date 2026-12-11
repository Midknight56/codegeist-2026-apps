// A claim to have finished, numbers inside names and a figure of one's own.
import { describe, expect, it } from 'vitest';
import { checkSection, checkSentence, sampleYear } from '../src/index';

const sam = sampleYear();
const work = sam.template.find((s) => s.type === 'work')!;
const touchedOnly = sam.ledger.items.find((i) => i.kinds.includes('touched') && !i.kinds.includes('finished') && /^SAM-/.test(i.id))!;
const finished = sam.ledger.items.find((i) => i.kinds.includes('finished'))!;
const why = (s: string) => checkSentence(s, work, sam.ledger);

describe('a claim to have finished work needs work you finished', () => {
  it('is refused for an item you only touched', () => {
    expect(why(`I finished the billing export [${touchedOnly.id}].`)).toBe(`${touchedOnly.id} is not work you finished`);
    expect(why(`I delivered the billing export [${touchedOnly.id}].`)).toBe(`${touchedOnly.id} is not work you finished`);
  });
  it('passes for your own finished item, and for help you really gave', () => {
    expect(why(`I finished the billing export [${finished.id}].`)).toBeNull();
    expect(why(`I helped finish the billing export [${touchedOnly.id}].`)).toBeNull();
    expect(checkSection(sam.draft.sections.achievements, work, sam.ledger).failures).toEqual([]);
  });
});

describe('numbers that are part of a name are not counts', () => {
  it.each(['I fixed the HTTP 500 on sign in', 'I moved the service to Node 24', 'I shipped version 2.1 of the export', 'I closed out Sprint 14 work'])('%s', (s) => {
    expect(why(`${s} [${finished.id}].`)).toBeNull();
  });
});

describe('a figure of your own is allowed only when it says so', () => {
  it('is refused unmarked and passes marked as yours', () => {
    expect(why(`I cut load time by 35% [${finished.id}].`)).toBe('The number 35% is not a count in your ledger');
    expect(why(`I cut load time by 35% (my figure) [${finished.id}].`)).toBeNull();
    expect(why(`I saved the team $12,000 (my figure) [${finished.id}].`)).toBeNull();
  });
  it('never lets a count of your own work be your own figure', () => {
    expect(why(`I finished 900 tickets (my figure) [${finished.id}].`)).toBe('The number 900 is not a count in your ledger');
  });
});
