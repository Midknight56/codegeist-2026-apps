// Behaviour held here: board.
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { byEndDate, ownedBy, ringPart, waitingRequests, workItemText } from '../static/desk/src/model';

const app = fs.readFileSync(path.join(__dirname, '..', 'static', 'desk', 'src', 'App.tsx'), 'utf8');
const part = (from: string, to: string) => app.slice(app.indexOf(from), app.indexOf(to));
const item = (name: string, daysLeft: number | null, extra: object = {}) => ({ component: { id: name, name, product: 'nodejs', version: '20', matters: 'normal' }, daysLeft, display: 'ok', end: { date: null }, label: '', ...extra }) as never;

describe('the list and the clocks', () => {
  it('lists what ends first at the top, and what has no date at the bottom', () => {
    expect(byEndDate([item('c', 300), item('x', null), item('a', -20), item('b', 5)]).map((i) => i.component.name)).toEqual(['a', 'b', 'c', 'x']);
  });
  it('draws a full ring for a held component that is past support, never a blank one', () => {
    expect(ringPart(item('h', -40, { display: 'held' }))).toBe(1);
    expect(ringPart(item('r', -40, { display: 'red' }))).toBe(1);
    expect(ringPart(item('o', 365))).toBe(1);
    expect(ringPart(item('n', null, { display: 'grey' }))).toBe(0);
  });
  it('finds the exception requests that wait for an administrator', () => {
    const waiting = item('w', 3, { component: { id: 'w', name: 'w', product: 'nodejs', version: '20', matters: 'normal', request: { state: 'requested', until: '2027-01-01', reason: 'r' } } });
    expect(waitingRequests([item('a', 1), waiting]).map((i) => i.component.name)).toEqual(['w']);
  });
});

describe('an upgrade work item', () => {
  it('carries the public source of the date', () => {
    const t = workItemText(item('API', -3, { end: { date: '2026-04-30', kind: 'eol' }, label: 'Support ended on 30 Apr 2026' }), { name: 'nodejs', label: 'Node.js', releases: [] } as never);
    expect(t.description).toContain('Source: https://endoflife.date/nodejs');
  });
});

describe('what the screens offer', () => {
  it('reads the state again after opening work items', () => {
    expect(part('function Board(', 'function List(')).toMatch(/await refresh\(\)/);
  });
  it('shows waiting requests on the exceptions tab, the board and the list', () => {
    expect(part('function Exceptions(', 'function Settings(')).toContain('Waiting for approval');
    expect(part('function Board(', 'function List(')).toContain('exception asked');
    expect(part('function List(', 'function Add(')).toContain('exception asked');
  });
  it('lets a person change, delete and bring back a component, and mark paid extended support', () => {
    const card = part('function Card(', 'function Facts(');
    for (const words of ['Change the details', 'Delete from the list', 'Bring it back', 'We pay for extended support']) expect(card, words).toContain(words);
    expect(card).toContain('approveException');
  });
  it('links each work item key to the work item', () => {
    expect(part('function Card(', 'function Facts(')).toContain('<WorkLink');
    expect(part('function Board(', 'function List(')).toContain('<WorkLink');
  });
  it('keeps the filming switch off the first screen, and its examples true in any view', () => {
    expect(part('function FirstRun(', 'function Clock(')).not.toContain('Presentation view');
    expect(app).not.toContain('postgres 13" or "node 20.11');
  });
});

describe('beyond the public list, and by team', () => {
  it('keeps only what your teams own, whatever the capitals', () => {
    const owned = (name: string, owner?: string) => item(name, 1, { component: { id: name, name, product: 'nodejs', version: '20', matters: 'normal', owner } });
    expect(ownedBy([owned('a', 'Platform team'), owned('b', 'Data team'), owned('c')], ['platform TEAM']).map((i) => i.component.name)).toEqual(['a']);
    expect(ownedBy([owned('a', 'x')], [])).toEqual([]);
  });
  it('offers the filter, a date for a release with none, and the daily switch', () => {
    expect(part('function List(', 'function Add(')).toContain('Only my teams');
    expect(part('function Card(', 'function Facts(')).toContain('Type the date you were told');
    expect(part('function Settings(', 'function WorkLink(')).toContain('once a day');
  });
});
