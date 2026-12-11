// Behaviour held here: the monthly fair use cap is 500 GB seconds, and only a variable set on a development install may raise it, never past 2,000.
import { describe, expect, it } from 'vitest';
import { fairUseCap } from '../server/cap';

describe('the monthly fair use cap', () => {
  it('is 500 GB seconds when nothing is set, as on every production install', () => {
    expect(fairUseCap(undefined)).toBe(500);
    expect(fairUseCap('')).toBe(500);
  });
  it('can be raised by a number, so a development install can count a big starter project once', () => {
    expect(fairUseCap('1000')).toBe(1000);
  });
  it('is never raised past 2,000 and never lowered by a bad value', () => {
    expect(fairUseCap('999999')).toBe(2000);
    for (const bad of ['abc', '-5', '0', 'NaN', 'Infinity']) expect(fairUseCap(bad)).toBe(500);
  });
});
