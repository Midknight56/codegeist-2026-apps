// Behaviour held here: notes and fields.
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { allowedNumbers, analyse, buildTable, cellJql, checkNote, fieldWords, pValue, standsAfterMany, type Ticket } from '@cg/engine-fair-count';
import * as A from '../server/rovo';

const app = fs.readFileSync(path.join(__dirname, '..', 'static', 'desk', 'src', 'App.tsx'), 'utf8');
const manifest = fs.readFileSync(path.join(__dirname, '..', 'manifest.yml'), 'utf8');
const read = (...p: string[]) => fs.readFileSync(path.join(__dirname, '..', '..', '..', ...p), 'utf8');
const part = (from: string, to: string) => app.slice(app.indexOf(from), app.indexOf(to));
const tk = (rows: string[], cols: string[], n: number): Ticket[] => Array.from({ length: n }, (_, i) => ({ key: `X-${rows[0]}-${cols[0]}-${i}`, rows, cols }));
const cells = analyse(buildTable([...tk(['5.2'], ['loop'], 19), ...tk(['5.2'], ['x'], 45), ...tk(['5.1'], ['loop'], 20), ...tk(['5.1'], ['x'], 280)]));
const hot = cells.find((c) => c.row === '5.2' && c.col === 'loop')!;

describe('a note may quote what the screen shows', () => {
  it('accepts the share in percent and the 95% range', () => {
    expect(allowedNumbers(hot)).toContain(30);
    expect(allowedNumbers(hot)).toContain(95);
    expect(checkNote(hot, 'In 5.2, 30% of tickets are loop. The 95% range is above 2.').ok).toBe(false); // "above 2" is no number of the cell
    expect(checkNote(hot, '30% of 5.2 tickets are loop, 19 of 64 (95% range).')).toEqual({ ok: true });
  });
});

describe('the words follow the fields that are counted', () => {
  it('names a priority a priority, and more than one priorities', () => {
    expect(fieldWords({ kind: 'priority' })).toEqual({ one: 'priority', many: 'priorities' });
    expect(fieldWords({ kind: 'fixVersion' })).toEqual({ one: 'release', many: 'releases' });
    expect(fieldWords({ kind: 'label', prefix: 'kind-' })).toEqual({ one: 'kind of problem', many: 'kinds of problem' });
    expect(fieldWords({ kind: 'component' }).many).toBe('components');
  });
  it('is used by the screens', () => {
    expect(app).not.toContain('{rowName}s');
    expect(part('function Method(', 'function FieldPicker(')).toContain('words');
  });
});

describe('many cells are tested at once', () => {
  it('turns chi squared into a chance', () => {
    expect(pValue(3.841)).toBeCloseTo(0.05, 3);
    expect(pValue(6.635)).toBeCloseTo(0.01, 3);
  });
  it('says whether a cell still stands when all of them are allowed for', () => {
    expect(standsAfterMany(cells, hot)).toBe(true);
    const many = Array.from({ length: 200 }, (_, i) => ({ ...hot, row: `r${i}`, chi: 0.01, state: 'not_over' as const }));
    expect(standsAfterMany([...many, { ...hot, chi: 4.1 }], { ...hot, chi: 4.1 })).toBe(false);
  });
});

describe('the tickets behind a cell are of the types that were counted', () => {
  it('names them in the search', () => {
    expect(cellJql('AB', { kind: 'fixVersion' }, '5.2', { kind: 'component' }, 'Sign in', { types: ['Bug', 'Task'] })).toBe('project = "AB" AND fixVersion = "5.2" AND component = "Sign in" AND issuetype in ("Bug", "Task")');
  });
});

describe('the sorting skill can read what it sorts', () => {
  it('gets the summary with each key', async () => {
    const out = JSON.parse(await A.listUnsorted({
      canSee: async () => true, canEdit: async () => true, book: async () => ({}), addComment: async () => {}, labelsOf: async () => [], addLabels: async () => {}, search: async () => [],
      summaries: async (keys) => keys.map((key) => ({ key, summary: `about ${key}` })),
      counted: async () => ({ table: buildTable(tk(['1'], ['loop'], 3)), countedAt: 'x', floor: 3, kindPrefix: 'kind-', rowField: 'fixVersion', unsorted: ['AB-1'] }),
    } as A.Deps, { projectKey: 'AB' }));
    expect(out.unsorted).toEqual([{ key: 'AB-1', summary: 'about AB-1' }]);
  });
});

describe('the screens', () => {
  it('has cells that a keyboard reaches, and a cell page that Escape and the backdrop close', () => {
    expect(part('function HeatMap(', 'function CellPage(')).toContain('<button className="cellbtn"');
    expect(part('function CellPage(', 'function Signals(')).toContain("e.key === 'Escape'");
    expect(app).toContain('className="scrim"');
  });
  it('shows that it is counting', () => {
    expect(part('const useOwn = async', 'const countNow = async')).toContain('countNow()');
  });
  it('counts again by itself when the count is a day old', () => {
    expect(app).toContain('isOld(');
  });
  it('refuses the same field twice and a custom field that was not chosen', () => {
    expect(part('function SettingsView(', 'function Start(')).toContain('settingsProblem(');
  });
  it('opens no work item from the built in numbers', () => {
    expect(part('const openItem = async', 'setPresentation(!!state')).toContain("source === 'sample'");
  });
  it('has a panel on a work item', () => {
    expect(manifest).toContain('jira:issuePanel:');
    expect(app).toContain('function IssuePanel(');
  });
});

describe('the write up and the guide', () => {
  it('does not say the measurement was never made', () => {
    expect(read('docs', 'submission', 'fair-count', 'devpost.md')).not.toContain('have not yet measured');
  });
  it('gives the agent question a project', () => {
    expect(read('apps', 'fair-count', 'JUDGES.md')).toContain('In FCDEMO');
  });
  it('does not ask to count again after "Save and count"', () => {
    expect(read('docs', 'submission', 'fair-count', 'help.md')).not.toContain('Press "Count again" afterwards');
  });
});
