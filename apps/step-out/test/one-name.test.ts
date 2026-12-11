// One name, in the live screens and in the Presentation view the pictures use: "starter", never "sample" or "practice". The first-screen
// labels are the same words in both views, so a guide, a picture and a screen agree.
import { describe, expect, it } from 'vitest';
import { copy } from '../static/ui/src/copy';

const strings = (o: unknown): string[] => (typeof o === 'string' ? [o] : o && typeof o === 'object' ? Object.values(o).flatMap(strings) : []);

describe('one name for the starter', () => {
  for (const presentation of [false, true]) {
    it(`no label of the ${presentation ? 'Presentation view' : 'live screens'} says sample or practice`, () => {
      for (const s of strings(copy(presentation))) expect(s, s).not.toMatch(/\b(sample|practice)\b/i);
    });
  }
  it('the first-screen titles and buttons are the same words in both views', () => {
    const a: any = copy(false), b: any = copy(true);
    expect(b.sampleChoice.button).toBe(a.sampleChoice.button);
    expect(b.sampleChoice.title).toBe(a.sampleChoice.title);
    expect(b.projectChoice.button).toBe(a.projectChoice.button);
    expect(b.projectChoice.title).toBe(a.projectChoice.title);
    expect(b.projectChoice.remove).toBe(a.projectChoice.remove);
    expect(b.projectChoice.removeYes).toBe(a.projectChoice.removeYes);
  });
});

describe('the first screen has one main button', () => {
  it('"Create a starter project" is the main one for an admin with none yet; "Load the starter firm" takes over otherwise', async () => {
    const { readFileSync } = await import('node:fs');
    const page = readFileSync(new URL('../static/ui/src/Page.tsx', import.meta.url), 'utf8');
    expect(page).toContain("className={init.canMakeSampleProject && c.projectChoice && !init.sampleProject ? '' : 'primary'}");
    expect(page).toContain("className={init.sampleProject ? '' : 'primary'} onClick={makeProject}");
  });
});
