// A customer sees no tool that was made for filming or for checking the app.
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const folder = path.join(__dirname, '..', 'static', 'desk', 'src');
const screens = fs.readdirSync(folder).filter((f) => f.endsWith('.tsx')).map((f) => fs.readFileSync(path.join(folder, f), 'utf8')).join('\n');
// comments are not on screen
const shown = screens.replace(/\{?\/\*[\s\S]*?\*\/\}?/g, '').replace(/(^|\s)\/\/[^\n]*/g, '$1');

describe('no filming or checking control on screen', () => {
  it('holds no word of film tools, debugging or the self test', () => {
    expect(shown.length).toBeGreaterThan(1000);
    expect(shown.match(/\b(film|filming|debug|self ?test|self ?check|screenshot mode|demo mode)\b/gi)).toBeNull();
  });
});
