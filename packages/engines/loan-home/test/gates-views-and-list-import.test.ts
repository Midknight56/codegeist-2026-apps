// Gates that need objects, several views of an object, a list import, mark editing, a conservator's answer,
// fairer summary checks and a packet with pictures.
import { describe, it, expect } from 'vitest';
import {
  addView, answerConservator, buildSample, checkSummary, editMark, gateNeeds, importObjects, newLoan, packetHtml, setPhoto, storedPictureIds, viewsOf,
  type Loan,
} from '../src/index';

const s = buildSample();
const sample = () => buildSample().loan;
const seven = (l: Loan) => l.objects.find((o) => o.number === 'HM-007')!;

describe('a loan with nothing on it goes nowhere', () => {
  it('cannot be made ready to send', () => {
    expect(gateNeeds(newLoan('m', '2026-12-07'), 'ready', s.config, '2026-12-07')).toContain('At least one object');
  });
});

describe('an object can be photographed from more than one side', () => {
  it('adds a view with its own pair of pictures, and takes a photo for it', () => {
    const l = addView(sample(), 'HM-007', 'Back');
    expect(viewsOf(seven(l))).toEqual(['Front', 'Back']);
    const set = setPhoto(l, 'HM-007', 'departure', { id: 'up-back1', width: 10, height: 10 }, 'Back');
    expect(set.ok && storedPictureIds(set.loan)).toContain('up-back1');
    expect(set.ok && seven(set.loan).pictures.filter((p) => p.view === 'Back').length).toBe(2);
  });
  it('adds no view twice and none without a name', () => {
    expect(viewsOf(seven(addView(addView(sample(), 'HM-007', 'Back'), 'HM-007', ' back ')))).toEqual(['Front', 'Back']);
    expect(viewsOf(seven(addView(sample(), 'HM-007', ' ')))).toEqual(['Front']);
  });
});

describe('objects come in from a list', () => {
  it('reads the columns by their names, in any order, and skips what is there already', () => {
    const r = importObjects(newLoan('m', '2026-12-07'), 'Description,Number,Height,Crate,Value\n"Jug, pewter",A-1,200,C-1,900\nBowl,A-2,,,\n,A-3,1,,\nAgain,A-1,,,');
    expect(r.added).toBe(2);
    expect(r.loan.objects[0]).toMatchObject({ number: 'A-1', description: 'Jug, pewter', crate: 'C-1', value: 900, sizeMm: { h: 200, w: 0, d: 0 } });
    expect(r.problems.length).toBe(2);
  });
  it('says what it needs', () => {
    expect(importObjects(newLoan('m', '2026-12-07'), 'a,b\n1,2').problems[0]).toMatch(/Number and Description/);
  });
});

describe('marks can be put right until they are decided on', () => {
  it('edits a mark nobody has looked at on return', () => {
    const l = editMark(sample(), 'HM-007', 'HM-007-m3', { note: 'a bubble', sizeMm: 3, kind: 'other' });
    expect(seven(l).marks[2]).toMatchObject({ note: 'a bubble', sizeMm: 3 });
    expect(seven(editMark(sample(), 'HM-007', 'HM-007-m1', { note: 'x' })).marks[0].note).not.toBe('x');
  });
});

describe('a conservator answers', () => {
  const waiting = (): Loan => {
    const l = sample();
    seven(l).returnCheck!.newMarks[0].decision = 'ask-conservator';
    return l;
  };
  it('and the answer decides the mark, with the words kept', () => {
    const out = seven(answerConservator(waiting(), 'HM-007', 'HM-007-n1', 'missed-at-departure', 'Old damage.', 'Priya', '2026-12-07'));
    expect(out.returnCheck!.newMarks[0]).toMatchObject({ decision: 'missed-at-departure', answer: 'Old damage.', decidedBy: 'Priya' });
  });
  it('only where one was asked, and with words', () => {
    expect(answerConservator(sample(), 'HM-007', 'HM-007-n1', 'happened-on-loan', 'x', 'P', '2026-12-07')).toEqual(sample());
    expect(answerConservator(waiting(), 'HM-007', 'HM-007-n1', 'happened-on-loan', ' ', 'P', '2026-12-07')).toEqual(waiting());
  });
});

describe('the summary check', () => {
  const ok = (text: string) => checkSummary(text, sample()).ok;
  it('counts objects with new marks or changes', () => {
    expect(ok('2 objects had new marks.')).toBe(true);
    expect(ok('1 object had a changed mark.')).toBe(true);
    expect(ok('5 objects had new marks.')).toBe(false);
  });
  it('is not fooled by other words for no damage', () => {
    for (const text of ['All objects arrived intact.', 'There is zero new damage.', 'Everything came back unharmed.']) expect(ok(text), text).toBe(false);
  });
});

describe('the packet with its pictures is one file', () => {
  it('holds the words, both pictures of each harmed object and its marks, and no script', () => {
    const photos = Object.fromEntries(['hm003-d', 'hm003-r', 'hm007-d', 'hm007-r'].map((k) => [`up-sample-${k}`, 'data:image/jpeg;base64,AAAA']));
    const html = packetHtml(sample(), photos);
    expect(html).toContain('Return packet. L-2026-014');
    expect(html).toContain('HM-007');
    expect((html.match(/<img/g) ?? []).length).toBe(4);
    expect(html).toContain('N1');
    expect(html).not.toMatch(/<script/i);
  });
  it('writes a person\'s words as words', () => {
    const l = sample();
    l.borrower = '<img src=x onerror=1>';
    expect(packetHtml(l, {})).not.toContain('<img src=x');
  });
});
