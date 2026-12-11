// Every style file of the screen is loaded by the start file: a copied start file once dropped one.
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const src = path.join(__dirname, '..', 'static', 'desk', 'src');

describe('the style files', () => {
  it('are all imported', () => {
    const main = fs.readFileSync(path.join(src, 'main.tsx'), 'utf8');
    for (const f of fs.readdirSync(src).filter((x) => x.endsWith('.css'))) expect(main, f).toContain(`'./${f}'`);
  });
});
