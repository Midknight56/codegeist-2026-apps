import { describe, expect, it } from 'vitest';
import { CouldNotRead } from '../src/couldnotread';

describe('CouldNotRead', () => {
  it('returns null from line() when empty', () => {
    const cnr = new CouldNotRead();
    expect(cnr.list()).toEqual([]);
    expect(cnr.line()).toBeNull();
  });

  it('formats added items into a single readable line', () => {
    const cnr = new CouldNotRead();
    cnr.add('goals', 'scope off');
    cnr.add('reviews', 'no data');

    expect(cnr.list()).toEqual([
      { source: 'goals', reason: 'scope off' },
      { source: 'reviews', reason: 'no data' },
    ]);
    expect(cnr.line()).toBe('Could not read: goals (scope off), reviews (no data).');
  });

  it('does not expose internal state and avoids exact duplicates', () => {
    const cnr = new CouldNotRead();
    cnr.add('goals', 'scope off');
    cnr.add('goals', 'scope off');

    const snapshot = cnr.list();
    snapshot.push({ source: 'mutated', reason: 'bad' });

    expect(cnr.list()).toEqual([{ source: 'goals', reason: 'scope off' }]);
  });
});
