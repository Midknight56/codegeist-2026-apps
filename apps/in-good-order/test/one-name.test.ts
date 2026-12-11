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
});
