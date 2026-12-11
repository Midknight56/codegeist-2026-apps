import { describe, expect, it } from 'vitest';
import { countList, noDashes, plural } from '../src/format';

describe('format', () => {
  describe('plural', () => {
    it('uses singular for 1 and plural otherwise', () => {
      expect(plural(1, 'work item')).toBe('1 work item');
      expect(plural(31, 'work items'.slice(0, -1))).toBe('31 work items');
      expect(plural(0, 'work item')).toBe('0 work items');
      expect(plural(2, 'version')).toBe('2 versions');
    });

    it('supports custom plural forms', () => {
      expect(plural(1, 'entry', 'entries')).toBe('1 entry');
      expect(plural(4, 'entry', 'entries')).toBe('4 entries');
    });
  });

  describe('countList', () => {
    it('formats three or more items with commas and "and"', () => {
      expect(
        countList([
          [2, 'version'],
          [31, 'work item'],
          [1, 'page'],
        ]),
      ).toBe('2 versions, 31 work items and 1 page');
    });

    it('handles one, two, zero, and custom plural parts', () => {
      expect(countList([[1, 'page']])).toBe('1 page');
      expect(
        countList([
          [2, 'version'],
          [1, 'page'],
        ]),
      ).toBe('2 versions and 1 page');
      expect(
        countList([
          [0, 'project'],
          [3, 'entry', 'entries'],
          [0, 'page'],
          [1, 'version'],
        ]),
      ).toBe('3 entries and 1 version');
      expect(countList([])).toBe('');
      expect(countList([[0, 'page']])).toBe('');
    });
  });

  describe('noDashes', () => {
    it('finds spaced hyphen, en-dash, and em-dash between words', () => {
      expect(noDashes('First pass - ready')).toEqual([' - ']);
      expect(noDashes('Pages 10–20 and A – B')).toEqual(['–', '–']);
      expect(noDashes('Fast—simple and clean — done')).toEqual(['—', '—']);
      expect(noDashes('one - two – three — four')).toEqual([' - ', '–', '—']);
    });

    it('does not flag negative numbers, compound hyphens, or list bullets', () => {
      expect(noDashes('-25')).toEqual([]);
      expect(noDashes('Temperature dropped to -25 degrees.')).toEqual([]);
      expect(noDashes('A read-only, well-tested kit.')).toEqual([]);
      expect(noDashes('List:\n- first item\n- second item')).toEqual([]);
      expect(noDashes('Plain text without dashes.')).toEqual([]);
    });
  });
});
