// A removal that Jira refuses says why where the button is, and offers to take the sample out of the app only.
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const app = fs.readFileSync(path.join(__dirname, '..', 'static', 'desk', 'src', 'App.tsx'), 'utf8');

describe('removing the sample', () => {
  it('says what went wrong beside the button, and offers "Forget the starter data"', () => {
    expect(app).toContain('{problem && ');
    expect(app).toContain('Forget the starter data');
    expect(app).toContain('{ forget: true }');
  });
});

describe('loading the sample', () => {
  it('asks about the project before it writes anything', () => {
    const load = app.slice(app.indexOf('const loadSample = async'), app.indexOf('const removeSample = async'));
    expect(load.indexOf("'checkSampleProject'")).toBeGreaterThan(0);
    expect(load.indexOf("'checkSampleProject'")).toBeLessThan(load.indexOf("persist('components'"));
  });
});
