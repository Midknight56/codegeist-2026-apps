// A project of your own gets its first result on one screen: the gate asks for the project key and reads the work there, and the file
// list is dropped below. Nobody has to find The roll first.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { headline, defaultRules } from '@cg/engine-made-by';

const gate = readFileSync(new URL('../static/ui/src/Gate.tsx', import.meta.url), 'utf8');

describe('read the work from the gate', () => {
  it('the row about people holds a project key box and "Read the work" while no work has been read', () => {
    expect(gate).toContain('aria-label="Project key to read"');
    expect(gate).toContain("ctx.run('readWork', { projectKey: key })");
    expect(gate).toContain('roll.counts.worked === 0 && ctx.state.viewer.owner');
  });
  it('with no build yet, the number line does not name a build called "now"', () => {
    const line = headline({ game: 'G', assets: [{ id: 'a', name: 'a.png', file: 'a.png', kind: 'art', ships: 'ships', origin: 'handmade' }], people: [], work: [], builds: [], disciplineOrder: [], rules: defaultRules() }, undefined, { from: '2026-01-01', to: '2026-12-31' }).assets;
    expect(line).toBe('1 asset. 0 made or edited with AI. No placeholders are marked.');
  });
});

describe('the answer to the press shows where the button was pressed', () => {
  it('the list on the gate prints the message of the read', () => {
    const needs = gate.slice(gate.indexOf('function Needs'), gate.indexOf('function saveText'));
    expect(needs).toContain('{ctx.state.message && <p className="ok" role="status">{plain(ctx.state.message, !!ctx.state.settings.presentation)}</p>}');
  });
});
