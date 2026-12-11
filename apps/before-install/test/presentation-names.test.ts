// Behaviour held here: the Presentation view swaps outside names for plain words, but never changes a name that came
// from a package, such as a file in its test folder.
import { afterEach, describe, expect, it } from 'vitest';
import { P, setPresentation } from '../static/desk/src/model';

afterEach(() => setPresentation(false));

describe('the Presentation view', () => {
  it('keeps a file and a package name that hold the word test', () => {
    setPresentation(true);
    expect(P('test/index.js, line 3')).toBe('test/index.js, line 3');
    expect(P('jest-test 1.0.0')).toBe('jest-test 1.0.0');
    expect(P('tests/run.test.js')).toBe('tests/run.test.js');
  });
  it('still swaps the words about practice data', () => {
    setPresentation(true);
    expect(P('Load the sample.')).toBe('Load the starter data.');
  });
});
