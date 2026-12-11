// Name pairs of the kinds found in two real public lists: the firms NHS staff declared, and the firms the same bodies paid
// (bench/registers-match.ts). Written in the shapes found, with the names changed. The app only ever asks a person about a near name.
import { describe, expect, it } from 'vitest';
import { looksLike, sameName } from '../src';

describe('names a keeper should be asked about', () => {
  it.each([
    ['Leeds Teaching Hospital Trust', 'LEEDS TEACHING HOSPITALS NHS TRUST'], // a plural and an added NHS
    ['Cheshire Moorland hospital', 'Cheshire Moorland Hospitals NHS Foundation Trust'],
    ['Cheshire Moorlnd hospital', 'Cheshire Moorland Hospitals NHS Foundation Trust'], // and a typing slip
    ['Seacroft Primary Care Network (PCN)', 'SEACROFT PCN'], // the long form and its initials
    ['Central North Leeds PCN', 'Central North Leeds Primary Care Network'],
    ['Pfizer and Bayer', 'Bayer Plc'], // two firms in one declaration
    ['Sanofi', 'Aventis Pharma trading as Sanofi'],
    ['Riverside Community Health and Care NHS Foundation Trust', 'Riverside Community NHS Foundation Trust'], // words dropped
    ['Queens\' University, Belfast', 'Queen\'s University Belfast'],
    ['Bradford University', 'University of Bradford'], // the same words in another order
    ['Northwind Traders', 'Northwind'], // the old rules still hold
    ['Harbor Catering', 'Harbour Catering'],
  ])('%s looks like %s', (a, b) => {
    expect(looksLike(a, b)).toBe(true);
    expect(looksLike(b, a)).toBe(true);
    // Never an exact match: only a person says that two names are one firm.
    expect(sameName(a, b)).toBe(false);
  });
});

describe('names that only share kind-of-body words are not asked about', () => {
  it.each([
    ['University of Liverpool', 'Liverpool University Hospitals NHS Foundation Trust'],
    ['Royal Cornwall Hospitals NHS Trust', 'Bradford Teaching Hospitals NHS Foundation Trust'],
    ['Airedale NHS Foundation Trust', 'Bradford Teaching Hospitals NHS Foundation Trust'],
    ['Mid Cheshire Hospitals NHS Foundation Trust', 'Somerset NHS Foundation Trust'],
    ['Bradford City Federation', 'Bradford City 4 PCN'],
    ['Grant Thornton', 'Thornton Lodge Surgery'],
    ['NHS Trust', 'Riverside NHS Trust'],
    ['Care NHS Foundation Trust', 'Mersey Care NHS Foundation Trust and Others'],
    ['Acme', 'Apex'],
    ['City Bank', 'City Cleaning'],
  ])('%s does not look like %s', (a, b) => {
    expect(looksLike(a, b)).toBe(false);
    expect(looksLike(b, a)).toBe(false);
  });
});
