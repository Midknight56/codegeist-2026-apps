// Behaviour held here: the first screen has one action, the starter button, until it has run. The rest is behind "Use my own project".
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { FirstRun } from '../static/desk/src/App';

const none = () => {};
const draw = (projects: { key: string; name: string }[]) => renderToStaticMarkup(React.createElement(FirstRun, { projects, busy: false, presentation: false, onSample: none, onOwn: none }));

describe('the first screen', () => {
  it('shows one button outside the folded part, and it makes the starter project and loads it', () => {
    const out = draw([]);
    const outside = out.replace(/<details[\s\S]*<\/details>/, '');
    expect(outside.match(/<button/g)?.length).toBe(1);
    expect(outside).toContain('Create a starter project and load it');
  });
  it('keeps the project list and "Add what we run" behind "Use my own project"', () => {
    const out = draw([{ key: 'ITO', name: 'IT Operations' }]);
    const folded = /<details[^>]*>([\s\S]*)<\/details>/.exec(out)?.[1] ?? '';
    expect(out).toContain('Use my own project');
    expect(folded).toContain('Project for the upgrade work items');
    expect(folded).toContain('Add what we run');
    expect(out.replace(/<details[\s\S]*<\/details>/, '')).not.toContain('<select');
  });
  it('with a project of its own the one button loads the starter data into it', () => {
    const out = draw([{ key: 'SCDEMO', name: 'Support Clock starter' }]);
    expect(out.replace(/<details[\s\S]*<\/details>/, '')).toContain('Load the starter data');
  });
});
