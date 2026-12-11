// The Add tab puts the "Add all" button and what was read first, with the three ways in folded under it once something was read.
// The board says which day the sample counts from.
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { sampleDayLabel } from '../static/desk/src/model';

const app = fs.readFileSync(path.join(__dirname, '../static/desk/src/App.tsx'), 'utf8');
const add = app.slice(app.indexOf('  return (\n    <section>\n      <div className="card">\n        <h3>Type it</h3>') - 400 > 0 ? app.indexOf('<h3>Type it</h3>') - 600 : 0, app.indexOf('/** What was read and not yet added.'));

describe('the Add tab', () => {
  it('shows the Add all button before the three ways in', () => {
    expect(add.indexOf('Add all')).toBeGreaterThan(-1);
    expect(add.indexOf('Add all')).toBeLessThan(add.indexOf('<h3>Type it</h3>'));
  });
  it('shows what was read before the three ways in', () => {
    expect(add.indexOf('<Candidates')).toBeLessThan(add.indexOf('<h3>Type it</h3>'));
  });
  it('folds the three ways in once something was read, and leaves them open when nothing was', () => {
    expect(add).toContain('<details className="ways" open={cands.length === 0}>');
  });
});

describe('the sample day label', () => {
  it('names the day the starter data counts from', () => {
    expect(sampleDayLabel('2026-12-15', true)).toBe('Counted from 15 Dec 2026, the day the starter data was made for. Press Today to count from today.');
  });
  it('is empty once a person counts from another day, such as today', () => {
    expect(sampleDayLabel('2026-12-11', true, '2026-12-15')).toBe('');
    expect(sampleDayLabel('2026-12-15', true, '2026-12-15')).not.toBe('');
  });
  it('is empty when the data is not the starter data', () => {
    expect(sampleDayLabel('2026-12-15', false)).toBe('');
  });
});

describe('the board', () => {
  it('shows the label beside the As of date', () => {
    const board = app.slice(app.indexOf('<label className="inline">As of'), app.indexOf('<label className="inline">As of') + 600);
    expect(board).toContain('sampleDayLabel(asOf, !!state.settings.sample, state.settings.asOf)');
  });
});
