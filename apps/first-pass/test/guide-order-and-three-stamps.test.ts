// Behaviour held here: the guide's walk does not contradict itself, and the first screen names all three stamps.
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { FirstRun } from '../static/desk/src/App';

const root = path.join(__dirname, '..', '..', '..');
const guide = fs.readFileSync(path.join(__dirname, '..', 'JUDGES.md'), 'utf8');
const none = () => {};

describe('the walk in the guide', () => {
  it('looks at the two stale answers before it answers either of them again', () => {
    expect(guide.indexOf('Two answers are out of date')).toBeGreaterThan(0);
    expect(guide.indexOf('Two answers are out of date')).toBeLessThan(guide.indexOf('answer the ads question with yes'));
  });
  it('gives the public app its own step, which does not also promise a new stamp', () => {
    // one step is its line and the lines under it, up to the next numbered line
    const steps = guide.split(/\r?\n(?=\d+\. )/);
    const line = steps.find((l) => l.includes('CountAway 1.2.7, a real public app, not ours'))!.split(/\r?\n## /)[0];
    expect(line).toContain('the stamp stays as it was');
    expect(guide.split('\n').filter((l) => l.includes('CountAway 1.2.7, a real public app, not ours')).length).toBe(1);
    expect(line).not.toContain('CHECK FIRST');
  });
});

describe('the stamps named before anything is loaded', () => {
  it('names all three', () => {
    const out = renderToStaticMarkup(React.createElement(FirstRun as any, { canAdmin: true, onSample: none, onOwn: none, busy: false, presentation: false }));
    expect(out).toContain('&quot;Do not send&quot;, &quot;Check first&quot; or &quot;Send it&quot;');
  });
  it('names all three on the gallery card and in its caption', () => {
    expect(fs.readFileSync(path.join(__dirname, '..', 'tools', 'gallery-shots.mjs'), 'utf8')).toContain('One stamp: Do not send, Check first, or Send it');
    expect(fs.readFileSync(path.join(root, 'docs', 'submission', 'first-pass', 'gallery', 'CAPTIONS.md'), 'utf8')).toContain('Do not send, Check first, or Send it');
  });
});
