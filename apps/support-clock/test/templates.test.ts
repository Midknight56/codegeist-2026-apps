// Behaviour held here: the two files a team installs name what exists in the app.
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const read = (...p: string[]) => fs.readFileSync(path.join(__dirname, '..', ...p), 'utf8');
const manifest = read('manifest.yml');

describe('the files a team installs', () => {
  it('the agent text names the tool and the server that the manifest has', () => {
    const t = read('templates', 'AGENTS.md');
    expect(t).toContain('`check-a-file`');
    expect(t).toContain('support-clock-mcp');
    expect(manifest).toContain('key: support-clock-mcp');
    expect(manifest).toContain('check-a-file');
  });
  it('the agent text repeats the three answers the code gives', () => {
    const t = read('templates', 'AGENTS.md');
    const code = read('server', 'rovo.ts');
    for (const words of ['Do not start anything new on it.', 'Do not use. Support ended', 'No end date is published. Ask before you start something on it.']) {
      expect(code).toContain(words);
      expect(t).toContain(words.replace(' Support ended', ' Support ended'));
    }
  });
  it('the workflow runs the script that is built, with the flags it reads', () => {
    const y = read('templates', 'support-clock-check.yml');
    const script = read('tools', 'check-pull-request.ts');
    expect(y).toContain('check-pull-request.mjs --register .support-clock/register.csv');
    expect(script).toContain("'--register'");
    expect(fs.existsSync(path.join(__dirname, '..', 'tools', 'check-pull-request.mjs'))).toBe(true);
  });
});
