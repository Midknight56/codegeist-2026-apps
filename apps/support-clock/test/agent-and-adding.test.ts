// Behaviour held here: agent and adding.
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { listEnding, type ClockItem } from '@cg/engine-support-clock';
import * as A from '../server/rovo';
import { P, setPresentation, recallAsOf, rememberAsOf } from '../static/desk/src/model';

const app = fs.readFileSync(path.join(__dirname, '..', 'static', 'desk', 'src', 'App.tsx'), 'utf8');
const manifest = fs.readFileSync(path.join(__dirname, '..', 'manifest.yml'), 'utf8');
const css = fs.readFileSync(path.join(__dirname, '..', 'static', 'desk', 'src', 'styles.css'), 'utf8');
const part = (from: string, to: string) => app.slice(app.indexOf(from), app.indexOf(to));
const item = (over: object) => ({ component: { id: 'a', name: 'a', product: 'p', version: '1' }, end: { date: '2026-01-01' }, daysLeft: -10, lane: 'past', held: null, ...over }) as unknown as ClockItem;

describe('the assistant counts what the board counts', () => {
  const list = [item({}), item({ held: 'exception' }), item({ daysLeft: null, end: { date: null, endedUndated: true } }), item({ held: 'retired' })];
  it('leaves out what an exception holds, and keeps what ended with no date', () => {
    expect(listEnding(list, 30).pastCount).toBe(2);
  });
  it('does not name a held component as ending', () => {
    expect(listEnding([item({ daysLeft: 5, lane: 'd30', held: 'exception' })], 30).ending).toHaveLength(0);
  });
  it('the outside tool uses the same rule', () => {
    const src = fs.readFileSync(path.join(__dirname, '..', 'server', 'rovo.ts'), 'utf8');
    expect(src.slice(src.indexOf('function componentsPastSupport'), src.indexOf('function daysLeft'))).toContain("i.lane === 'past'");
    expect(typeof A.componentsPastSupport).toBe('function');
  });
});

describe('the "as of" day is each browser\'s own', () => {
  it('is kept in the browser and not sent to the site', () => {
    expect(typeof recallAsOf).toBe('function');
    expect(typeof rememberAsOf).toBe('function');
    expect(app).toContain('asOf: undefined');
  });
});

describe('adding is never a dead end', () => {
  const add = () => part('function Add(', 'function Card(');
  it('offers the releases whenever none is chosen, version or not', () => {
    expect(add()).toContain('{c.info?.product && !rel && (');
  });
  it('lets the name be changed, and adds all that are ready at once', () => {
    expect(add()).toContain('Name <input');
    expect(add()).toContain('Add all');
  });
  it('reads the runtime releases before a codename in a runtime file', () => {
    expect(add()).toContain("await fetchInfo('nodejs')");
  });
});

describe('the card, the board and who may act', () => {
  const card = () => part('function Card(', 'function Facts(');
  it('puts the three ways above the facts, and labels the reason', () => {
    expect(card().indexOf('Three ways to end this')).toBeLessThan(card().indexOf('<Facts rows='));
    expect(card()).toContain('Reason <input');
  });
  it('gives approving and the settings to an administrator only', () => {
    expect(part('function Waiting(', 'function WorkLink(')).toContain('admin &&');
    expect(part('function Settings(', 'function NoProject(')).toContain('disabled={state.isAdmin === false}');
  });
  it('says on the board and the list that a work item is done', () => {
    expect(part('function Board(', 'function Add(').match(/work item done/g)?.length).toBeGreaterThanOrEqual(2);
  });
  it('wraps the columns instead of pushing one off the screen', () => {
    expect(css).toContain('grid-template-columns: repeat(auto-fit');
  });
  it('offers one of your teams as the owner', () => {
    expect(card()).toContain('onPick=');
  });
  it('has a panel on the upgrade work item', () => {
    expect(manifest).toContain('jira:issuePanel:');
    expect(app).toContain('function IssuePanel(');
  });
});

describe('words', () => {
  it('calls the button a starter project', () => {
    setPresentation(true);
    expect(P('Create a starter project and load it')).toBe('Create a starter project and load it');
    setPresentation(false);
  });
});

describe('small things the pictures showed', () => {
  it('keeps outside names out of the name box in the Presentation view', () => {
    expect(part('function Add(', 'function Card(')).toContain('value={P(c.name)}');
  });
  it('does not offer the owner it already has', () => {
    expect(part('function Teams(', 'function Waiting(')).toContain('t !== owner');
  });
});
