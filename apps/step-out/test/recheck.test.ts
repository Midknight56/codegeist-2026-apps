// Each check here holds one line of the texts to the code, or to the other texts.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const at = (path: string) => fileURLToPath(new URL(`../../../${path}`, import.meta.url));
const doc = (name: string) => readFileSync(at(`docs/submission/step-out/${name}`), 'utf8');
// A check that reads a working file the public copy leaves out skips there, and says which file.
const notPublic = (path: string) => `needs ${path}, a working file that is not in the public copy`;
const row = (text: string, starts: string) => text.split('\n').find((line) => line.startsWith(starts)) ?? '';

describe('Step Out texts agree with the screens and the pictures', () => {
  it('says what a colleague reads when there is no valid route', () => {
    expect(doc('listing/listing.md')).not.toContain('or that there is no valid route yet');
    expect(doc('listing/listing.md')).toContain('or that no hand over has been made yet');
  });
  it('keeps one film plan, naming the gallery pictures by their own numbers', ({ skip }) => {
    skip(!existsSync(at('docs/submission/step-out/FILM.md')), notPublic('docs/submission/step-out/FILM.md'));
    const film = doc('FILM.md');
    expect(existsSync(at('docs/submission/step-out/FILM-SCRIPT.md'))).toBe(false);
    expect(row(film, '| Check a supplier list')).toContain('(gallery 09)');
    expect(row(film, '| The panel as Dana')).toContain('(gallery 02)');
    expect(row(film, '| Is it the same firm')).toContain('(gallery 05)');
    expect(row(film, '| 10 |')).toContain('You stepped out of this decision. Someone else must make this change.');
  });
  it('does not name a picture with other numbers for the yearly round shot', ({ skip }) => {
    skip(!existsSync(at('docs/submission/step-out/FILM.md')), notPublic('docs/submission/step-out/FILM.md'));
    expect(row(doc('FILM.md'), '| 6 |')).not.toContain('07-yearly-round');
  });
  it('counts the gallery pictures it has', ({ skip }) => {
    skip(!existsSync(at('docs/submission/step-out/PAGE-CHECK.md')), notPublic('docs/submission/step-out/PAGE-CHECK.md'));
    const pictures = readdirSync(at('docs/submission/step-out/gallery')).filter((f) => /^\d\d-.*\.png$/.test(f)).length;
    expect(doc('PAGE-CHECK.md')).toContain(`--pictures ${pictures} `);
  });
  it('does not call a picture deputies when it shows none', () => {
    expect(existsSync(at('docs/submission/step-out/stills/09-rules.png'))).toBe(true);
    expect(existsSync(at('docs/submission/step-out/stills/09-rules-and-deputies.png'))).toBe(false);
  });
});
