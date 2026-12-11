// Behaviour held here: blame needs a share.
import { describe, expect, it } from 'vitest';
import { analyse, blameSentence, blame, buildTable, cellJql, cellSentence, checkNote, judge, verdictWords, type Ticket } from '../src';

const tk = (rows: string[], cols: string[], n: number): Ticket[] => Array.from({ length: n }, (_, i) => ({ key: `X-${rows[0]}-${cols[0]}-${i}`, rows, cols }));

describe('nothing is blamed that the test does not hold above its fair share', () => {
  const even = buildTable([...tk(['5.0'], ['crash'], 11), ...tk(['5.0'], ['other'], 89), ...tk(['5.1'], ['crash'], 20), ...tk(['5.1'], ['other'], 180)]);
  it('says no release is above its fair share, and marks none', () => {
    expect(blame(even, 'crash').byShare).toBeNull();
    expect(blameSentence(even, 'crash')).toBe('The count blames 5.1: 20 of the 31 crash tickets are in it. No release has more crash than its share.');
  });
  it('a kind seen only in one release still needs the test to say it is not chance', () => {
    const chance = judge({ a: 3, c: 297, b: 0, d: 60 });
    expect(chance).toMatchObject({ state: 'not_over', ratio: null });
    const cells = analyse(buildTable([...tk(['5.2'], ['loop'], 3), ...tk(['5.2'], ['other'], 297), ...tk(['5.1'], ['other'], 60)]));
    const c = cells.find((x) => x.row === '5.2' && x.col === 'loop')!;
    expect(verdictWords(c)).toBe('Seen only here (3 tickets). Not over: this could be chance.');
    expect(cellSentence(c)).toContain('Seen only in 5.2');
    expect(cellSentence(c)).not.toContain('Ratio');
  });
});

describe('the tickets behind a cell are found for any two fields', () => {
  it('builds the search from the fields the team chose', () => {
    expect(cellJql('AB', { kind: 'fixVersion' }, '5.2', { kind: 'label', prefix: 'kind-' }, 'login loop')).toBe('project = "AB" AND fixVersion = "5.2" AND labels = "kind-login-loop"');
    expect(cellJql('AB', { kind: 'component' }, 'Web "app"', { kind: 'priority' }, 'High')).toBe('project = "AB" AND component = "Web app" AND priority = "High"');
    expect(cellJql('AB', { kind: 'affectsVersion' }, '1.0', { kind: 'issueType' }, 'Bug')).toBe('project = "AB" AND affectedVersion = "1.0" AND issuetype = "Bug"');
    expect(cellJql('AB', { kind: 'custom', id: 'customfield_10042' }, 'EU', { kind: 'label', prefix: '' }, 'crash')).toBe('project = "AB" AND cf[10042] = "EU" AND labels = "crash"');
  });
});

describe('a note is judged by what it says about this release', () => {
  const cell = analyse(buildTable([...tk(['5.2'], ['loop'], 19), ...tk(['5.2'], ['other'], 45), ...tk(['5.1'], ['loop'], 20), ...tk(['5.1'], ['other'], 280)])).find((x) => x.row === '5.2' && x.col === 'loop')!;
  it('lets a note compare with another release', () => {
    expect(checkNote(cell, '5.1 is not worse, but 5.2 is worse.', ['5.1']).ok).toBe(true);
  });
  it('still refuses a note that clears this release', () => {
    expect(checkNote(cell, '5.2 is not worse.', ['5.1']).ok).toBe(false);
    expect(checkNote(cell, 'This is not worse.', ['5.1']).ok).toBe(false);
  });
  it('knows a clearing note whether it says over, above or below the share', () => {
    expect(checkNote(cell, '5.2 is below its fair share.', ['5.1']).ok).toBe(false);
    expect(checkNote(cell, '5.2 is within its share.', ['5.1']).ok).toBe(false);
    expect(checkNote(cell, '5.2 is not above its fair share.', ['5.1']).ok).toBe(false);
  });
  it('lets ordinary words through, and still wants numbers as digits', () => {
    expect(checkNote(cell, 'Users double click the button and loop.', []).ok).toBe(true);
    expect(checkNote(cell, 'The tickets doubled.', []).ok).toBe(false);
    expect(checkNote(cell, 'Double the usual.', []).ok).toBe(false);
  });
});
