// A code such as G3 means nothing until the screen says which store the letter stands for.
import { describe, expect, it } from 'vitest';
import { codeLegend } from '../static/desk/src/model';

describe('the key to the rule codes', () => {
  it('names the letter of each store that is switched on', () => {
    expect(codeLegend(['apple', 'google'], (s) => ({ apple: 'Apple', google: 'Google' } as any)[s])).toBe('In a rule code, A is Apple and G is Google.');
  });
  it('reads well with one store and with three', () => {
    const name = (s: string) => s;
    expect(codeLegend(['amazon'], name)).toBe('In a rule code, Z is amazon.');
    expect(codeLegend(['apple', 'pc', 'itch'], name)).toBe('In a rule code, A is apple, PC is pc and I is itch.');
  });
  it('says nothing with no store', () => {
    expect(codeLegend([], (s) => s)).toBe('');
  });
});
