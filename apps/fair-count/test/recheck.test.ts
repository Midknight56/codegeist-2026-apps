// Each check here holds one line of the texts to the code, or to the other texts.
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const read = (path: string) => readFileSync(fileURLToPath(new URL(`../../../${path}`, import.meta.url)), 'utf8');
const doc = (name: string) => read(`docs/submission/fair-count/${name}`);
// A check that reads a working file the public copy of the repository leaves out skips there, and says which file.
const has = (path: string) => existsSync(fileURLToPath(new URL(`../../../${path}`, import.meta.url)));
const notPublic = (path: string) => `needs ${path}, a working file that is not in the public copy`;

describe('Fair Count texts agree with the screen and with each other', () => {
  it('the tagline gives the share the page gives, 28%', ({ skip }) => {
    skip(!has('docs/reports/make-page-check-sw.py'), notPublic('docs/reports/make-page-check-sw.py'));
    for (const text of [read('docs/reports/make-page-check-sw.py'), doc('PAGE-CHECK.md')]) {
      expect(text).toContain('above its fair share in 28% of components');
      expect(text).not.toContain('above its fair share in 21% of components');
    }
  });
  it('the page check counts the pictures of the gallery', ({ skip }) => {
    skip(!has('docs/submission/fair-count/PAGE-CHECK.md'), notPublic('docs/submission/fair-count/PAGE-CHECK.md'));
    expect(doc('PAGE-CHECK.md')).toContain('--pictures 9 ');
  });
  it('the starter button is for any Jira administrator', () => {
    expect(doc('help.md')).not.toContain('whose site has no project');
    expect(doc('help.md')).toContain('A Jira administrator can use it.');
  });
  it('the film picks the component whose line rises', ({ skip }) => {
    skip(!has('docs/submission/fair-count/FILM.md'), notPublic('docs/submission/fair-count/FILM.md'));
    expect(doc('FILM.md')).toContain('pick Kafka, pick the component system tests, click 3.8.0');
  });
  it('the public trackers screen promises no number of counts, since a cell can have fewer', () => {
    expect(read('apps/fair-count/static/desk/src/example.tsx')).not.toContain('eight counts');
    expect(read('apps/fair-count/static/desk/src/example.tsx')).toContain('the trend over time');
  });
});
