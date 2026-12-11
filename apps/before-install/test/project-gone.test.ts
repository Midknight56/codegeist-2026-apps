// Behaviour held here: after the starter project is in the trash, loading never aims at it, and a refusal is said where
// the button is (seen live: "Load the starter data" did nothing).
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { SettingsView } from '../static/desk/src/App';
import { emptyState } from '../static/desk/src/model';

const none = () => {};
const draw = (projectKey: string, projects: { key: string; name: string }[], extra: object = {}) => {
  const base = emptyState();
  const state = { ...base, isAdmin: true, sample: null, settings: { ...base.settings, projectKey, started: true } };
  return renderToStaticMarkup(React.createElement(SettingsView as any, { state, projects, save: none, onSample: none, onRemove: none, onForget: none, problem: null, busy: false, ...extra }));
};
const button = (out: string) => /<button[^>]*>Load the starter data<\/button>/.exec(out)![0];

describe('Settings when the remembered project is gone', () => {
  const others = [{ key: 'REQ', name: 'Requests' }];
  it('does not offer to load into it, and says what to do', () => {
    const out = draw('BIDEMO', others);
    expect(button(out)).toContain('disabled');
    expect(out).toContain('Choose a project above, or create a starter project.');
    expect(out).toContain('Create a starter project and load it');
  });
  it('loads into a project that is there', () => {
    expect(button(draw('REQ', others))).not.toContain('disabled');
  });
  it('shows why a load failed beside the button', () => {
    expect(draw('REQ', others, { loadProblem: 'Could not create the sample: no.' })).toContain('Could not create the sample: no.');
  });
});

describe('after a removal', () => {
  it('the list of projects is read again', () => {
    const app = fs.readFileSync(path.join(__dirname, '..', 'static', 'desk', 'src', 'App.tsx'), 'utf8');
    const remove = app.slice(app.indexOf('const removeSample ='), app.indexOf('setPresentation(!!state?.settings.presentation);'));
    expect(remove).toContain('loadProjects()');
  });
});
