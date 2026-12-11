// The first number a judge sees in the app is from a made up firm, and the screen says so beside it. In Presentation view the words go.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { copy } from '../static/ui/src/copy';

const page = readFileSync(new URL('../static/ui/src/Page.tsx', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const sample = page.slice(page.indexOf('function SampleLookBack'), page.indexOf('function SampleLookBack') + 1400);

describe('the sample look back says whose numbers they are', () => {
  it('has a line beside the count that says the firm is made up and the count is not a measured rate', () => {
    expect(copy(false).sampleLookBackNote).toContain('made up firm');
    expect(copy(false).sampleLookBackNote).toContain('not a measured rate');
    expect(sample).toContain('copy(present).sampleLookBackNote');
    expect(sample.indexOf('sampleLookBackNote')).toBeLessThan(sample.indexOf('<table'));
  });
  it('is gone in the Presentation view, which has no sample words', () => {
    expect(copy(true).sampleLookBackNote).toBe('');
  });
  it('the screen is given the Presentation view setting', () => {
    expect(page).toContain('<SampleLookBack present={present} />');
  });
});
