// Real exports of a collections system do not use our column names, and some cells run over several lines. The rows
// below are two real rows of the Metropolitan Museum of Art open access list (CC0, github.com/metmuseum/openaccess),
// kept with the names its columns really have.
import { describe, it, expect } from 'vitest';
import { importObjects, newLoan } from '../src';

const HEAD = 'Object Number,Is Public Domain,Object Name,Title,Dimensions';
const CLOCK = '1970.289.6,True,Clock,Acorn Clock,"24 3/8 x 14 5/8 x 5 1/8 in. (61.9 x 37.1 x 13 cm)"';
const VASE = '04.1a–c,True,Vase,The Adams Vase,"Overall: 19 7/16 x 13 x 9 1/4 in. (49.4 x 33 x 23.5 cm); 352 oz. 18 dwt. (10977 g)\nBody: H. 18 7/8 in. (47.9 cm)\nCover: 4 1/4 x 4 13/16 in. (10.8 x 12.2 cm)"';
const empty = () => newLoan('A museum', '2026-12-09');

describe('a list as a real collections system writes it', () => {
  it('knows Object Number for the number and Title for the description', () => {
    const r = importObjects(empty(), [HEAD, CLOCK].join('\n'));
    expect(r.problems).toEqual([]);
    expect(r.loan.objects.map((o) => [o.number, o.description])).toEqual([['1970.289.6', 'Acorn Clock']]);
  });
  it('reads a cell that runs over several lines as one row', () => {
    const r = importObjects(empty(), [HEAD, CLOCK, VASE, CLOCK.replace('1970.289.6', '1970.289.7')].join('\n'));
    expect(r.problems).toEqual([]);
    expect(r.loan.objects.map((o) => o.number)).toEqual(['1970.289.6', '04.1a–c', '1970.289.7']);
  });
  it('falls back to the object name when the title is empty', () => {
    const r = importObjects(empty(), [HEAD, '1.1,True,Clock,,"10 x 10 cm"'].join('\n'));
    expect(r.loan.objects.map((o) => o.description)).toEqual(['Clock']);
  });
  it('does not read a dimensions text it cannot be sure of', () => {
    const r = importObjects(empty(), [HEAD, CLOCK].join('\n'));
    expect(r.loan.objects[0].sizeMm).toEqual({ h: 0, w: 0, d: 0 });
  });
  it('still names what is missing when no column can be the number or the description', () => {
    expect(importObjects(empty(), 'a,b\n1,2').problems[0]).toMatch(/Number and Description/);
  });
  it('says how to add the rest of a list that is longer than the most it reads', () => {
    const rows = Array.from({ length: 205 }, (_, i) => `N-${i + 1},Thing ${i + 1}`);
    const r = importObjects(empty(), ['Number,Description', ...rows].join('\n'));
    expect(r.added).toBe(200);
    expect(r.problems).toEqual(['Only the first 200 objects of a list are read. Add the rest as a second list']);
    const more = importObjects(r.loan, ['Number,Description', ...rows.slice(200)].join('\n'));
    expect(more.added).toBe(5);
  });
});
