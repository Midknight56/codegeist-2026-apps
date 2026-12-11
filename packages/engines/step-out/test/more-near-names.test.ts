// Near names asked about, after reading pairs from two bodies the step was not made from: "St" for "Saint", kind-of-body words left out,
// and a piece of a name written as several. A near name is only ever a question; none of these decides a match.
import { describe, expect, it } from 'vitest';
import { looksLike, sameName } from '../src/names';

describe('short forms of one word', () => {
  it('"St" and "Saint" are one word', () => {
    expect(looksLike("Guy's and Saint Thomas'", "Guy'S And St Thomas")).toBe(true);
    expect(looksLike('Saint Helens Hospital Supplies', 'St Helens Hospital Supplies')).toBe(true);
  });
  it('a short form is whole words only, so "stone" is not "saint one"', () => {
    expect(looksLike('Stone Works Ltd', 'Saint One Works Ltd')).toBe(false);
  });
});

describe('the words that name the firm, with the kind of body left out', () => {
  it('"Hospital Foundation Trust" and "Hospitals NHS FT" are asked about', () => {
    expect(looksLike('Liverpool University Hospital Foundation Trust', 'Liverpool University Hospitals NHS FT')).toBe(true);
  });
  it('names that share only kind-of-body or generic words are never alike', () => {
    expect(looksLike('Northern Care NHS Foundation Trust', 'Southern Care NHS Foundation Trust')).toBe(false);
    expect(looksLike('Community Health Services', 'Community Care Services')).toBe(false);
  });
  it('a word the other name does not have is not a spelling or an order, so it is not asked about', () => {
    expect(looksLike('The London Clinic', 'Schoen Clinic London Ltd')).toBe(false);
  });
  it('does not turn a close name into a match', () => {
    expect(sameName('Liverpool University Hospital Foundation Trust', 'Liverpool University Hospitals NHS FT')).toBe(false);
  });
});
