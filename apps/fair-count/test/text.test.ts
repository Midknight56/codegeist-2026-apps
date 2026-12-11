// Behaviour held here: text.
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { writingLine, P, setPresentation } from '../static/desk/src/model';

const app = fs.readFileSync(path.join(__dirname, '../static/desk/src/App.tsx'), 'utf8');

describe('writing the tickets: the count shown is the count written', () => {
  it('424 tickets in steps of 60: no line ever shows more than 424', () => {
    for (let made = 0; made <= 424; made += 60) {
      const shown = Number(/\((\d+) of 424\)/.exec(writingLine(Math.min(made, 424), 424))![1]);
      expect(shown).toBeLessThanOrEqual(424);
      expect(shown).toBe(Math.min(made, 424));
    }
  });
  it('the screen builds the line from what the server said, not from the step number', () => {
    expect(app).not.toMatch(/\* 100\} of 424/);
    expect(app).toContain('writingLine(');
  });
});

describe('Presentation view words', () => {
  const OUTSIDE = /\b(Jira|Atlassian|Forge|Rovo|GitHub|sample|Sample|tests?|tested|made up|fake)\b/;
  it('rewrites the words of the review', () => {
    setPresentation(true);
    for (const t of ['Load the sample', 'Writing the sample tickets into this project (60 of 424).', 'The sample wrote 424 work items.', 'Only a Jira administrator may remove the sample.', 'Many cells are tested at once.', 'The test and its floor', 'No sample is loaded here.']) {
      expect(P(t), t).not.toMatch(OUTSIDE);
      expect(P(P(t))).toBe(P(t)); // applying it twice changes nothing, so the screen filter cannot loop
    }
    setPresentation(false);
    expect(P('Load the sample')).toBe('Load the sample');
  });
});

describe('Presentation view: a swapped name at the start of a sentence keeps the capital', () => {
  it('capital at the start, small in the middle', () => {
    setPresentation(true);
    expect(P('Jira keeps it. Rovo reads it.')).toBe('The work tracker keeps it. The assistant reads it.');
    expect(P('Is it in Jira? Atlassian says so.')).toBe('Is it in the work tracker? The platform says so.');
    expect(P('Ask a Jira administrator.')).toBe('Ask a work tracker administrator.');
    setPresentation(false);
  });
});
