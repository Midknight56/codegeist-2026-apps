// Behaviour held here: the Presentation view swaps outside names for plain words, but never changes a name that came
// from a tracker. "system tests" is a real component of Apache Kafka, and the text and the pictures must say it alike.
import { afterEach, describe, expect, it } from 'vitest';
import { P, setPresentation } from '../static/desk/src/model';

afterEach(() => setPresentation(false));

describe('the Presentation view', () => {
  it('keeps a real component name that holds the word tests', () => {
    setPresentation(true);
    expect(P('9 of 130 tickets in 3.8.0 are system tests.')).toBe('9 of 130 tickets in 3.8.0 are system tests.');
    expect(P('Test Infrastructure')).toBe('Test Infrastructure');
  });
  it('swaps the sentences of the app about its own statistics, as filming view did before', () => {
    setPresentation(true);
    expect(P('Stricter test')).toBe('Stricter check');
    expect(P('It still stands when all the cells tested with it are allowed for.')).toContain('cells checked with it');
    expect(P('system tests also stands out in 3.7.0')).toBe('system tests also stands out in 3.7.0');
  });
  it('still swaps the outside names and the words about practice data', () => {
    setPresentation(true);
    expect(P('Open Jira and load the sample.')).toBe('Open the work tracker and load the starter data.');
  });
});
