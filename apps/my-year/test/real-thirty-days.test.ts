// The real 30 days in the write-up are the numbers in the results file, and the file keeps no name, title or work item number.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

const read = (p: string) => readFileSync(new URL(p, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const json = JSON.parse(read('./real-thirty-days.json'));
const post = read('../../../docs/submission/my-year/devpost.md');
const years = read('./REAL-YEARS.md');
const docsJson = read('../../../docs/submission/my-year/real-thirty-days.json');

describe('a real 30 days', () => {
  it('the write-up gives the middle person and the median from the file', () => {
    const impact = post.slice(post.indexOf('### Potential Impact'), post.indexOf('### Innovation/Idea'));
    expect(impact).toContain(`The middle person finished ${json.middle.finished} items in the 30 days`);
    expect(impact).toContain(`and the draft holds ${json.middle.closedInLastWeek} of them`);
    expect(impact).toContain(`misses a median of ${json.median.largestMissingFromLastWeekDraft} of 5 of a person's largest items, and all ${json.withAtLeastOneLargestMissing} of ${json.people} people miss at least one`);
    expect(impact).toContain('This is an estimate, not a count of forgetting.');
  });
  it('the write-up quotes three public voices, each with its link', () => {
    const impact = post.slice(post.indexOf('### Potential Impact'), post.indexOf('### Innovation/Idea'));
    for (const q of ["I could not remember anything I'd worked on longer than 3 months ago, in any level of detail", 'wait, what did I do in the last 6 months?', "I'd like to tell my boss how many tickets I worked on"]) expect(impact).toContain(q);
    for (const u of ['community.atlassian.com/t5/Trello-articles', 'jvns.ca/blog/brag-documents/', 'community.atlassian.com/forums/Jira-questions/How-to-find-tickets']) expect(impact).toContain(u);
  });
  it('the top of the write-up opens on a December scene', () => {
    expect(post.slice(0, 400)).toContain('It is the second week of December.');
  });
  it('REAL-YEARS.md has the table from the file', () => {
    expect(years).toContain(`| Items finished in the 30 days | ${json.middle.finished} | ${json.median.finished} |`);
    expect(years).toContain(`| Of the 5 largest, closed before the last 7 days (what the draft misses) | ${json.middle.largestMissingFromLastWeekDraft} | ${json.median.largestMissingFromLastWeekDraft} |`);
  });
  it('the copy in the submission folder is the same file', () => {
    expect(docsJson).toBe(read('./real-thirty-days.json'));
  });
  it('no name, title or work item number is in the file', () => {
    expect(JSON.stringify(json)).not.toMatch(/[A-Z]{2,}-\d+/);
    expect(Object.keys(json).sort()).toEqual(['lastWeekFrom', 'median', 'middle', 'people', 'window', 'withAtLeastOneLargestMissing']);
  });
});
