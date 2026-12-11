// The Marketplace listing copy is a free listing, so it works in one product only: Atlassian lists an app that is compatible with more
// than one product only as a paid one. The copy's manifest is made from the judges' manifest, never edited by hand. Written first.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { listingManifest } from '../../../tools/listing-manifest-bz.mjs';

const read = (app: string, f: string) => readFileSync(new URL(`../../${app}/${f}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const copy = (app: string) => listingManifest(app, read(app, 'manifest.yml'), read(app, 'listing.app-id'));
/** The lines of `a` that are not in `b`, in order. */
const gone = (a: string, b: string) => a.split('\n').filter((l) => !b.split('\n').includes(l)).map((l) => l.trim());

describe('the manifest of a listing copy', () => {
  it('My Year: no Confluence scope or module, and the judges\' manifest keeps all three', () => {
    const judges = read('my-year', 'manifest.yml');
    const out = copy('my-year');
    expect(out).not.toMatch(/confluence/i);
    // The one Confluence page goes whole; the rest is compared without it.
    const page = /^  confluence:globalPage:\n(?:    .*\n)+/m;
    const without = judges.replace(/\r\n/g, '\n');
    expect(without).toMatch(page);
    const lines = gone(without.replace(page, ''), out).filter((l) => !l.startsWith('id:'));
    expect(lines.filter((l) => l.startsWith('- '))).toEqual(['- search:confluence', '- read:space:confluence', '- write:page:confluence']);
    // besides the scopes, only the three sentences that spoke of the wiki or of pages are reworded
    expect(lines.filter((l) => !l.startsWith('- ')).length).toBe(3);
    for (const l of lines.filter((x) => !x.startsWith('- '))) expect(l).toMatch(/wiki|page-written|wrote and reviewed/);
  });
  it('every app: the id is the copy\'s own', () => {
    for (const app of ['in-good-order', 'my-year', 'step-out']) {
      const id = read(app, 'listing.app-id').trim();
      expect(copy(app)).toContain(`  id: ${id}`);
      expect(read(app, 'manifest.yml')).not.toContain(id);
    }
  });
  it('In Good Order and Step Out: nothing else differs', () => {
    for (const app of ['in-good-order', 'step-out']) expect(gone(read(app, 'manifest.yml'), copy(app)).every((l) => l.startsWith('id:'))).toBe(true);
  });
  it('refuses an id that is not an app id, or the judges\' own', () => {
    const judges = read('my-year', 'manifest.yml');
    expect(() => listingManifest('my-year', judges, 'nonsense')).toThrow();
    expect(() => listingManifest('my-year', judges, judges.match(/ari:cloud:ecosystem::app\/[0-9a-f-]+/)![0])).toThrow();
  });
});
