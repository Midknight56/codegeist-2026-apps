// Behaviour held here: register and view.
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { byLane, evaluate, summarize, type Component } from '@cg/engine-support-clock';
import { ownProject, registerCsv, recallView, rememberView } from '../static/desk/src/model';

const app = fs.readFileSync(path.join(__dirname, '..', 'static', 'desk', 'src', 'App.tsx'), 'utf8');
const css = fs.readFileSync(path.join(__dirname, '..', 'static', 'desk', 'src', 'styles.css'), 'utf8');
const part = (from: string, to: string) => app.slice(app.indexOf(from), app.indexOf(to));

const product = { name: 'nodejs', label: 'Node.js', category: 'x', aliases: [], releases: [{ name: '20', label: '20', eolFrom: '2026-04-30', eoesFrom: null, eoasFrom: null, isEol: true }] } as never;
const comp = (id: string, extra: object = {}): Component => ({ id, name: id, product: 'nodejs', version: '20', release: '20', matters: 'normal', ...extra }) as Component;

describe('a component held by an exception is not counted as past support', () => {
  const items = [comp('a'), comp('b', { decision: { kind: 'exception', reason: 'r', approver: 'A', decidedAt: '2026-12-01', until: '2027-02-01' } })].map((c) => evaluate(c, product, '2026-12-15'));
  it('leaves the past column and the headline, and is counted as held', () => {
    expect(byLane(items).past.map((i) => i.component.id)).toEqual(['a']);
    expect(summarize(items)).toMatchObject({ total: 2, past: 1, heldByException: 1 });
  });
  it('comes back when the exception has ended', () => {
    const later = [comp('b', { decision: { kind: 'exception', reason: 'r', approver: 'A', decidedAt: '2026-12-01', until: '2027-02-01' } })].map((c) => evaluate(c, product, '2027-03-01'));
    expect(byLane(later).past).toHaveLength(1);
    expect(summarize(later).past).toBe(1);
  });
});

describe('a register an auditor can take away', () => {
  it('writes one line per component with its decision, and keeps commas and quotes inside their cell', () => {
    const items = [comp('a', { name: 'API, "main"', owner: 'Platform' })].map((c) => evaluate(c, product, '2026-12-15'));
    const [head, row] = registerCsv(items, { a: 'FP-1' }).split('\n');
    expect(head).toBe('Component,Product,Version,Owner,Where,Matters,Support ends,State,Work item,Decisions');
    expect(row).toContain('"API, ""main"""');
    expect(row).toContain('2026-04-30');
    expect(row).toContain('FP-1');
  });
});

describe('the view is the browser\'s own', () => {
  it('survives a browser that keeps nothing', () => {
    expect(() => { rememberView(true); recallView(); }).not.toThrow();
  });
});

describe('the screens', () => {
  it('starts a new card for another component', () => {
    expect(app).toMatch(/<Card key=\{open\.component\.id\}/);
  });
  it('keeps the two settings apart, saves numbers when you leave them, and shows no field name of the list', () => {
    const s = part('function Settings(', 'function NoProject(');
    expect(s).not.toContain('eolFrom');
    expect(s).toMatch(/once a day[\s\S]{0,120}<\/label>\s*<\/div>/);
    expect(s).toContain('onBlur=');
  });
  it('takes dropped files, and asks owner, place and weight before adding', () => {
    const a = part('function Add(', 'function Card(');
    expect(a).toContain('onDrop=');
    expect(a).toContain('onDragOver=');
    for (const w of ['Owner', 'Where', 'Matters']) expect(a, w).toContain(w);
  });
  it('lets anyone ask for an exception', () => {
    expect(part('export function Ways(', 'export function SignedFor(')).toContain('Ask an administrator for an exception');
  });
  it('shows every card of a column on request, the held ones in their own column, and a legend', () => {
    const b = part('function Board(', 'function List(');
    expect(b).not.toContain('.slice(0, 40).map');
    expect(b).toContain('Show all');
    expect(b).toContain('Held by an exception');
    expect(b).toContain('className="legend');
  });
  it('closes the card with Escape and by clicking beside it, and keeps its title in view', () => {
    expect(app).toContain("'Escape'");
    expect(app).toContain('className="scrim"');
    expect(css).toMatch(/\.detail \.top[^}]*position: sticky/);
  });
  it('gives the exceptions their column names, and the list its work item and weight', () => {
    expect(part('function Exceptions(', 'function Settings(')).toContain('<thead>');
    const l = part('function List(', 'function Add(');
    expect(l).toContain('Work item');
    expect(l).toContain('Matters');
    expect(l).toContain('Copy the register');
  });
  it('shows the whole history, and says when the upgrade work item is done', () => {
    const c = part('function Card(', 'function Facts(');
    expect(c).toContain('history');
    expect(c).toContain('The work item is done');
  });
});

describe('the project for the work items is never another app\'s', () => {
  it('preselects only the project Support Clock made, else nothing', () => {
    expect(ownProject([{ key: 'FPDEMO' }, { key: 'SCDEMO2' }])).toBe('SCDEMO2');
    expect(ownProject([{ key: 'FPDEMO' }, { key: 'ITO' }])).toBe('');
    expect(ownProject([])).toBe('');
  });
  it('the first screen asks for a choice and offers the own project while there is none', () => {
    const first = part('function FirstRun(', 'function Clock(');
    expect(first).toContain('ownProject(projects)');
    expect(first).toContain('Choose a project');
    expect(first).not.toContain('setKey(projects[0].key)');
    expect(first).toContain(': <NoProject primary onMade={onSample} />}');
  });
});
