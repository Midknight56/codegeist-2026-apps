// Round 45 (both judges, round 44 design): the lines for tickets not made yet read like code, "issuetype another
// value, region empty, request type empty" and "labels another label, project BQL: in neither queue". The page now
// says each kind in a plain sentence; the engine's words stay as they are. Failed on main ba03b490 first.
import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect } from 'vitest';
import { plainKind } from '../static/page/src/parts';

const app = fs.readFileSync(path.resolve(__dirname, '../static/page/src/App.tsx'), 'utf8');

const TABLE: [string, string, 'ticket' | 'request'][] = [
  ['A possible ticket: labels another label, project BQL', 'A ticket in project BQL with a label not named in either rule', 'ticket'],
  ['labels another label', 'A ticket with a label not named in either rule', 'ticket'],
  ['labels empty, project BQL', 'A ticket in project BQL with no label', 'ticket'],
  ['component empty, project BQ', 'A ticket in project BQ with no component', 'ticket'],
  ['component another component', 'A ticket with a component not named in either rule', 'ticket'],
  ['component common', 'A ticket with the component common', 'ticket'],
  ['labels empty, project BQL: in neither queue', 'A ticket in project BQL with no label: in neither queue', 'ticket'],
  ['fixversion a released version, owner nobody', 'A ticket with a released fix version and no owner', 'ticket'],
  ['issuetype Bug, region another value', 'A request with the work type Bug, whose region is not named in either rule', 'request'],
  ['issuetype another value, region empty, request type empty', 'A request with no region and no request type, whose work type is not named in either rule', 'request'],
  ['issuetype another value, region another value, request type empty', 'A request with no request type, whose work type and region are not named in either rule', 'request'],
  ['labels common and test, project BQL', 'A ticket in project BQL with the labels common and test', 'ticket'],
  ['component common and another component', 'A ticket with the component common and another component', 'ticket'],
  ['issuetype another value, region another value, request type another value', 'A request with a work type, a region and a request type not named in either rule', 'request'],
  ['owner nobody', 'A ticket with no owner', 'ticket'],
  ['owner someone else', 'A ticket owned by someone else', 'ticket'],
  ['owner me', 'A ticket owned by you', 'ticket'],
  ['story points none', 'A ticket with no story points', 'ticket'],
  ['priority not on this work type', 'A ticket with no priority on its work type', 'ticket'],
  ['A possible ticket: owner someone else, seen in the owner\'s own copy', 'A ticket owned by someone else, seen in the owner\'s own copy', 'ticket'],
];

describe('round 45: a kind of ticket not made yet, in plain words', () => {
  for (const [engine, plain, noun] of TABLE) it(`${engine} -> ${plain}`, () => expect(plainKind(engine, noun)).toBe(plain));
  it('no plain line keeps a bare engine word', () => {
    for (const [engine, , noun] of TABLE) expect(plainKind(engine, noun)).not.toMatch(/another value|\bempty\b|issuetype|A possible ticket/);
  });
  it('every place the page shows a kind goes through it', () => {
    expect(app).not.toMatch(/r\.label\.replace\(\/\^A possible ticket: \/, ''\)/);
    expect(app).toMatch(/c\.watch\.guard\.future\.map\(\(f\) => <li key=\{f\}>\{plainKind\(f\)\}<\/li>\)/);
    expect(app).toMatch(/l\.future\.slice\(0, 4\)\.map\(\(f\) => <li key=\{f\}>\{plainKind\(f, 'request'\)\}<\/li>\)/);
    expect(app).toMatch(/c\.repair\.before\.slice\(0, 4\)\.map\(\(f\) => <li key=\{f\}>\{plainKind\(f, 'request'\)\}<\/li>\)/);
  });
});
