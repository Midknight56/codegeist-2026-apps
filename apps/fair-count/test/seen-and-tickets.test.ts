// Behaviour held here: seen and tickets.
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { analyse, buildTable, cellJql, rawValues, updateBook, type Ticket } from '@cg/engine-fair-count';
import * as A from '../server/rovo';

const app = fs.readFileSync(path.join(__dirname, '..', 'static', 'desk', 'src', 'App.tsx'), 'utf8');
const manifest = fs.readFileSync(path.join(__dirname, '..', 'manifest.yml'), 'utf8');
const part = (from: string, to: string) => app.slice(app.indexOf(from), app.indexOf(to));
const tk = (rows: string[], cols: string[], n: number): Ticket[] => Array.from({ length: n }, (_, i) => ({ key: `X-${rows[0]}-${cols[0]}-${i}`, rows, cols }));

describe('a result that was marked seen is known', () => {
  it('is not called new any more', () => {
    const cells = analyse(buildTable([...tk(['5.2'], ['loop'], 19), ...tk(['5.2'], ['x'], 45), ...tk(['5.1'], ['loop'], 20), ...tk(['5.1'], ['x'], 280)]));
    const book = updateBook({}, cells, '2026-12-08');
    expect(Object.values(book).map((r) => r.state)).toEqual(Object.values(book).map(() => 'known'));
    expect(Object.keys(book).length).toBeGreaterThan(0);
  });
});

describe('the tickets behind a cell are the ones that were counted', () => {
  it('keeps the window, and every spelling of a label that was counted', () => {
    const issues = [{ key: 'A-1', fields: { fixVersions: [{ name: '5.2' }], labels: ['kind-Login_Loop'] } }, { key: 'A-2', fields: { fixVersions: [{ name: '5.2' }], labels: ['kind-login-loop'] } }];
    const raw = rawValues(issues, { kind: 'label', prefix: 'kind-' });
    expect(raw['Login Loop']).toEqual(['kind-Login_Loop']);
    expect(raw['login loop']).toEqual(['kind-login-loop']);
    expect(cellJql('AB', { kind: 'fixVersion' }, '5.2', { kind: 'label', prefix: 'kind-' }, 'login loop', { windowDays: 90, colLabels: ['kind-login-loop', 'kind-login_loop'] }))
      .toBe('project = "AB" AND fixVersion = "5.2" AND labels in ("kind-login-loop", "kind-login_loop") AND created >= -90d');
  });
});

describe('the agent counts what the screen shows', () => {
  it('uses the built in data while the screen does, even when a count is stored', () => {
    const saved = { table: buildTable(tk(['9.9'], ['other'], 4)), countedAt: 'x', row: { kind: 'fixVersion' }, col: { kind: 'label', prefix: 'kind-' } };
    expect(A.countedOf(saved, { source: 'sample' })?.builtIn).toBe(true);
    expect(A.countedOf(saved, { source: 'jira' })?.table.rows).toEqual(['9.9']);
  });
  it('can list the unsorted work items for the sorting skill, and has no two actions for one question', () => {
    const agent = manifest.slice(manifest.indexOf('rovo:agent:'), manifest.indexOf('rovo:skill:'));
    expect(agent).toContain('- list-unsorted');
    expect(agent).not.toContain('- is-it-over-its-share');
  });
});

describe('the screens', () => {
  it('says what was read when no ticket has both fields, with a way to the settings', () => {
    const bars = part('function Bars(', 'function HeatMap(');
    expect(bars).toContain('have both fields');
    expect(bars).toContain('Choose the fields');
  });
  it('shows the share of each release beside the ratio', () => {
    expect(part('function Bars(', 'function HeatMap(')).toContain('percent');
  });
  it('lets a known result be opened and filed too', () => {
    const s = part('function Signals(', 'function Unsorted(');
    expect(s.match(/Open the cell/g)?.length).toBe(2);
  });
  it('states the formula and the rule for a kind seen once as the code has them', () => {
    expect(app).not.toContain('minus sign on the third term');
    expect(app).toContain('and chi squared is 4 or more');
  });
  it('saves the settings with one button, offers the custom fields of the site, and keeps the view per browser', () => {
    const s = part('function SettingsView(', 'function Start(');
    expect(s).toContain('Save and count');
    expect(s).toContain('getFields');
    expect(app).toContain('rememberView(');
  });
  it('scrolls a wide map, and asks about owners only for real tickets', () => {
    expect(part('function HeatMap(', 'function CellPage(')).toContain('className="scroll"');
    expect(part('function CellPage(', 'function Signals(')).toMatch(/source === 'jira' && <Owners/);
  });
});

describe('save and count', () => {
  it('counts only after the save has answered, never after a guessed wait', () => {
    const s = part('function SettingsView(', 'function Start(');
    expect(s).not.toContain('setTimeout(onCount');
    expect(s).toContain('await set(');
  });
});
