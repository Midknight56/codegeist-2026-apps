// A trading name that begins with another word ("HCA Christie" for "The Christie Clinic (HCA)"): the words of the shorter name are all in the
// longer name, in another order. It raises a question for the keeper and never decides a match.
import { describe, expect, it } from 'vitest';
import { looksLike, sameName } from '../src';

describe('the shorter name is all in the longer name, in another order', () => {
  it.each([
    ['HCA Christie', 'THE CHRISTIE CLINIC (HCA)'],
    ['Spire Cambridge', 'Spire Lea Cambridge Hospital'],
    ['Marlow Finch', 'Finch and Marlow Partners'],
  ])('%s and %s may be one firm', (a, b) => {
    expect(looksLike(a, b)).toBe(true);
    expect(looksLike(b, a)).toBe(true);
    expect(sameName(a, b)).toBe(false);
  });
  it.each([
    ['Grant Thornton', 'Thornton Lodge Surgery'],
    ['Leeds Teaching Hospital', 'Bradford Teaching Hospital'],
    ['NHS Foundation Trust', 'Foundation Hospital Trust NHS Group'],
    ['Christie Private Clinic', 'THE CHRISTIE CLINIC (HCA)'],
  ])('%s and %s are not alike', (a, b) => {
    expect(looksLike(a, b)).toBe(false);
  });
  it('in another order, more than three extra words is not alike', () => {
    expect(looksLike('Cross Hale', 'Hale Cross Park Medical Surgery Group Practice')).toBe(false);
  });
});
