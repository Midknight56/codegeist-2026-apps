// A project chosen under "Use my own project" is the project for work items, also when the starter data is left out.
// "Add what we run" once ignored the choice, so a person had to set the project again in Settings.
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '@cg/engine-support-clock';
import { FirstRun } from '../static/desk/src/App';
import { ownStart } from '../static/desk/src/model';

const projects = [{ key: 'ITO', name: 'IT Operations' }, { key: 'PLAT', name: 'Platform Development' }];
const starter = [{ key: 'SCDEMO', name: 'Support Clock starter' }, ...projects];
const all = (node: any): any[] => (Array.isArray(node) ? node.flatMap(all) : node?.props ? [node, ...all(node.props.children)] : []);

/** A person picks in the project box, once for each value, then presses "Add what we run". Gives what the screen hands on. */
function press(list: { key: string; name: string }[], picks: string[], isAdmin = true): unknown[] {
  const handed: unknown[] = [];
  let step = 0;
  function Person() {
    const tree = (FirstRun as any)({ projects: list, busy: false, presentation: false, isAdmin, onSample: () => {}, onOwn: (k?: string) => handed.push(k) });
    const parts = all(tree);
    if (step < picks.length) parts.find((e) => e.type === 'select').props.onChange({ target: { value: picks[step++] } });
    else if (step++ === picks.length) parts.find((e) => e.type === 'button' && e.props.children === 'Add what we run').props.onClick();
    return tree;
  }
  renderToStaticMarkup(React.createElement(Person));
  return handed;
}

describe('"Add what we run" and the project chosen beside it', () => {
  it('hands on the chosen project', () => {
    expect(press(projects, ['PLAT'])).toEqual(['PLAT']);
  });
  it('hands on none when nothing was chosen, also with a starter project filled in', () => {
    expect(press(projects, [])).toEqual([undefined]);
    expect(press(starter, [])).toEqual([undefined]);
  });
  it('hands on none when the choice was taken back', () => {
    expect(press(projects, ['ITO', ''])).toEqual([undefined]);
  });
  it('makes the chosen project the project for work items', () => {
    expect(ownStart(DEFAULT_SETTINGS, 'PLAT')).toEqual({ ...DEFAULT_SETTINGS, started: true, projectKey: 'PLAT' });
  });
  it('with none chosen leaves the settings as they were, apart from the start', () => {
    expect(ownStart({ ...DEFAULT_SETTINGS, projectKey: 'OLD' } as any)).toEqual({ ...DEFAULT_SETTINGS, projectKey: 'OLD', started: true });
    expect('projectKey' in ownStart(DEFAULT_SETTINGS)).toBe('projectKey' in DEFAULT_SETTINGS);
  });
  it('keeps the choice from a person who is not a Jira administrator, as Settings does', () => {
    const draw = (isAdmin: boolean) => renderToStaticMarkup(React.createElement(FirstRun as any, { projects, busy: false, presentation: false, isAdmin, onSample: () => {}, onOwn: () => {} }));
    expect(draw(false)).toMatch(/<select disabled=""/);
    expect(draw(false)).toContain('Only a Jira administrator chooses the project.');
    expect(draw(true)).not.toMatch(/<select disabled=""/);
    expect(draw(true)).not.toContain('Only a Jira administrator chooses the project.');
    // and does not ask them to choose one
    expect(draw(false)).not.toContain('choose one of your projects');
    expect(draw(true)).toContain('choose one of your projects');
  });
});
