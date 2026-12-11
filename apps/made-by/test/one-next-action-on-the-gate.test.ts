// One clear next action on the gate: a long unrecorded list is grouped with one button, the empty gate offers one button, and a
// CLEAR build shows no unfinished step.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const gate = readFileSync(new URL('../static/ui/src/Gate.tsx', import.meta.url), 'utf8');

describe('the gate', () => {
  it('groups a long unrecorded list by folder, with the button above the groups and the paths folded away', () => {
    expect(gate).toContain('unrecordedByFolder(');
    expect(gate).toContain('<summary>Show the file names</summary>');
    expect(gate.indexOf('to the record, to set the origin</button>')).toBeLessThan(gate.indexOf('<summary>Show the file names</summary>'));
  });
  it('offers one button on an empty gate', () => {
    expect(gate).toContain('>Paste a file list</button>');
    expect(gate).toContain("<button className={text.trim() ? 'gold' : ''} onClick={() => addBuild(name, parseFileList(text))}>Check this build</button>");
    expect(gate).toContain('<Needs ctx={ctx} />');
  });
  it('shows no unticked step once the sample is CLEAR', () => {
    expect(gate).toContain('From STOP to CLEAR: done');
    expect(gate).toContain('if (steps.every(([done]) => done)) {');
  });
  it('never says done above a build that is not CLEAR, such as an older one picked again', () => {
    expect(gate).toContain('<Guide ctx={ctx} shown={g.state} />');
    expect(gate).toContain("if (shown !== 'green') return null;");
  });
});

describe('one gold button on STOP and CHECK', () => {
  const css = readFileSync(new URL('../static/ui/src/styles.css', import.meta.url), 'utf8');
  it('the example game: only the guide leads, so every reason button is quiet', () => {
    expect(gate).toContain("const mainReason = ctx.isSample || text.trim() ? undefined : g.reasons[0]?.code;");
    expect((gate.match(/tone\(r\.code\)/g) ?? []).length).toBe(3);
  });
  it('the list of what a clear gate needs never holds a gold button', () => {
    const needs = gate.slice(gate.indexOf('function Needs'), gate.indexOf('function saveText'));
    expect(needs).not.toContain('gold');
  });
  it('the next build button is the gold one once the people are added', () => {
    expect(gate).toContain("className={sampleNext && computeRoll(record, span).missing.length === 0 ? 'gold' : ''}");
  });
  it('a quiet button is drawn as a quiet one', () => { expect(css).toContain('button.quiet {'); });
});
