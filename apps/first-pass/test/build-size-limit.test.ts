// A build too large to read is turned away in the same unit the help names: never a long decimal.
import { describe, expect, it } from 'vitest';
import { tooLarge } from '../static/desk/src/App';

const MB = 1024 * 1024;

describe('the size limit of a build', () => {
  it('names the limit as 400 MB, and the file in the same unit', () => {
    expect(tooLarge(450 * MB)).toBe('This file is 450 MB. The limit here is 400 MB.');
  });
  it('lets a file of exactly the limit through', () => {
    expect(tooLarge(400 * MB)).toBeNull();
  });
  it('never says a refused file is the size of the limit', () => {
    expect(tooLarge(400 * MB + 1)).toBe('This file is 401 MB. The limit here is 400 MB.');
  });
});
