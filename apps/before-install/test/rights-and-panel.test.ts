// Behaviour held here: rights and panel.
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { analyse, createRegistry } from '@cg/engine-before-install';
import { gardenFetch } from '@cg/engine-before-install/fixtures';
import { Diff, FirstRun, PanelView, SettingsView } from '../static/desk/src/App';
import { emptyState } from '../static/desk/src/model';

const read = (...p: string[]) => fs.readFileSync(path.join(__dirname, '..', '..', '..', ...p), 'utf8');
const draw = (C: any, props: any) => renderToStaticMarkup(React.createElement(C, props));
const none = () => {};
const checked = async () => { const { cur, prev } = await createRegistry({ fetch: gardenFetch() }).pair('garden-utils', '2.3.1'); return analyse(cur, prev); };

describe('a comparison with a chosen version asks for no decision', () => {
  it('shows no Approve or Refuse, and offers the ordinary check', async () => {
    const c = { ...(await checked()), comparedWith: '2.3.0' };
    const out = draw(Diff, { check: c, state: { ...emptyState(), canApprove: true }, setError: none, refresh: none, setCheck: none, onCheck: none });
    expect(out).not.toMatch(/>Approve this version</);
    expect(out).not.toContain('Refuse');
    expect(out).toContain('Check against the version before');
  });
});

describe('a person who is no administrator is not offered what they cannot do', () => {
  it('on the first screen', () => {
    const out = draw(FirstRun, { projects: [{ key: 'ABC', name: 'A' }], busy: false, presentation: false, isAdmin: false, onSample: none, onOwn: none });
    expect(out).not.toContain('Create a starter project');
    expect(out).not.toContain('>Load the starter data<');
    expect(out).toContain('Only a Jira administrator');
  });
  it('in the settings', () => {
    const out = draw(SettingsView, { state: { ...emptyState(), isAdmin: false }, projects: [], save: none, onSample: none, onRemove: none, onForget: none, problem: null, busy: false });
    expect(out).toMatch(/<select[^>]*disabled=""/);
  });
});

describe('the panel says why and leads into the app', () => {
  it('shows the reasons of the decision and a button', () => {
    const out = draw(PanelView, { out: { request: { name: 'garden-utils', version: '2.3.1', state: 'refused' }, line: 'x', words: 'y', fresh: [], decision: { state: 'refused', by: 'Dana', on: '2026-12-01', reasons: [{ where: 'Reason', why: 'It sends our variables out.' }] } }, onOpen: none });
    expect(out).toContain('It sends our variables out.');
    expect(out).toContain('Open Before Install');
  });
});

describe('the agent opens a request only when asked', () => {
  it('says so in the skills and in the agent', () => {
    const skill = read('apps', 'before-install', 'skills', 'ask-before-you-install', 'SKILL.md');
    expect(skill).toContain('only when the person asks');
    expect(skill).not.toContain('then `request-approval` with one sentence');
    expect(read('apps', 'before-install', 'manifest.yml')).toContain('Never call request-approval unless the person asks');
    expect(read('apps', 'before-install', 'skills', 'check-a-new-package', 'SKILL.md')).toContain('Do not open a request');
  });
});

describe('the words match the code', () => {
  it('does not promise that a cut check can ever be approved', () => {
    expect(read('docs', 'submission', 'before-install', 'devpost.md')).not.toContain('until it is read');
    expect(read('docs', 'submission', 'before-install', 'help.md')).not.toContain('On a site with no project there is also');
  });
  it('walks a judge through a public package, a listed one, a comparison and the allow list', () => {
    const judges = read('apps', 'before-install', 'JUDGES.md');
    for (const t of ['left-pad', 'flatmap-stream', 'Compare with', 'Look at', 'allowScripts']) expect(judges, t).toContain(t);
  });
});
