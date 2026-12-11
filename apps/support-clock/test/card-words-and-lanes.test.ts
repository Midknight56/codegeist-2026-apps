// Behaviour held here: the card explains its own rows, counts from a day it names, and the calm lanes start closed.
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const app = fs.readFileSync(path.join(__dirname, '..', 'static', 'desk', 'src', 'App.tsx'), 'utf8');
const card = app.slice(app.indexOf('function Card('), app.indexOf('function Card(') + 9000);
const board = app.slice(app.indexOf('export function Board('), app.indexOf('export function Board(') + 6000);

describe('the card explains itself', () => {
  it('says which day the time left is counted from, so a starter day beside an older read day is not a puzzle', () => {
    expect(card).toContain("`${daysWords(item.daysLeft)}, counted from ${fmtDate(asOf)}`");
  });
  it('says what Matters, Where and Fixes only from mean, beside the value', () => {
    expect(card).toContain('After this date only security fixes come');
    expect(card).toContain('Where it runs, as the team typed it');
    expect(card).toContain('How much it matters if fixes stop');
  });
});

describe('the board starts with the lanes that need a look', () => {
  it('closes Later and No date until someone opens them, and says how many are inside', () => {
    expect(board).toContain("const CLOSED = ['later', 'none']");
    expect(board).toContain('Show {lanes[l].length}');
  });
});

describe('the board explains its dials and its day', () => {
  it('says in one line what a clock is, what a solid disc is and what a ring is', () => {
    expect(board).toContain('One clock for each component, soonest first. A solid red disc has passed its end of support. A ring shows how much of a year is left.');
  });
});

describe('the board has one main action', () => {
  it('offers to review the past support items, and opens the first red card', () => {
    expect(board).toContain('className="primary reviewpast"');
    expect(board).toContain('Review the {lanes.past.length} past support {lanes.past.length === 1 ? \'item\' : \'items\'}');
    expect(board).toContain('open(lanes.past[0].component.id)');
  });
});
