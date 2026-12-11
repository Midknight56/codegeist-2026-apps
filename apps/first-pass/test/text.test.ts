// Behaviour held here: text.
import { describe, expect, it } from 'vitest';
import { SAMPLE_BUILD_FILES } from '../static/desk/src/model';
import { plainText, OUTSIDE_NAMES } from '@cg/engine-first-pass';

describe('plan section 13: three small sample build files', () => {
  it('the faulty phone build, the other phone build and the clean build', () => {
    const names = Object.keys(SAMPLE_BUILD_FILES);
    expect(names).toHaveLength(3);
    expect(names.some((n) => /clean/.test(n))).toBe(true);
    for (const f of Object.values(SAMPLE_BUILD_FILES)) expect(f.make().length).toBeGreaterThan(100);
  });
});

describe('Presentation view words', () => {
  const BAD = /\b(sample|Sample|tests?|tested|made up|fake|jira|atlassian|rovo|confluence|bitbucket|trello|opsgenie|statuspage|gmail|yahoo|outlook|icloud)\b/;
  it.each([
    'Load the sample', 'Making the sample. This takes a few seconds.', 'Or use a bundled file:', 'The sample made 2 versions and 31 work items.', 'No sample is loaded.', 'The sample plan is empty.', 'Upload it to TestFlight',
    'The name holds atlassian, jira, bitbucket, trello, opsgenie, statuspage', 'gmail.com is a personal domain', 'no app.rovo block, a Rovo agent', 'This site keeps it in Forge storage.', 'Is a demo login filled in under App Review Information?',
  ])('%s', (t) => {
    const out = plainText(t);
    expect(out).not.toMatch(BAD);
    expect(out).not.toMatch(OUTSIDE_NAMES);
    expect(out).not.toContain('App Review Information');
    expect(plainText(out)).toBe(out);
  });
});
