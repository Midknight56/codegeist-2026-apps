// Behaviour held here: no picture, listing image or write-up says a "Use" release that the code no longer says.
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { checkAnswersForPictures } from './helpers/picture-answers';

const root = path.join(__dirname, '..', '..', '..');
const read = (...p: string[]) => fs.readFileSync(path.join(root, ...p), 'utf8');

describe('the pictures are made from what the code says now', () => {
  it('the saved assistant call is the code\'s answer', async () => {
    const now = await checkAnswersForPictures();
    const saved = JSON.parse(read('docs', 'submission', 'support-clock', 'assistant-call.json')).answers.map((a: { answer: string }) => a.answer);
    expect(saved).toEqual(now);
  });
  it('the pictures were made again after the answer last changed', async () => {
    const now = await checkAnswersForPictures();
    expect(JSON.parse(read('docs', 'submission', 'support-clock', 'pictures-made-from.json')).answers).toEqual(now);
  });
  it('every write-up says only the release the code says', async () => {
    const now = (await checkAnswersForPictures()).join(' ');
    const said = (text: string) => [...text.matchAll(/\bUse (\d+)\b/g)].map((m) => m[1]);
    const code = said(now);
    for (const file of [['docs', 'submission', 'support-clock', 'devpost.md'], ['docs', 'submission', 'support-clock', 'SOURCES.md'], ['apps', 'support-clock', 'JUDGES.md']]) {
      for (const n of said(read(...file))) expect(code, path.join(...file)).toContain(n);
    }
  });
});
