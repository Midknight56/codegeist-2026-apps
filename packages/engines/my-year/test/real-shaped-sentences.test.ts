// Sentences shaped like the ones real people wrote on their own work items (bench/real-sentences.ts, the first half only).
import { describe, expect, it } from 'vitest';
import { checkSection, sampleYear, splitSentences } from '../src';

const y = sampleYear();
const work = y.template.find((s) => s.id === 'achievements')!;
const run = (s: string) => checkSection(s, work, y.ledger);
const why = (s: string) => run(s).failures[0]?.reason ?? '';
const hint = (s: string) => run(s).hints?.[0]?.hint ?? '';

describe('a number that is part of a name is not a count', () => {
  it.each([
    'I raised PR #6716 for the supplier onboarding rewrite [SAM-101].',
    'I added KAFKA-18622 as a subtask of this one [SAM-101].',
    'I created OAK-11486 to track that [SAM-101].',
    'I updated the major-changes-in-solr-10.adoc document [SAM-101].',
    'I removed the region property from StandardS3EncryptionService [SAM-101].',
    'I checked the channel from trst_sirot_3344 being blocked [SAM-101].',
    'I applied the change to 4.0 -> trunk [SAM-101].',
    'I tested the upgrade to 3.0.0 [SAM-101].',
    'I tested the upgrade from 2.x [SAM-101].',
    'I merged the deprecation for 4.17 main branch [SAM-101].',
    'I merged your change, and the fix will be in 9.9.1 and 9.10 as well as 10.0 [SAM-101].',
    'I updated the heuristic check (added offsetReversed > 0 condition) [SAM-101].',
    'I also checked that the memory error occurred in the new merged vertex, Map 3 [SAM-101].',
    'I rebuilt the supplier forms on Python 3.11 [SAM-101].',
  ])('%s', (s) => expect(why(s)).toBe(''));

  it.each([
    ['I cut the cost by 40% [SAM-101].', '40%'],
    ['I increased the disk to 160GB [SAM-101].', '160'],
    ['I saved the team $12000 [SAM-101].', '12000'],
    ['I saved the team USD500000 [SAM-101].', '500000'],
    ['I ran it 4 times before the patch [SAM-101].', '4'],
    ['It now takes 3.25s on average [SAM-101].', '3.25'],
    ['I cut the cost by 2.5 million [SAM-101].', '2.5 million'],
    ['I cut the cost by 2.5 percent [SAM-101].', '2.5 percent'],
    ['I saved Anna 5 hours [SAM-101].', '5'],
    ['I got up to 1000 clean seeds [SAM-101].', '1000'],
  ])('a figure the record cannot show is still refused: %s', (s, n) => {
    expect(why(s)).toContain(`The number ${n}`);
  });

  it('a refused figure with nothing to count says how to keep it', () => {
    expect(why('I ran it 4 times before the patch [SAM-101].')).toBe('The number 4 is not a count in your ledger. If it is your own figure, write (my figure) after it');
    expect(why('I ran it 4 (my figure) times before the patch [SAM-101].')).toBe('');
  });
  it('a count of your own work does not get that offer', () => {
    expect(why('I finished 900 tickets [SAM-101].')).toBe('The number 900 is not a count in your ledger');
  });
});

describe('work done on the way is not refused because the title does not name it', () => {
  it.each([
    'I created a q-test for it [SAM-101].',
    'I created a pull request with the fix [SAM-101].',
    'I created a ticket to track the follow up [SAM-101].',
  ])('%s', (s) => {
    expect(why(s)).toBe('');
    expect(hint(s)).toContain('not that you created it');
  });
  it('a thing nothing shows is still refused', () => {
    expect(why('I built the payment gateway [SAM-101].')).toContain('does not show that');
  });
});

describe('three answers for a sentence that passes', () => {
  it('Backed by your work: it says only what the work holds', () => {
    const r = run('I finished the supplier onboarding rewrite [SAM-101].');
    expect(r.hints ?? []).toEqual([]);
    expect(r.linked ?? []).toEqual([]);
  });
  it('Item checked: details the record cannot hold, and nothing that claims more', () => {
    for (const s of ['I attached a document about the problem to the supplier onboarding rewrite [SAM-101].', 'I have resolved the issue [SAM-101].', 'I fixed a bug in DisasterRecoveryManager [SAM-101].']) {
      const r = run(s);
      expect([s, r.ok, r.hints ?? []]).toEqual([s, true, []]);
      expect(r.linked).toEqual([s]);
    }
  });
  it('Needs a look: praise, an effect, or a claim to have made it', () => {
    expect(hint('I did an excellent job on the supplier onboarding rewrite [SAM-101].')).toBe('The work does not say "excellent". Check that it is yours to say');
    expect(hint('The supplier onboarding rewrite made sign up much faster for customers [SAM-101].')).toBe('The work does not say "much", "faster", "customers". Check that it is yours to say');
    expect(hint('I designed it [SAM-101].')).toContain('not that you designed it');
  });
  it('Needs a look: words that point at some other work', () => {
    expect(hint('I delivered the payment gateway migration [SAM-101].')).toContain('Check that it is the right mark');
  });
});

describe('a true count alone', () => {
  it('is proved: the number and what it counts are both checked', () => {
    const r = run(`I finished ${y.ledger.counts.finished} issues this year [SAM-101].`);
    expect([r.ok, r.hints ?? [], r.linked ?? []]).toEqual([true, [], []]);
  });
});

describe('an item whose title holds a number', () => {
  const l = { ...y.ledger, items: y.ledger.items.map((i) => (i.id === 'SAM-101' ? { ...i, title: 'move the supplier forms to Java 17 and stop 500 errors' } : i)) };
  const at = (s: string) => checkSection(s, work, l);
  it('can be quoted: the number is the work\'s own name', () => {
    expect(at('I finished the move of the supplier forms to Java 17 [SAM-101].').ok).toBe(true);
    expect(at('I stopped the 500 errors [SAM-101].').ok).toBe(true);
  });
  it('praise beside that number is still not shown as proved', () => {
    const r = at('I did a stellar job on the supplier forms for Java 17 [SAM-101].');
    expect(r.linked?.length ?? r.hints?.length ?? 0).toBe(1);
  });
  it('a count of work is still checked, even if the title holds the same number', () => {
    expect(at('I finished 500 tickets [SAM-101].').failures[0]?.reason).toBe('The number 500 is not a count in your ledger');
  });
});

describe('a name with a dot in it is not the end of a sentence', () => {
  it.each([
    'Add a config entry to make IPC.Client checkAsyncCall off by default',
    'Remove usage of sun.misc.Signal',
    'GroupKey.Builder should not create array for every row',
    'Document .NET API for cancel',
    'Camel JBang update list is broken java.lang.IndexOutOfBoundsException',
  ])('%s', (title) => {
    expect(splitSentences(`I finished ${title} [SAM-101].`)).toEqual([`I finished ${title} [SAM-101].`]);
  });
  it('a full stop with no space after it still ends a claim, so one claim cannot borrow the next one\'s mark', () => {
    expect(splitSentences('I led the billing rewrite.I fixed login [PG-1].')).toEqual(['I led the billing rewrite.', 'I fixed login [PG-1].']);
  });
});
