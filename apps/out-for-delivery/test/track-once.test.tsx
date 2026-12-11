// Rule 80: after tracking on the app's page, only the confirmation shows under the card: no greyed button, no empty form.
// Rule 81: the track action has one name, "Track", on every screen and in every judge text.
import React from 'react';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { routeView, type Route } from '@cg/engine-out-for-delivery';
import { LookResult } from '../static/ui/src/App';
import SAVED from '../server/examples-saved.json';

const NOW = new Date((SAVED as any).readAt);
const r0 = (SAVED as any).routes[0] as Route;
const found = { view: routeView(r0, { now: NOW }), link: r0.url };
const html = (tracked: boolean, note: string | null) => renderToStaticMarkup(
  <LookResult found={found} tracked={tracked} note={note} onReadAgain={() => {}} onTracked={() => {}} />);

describe('rule 80: after tracking, only the confirmation', () => {
  it('before tracking: the card and the form to track it', () => {
    const h = html(false, null);
    expect(h).toContain('aria-label="Work item key"');
    expect(h).toMatch(/<button class="primary"[^>]*>Track<\/button>/);
  });
  it('after tracking: the card and the confirmation, and no form', () => {
    const h = html(true, 'Tracked on KAN-12. Not yet: the fix is merged but not in a release yet.');
    expect(h).toContain('Tracked on KAN-12.');
    expect(h).not.toContain('aria-label="Work item key"');
    expect(h).not.toMatch(/<button[^>]*>Track<\/button>/);
  });
});

describe('rule 81: one name for the track action', () => {
  const root = resolve(__dirname, '../../..');
  const files = [
    ...readdirSync(resolve(root, 'apps/out-for-delivery/static/ui/src')).filter((f) => /\.tsx?$/.test(f)).map((f) => `apps/out-for-delivery/static/ui/src/${f}`),
    'packages/engines/out-for-delivery/src/wake.ts', 'apps/out-for-delivery/JUDGES.md', 'apps/out-for-delivery/scripts/gallery-shots.mjs', 'apps/out-for-delivery/scripts/shot.mjs',
    ...['devpost.md', 'help.md', 'JUDGES-MORE.md', 'listing/listing.md', 'gallery/CAPTIONS.md', 'FILM.md', 'SOURCES.md', 'TESTS.md']
      .map((f) => `docs/submission/out-for-delivery/${f}`)
      // the film plan is a working file the public copy leaves out
      .filter((f) => !f.endsWith('/FILM.md') || existsSync(resolve(root, f))),
  ];
  it('"Tell me when this ships" is gone from every screen and judge text', () => {
    const hits = files.filter((f) => readFileSync(resolve(root, f), 'utf8').includes('Tell me when this ships'));
    expect(hits).toEqual([]);
  });
});
