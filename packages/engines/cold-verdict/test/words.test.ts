/// <reference types="node" />
// "Ticket" is what many people call a Jira work item, so no text a person reads uses it for a temperature record.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import { shown } from './shown';

const root = fileURLToPath(new URL('../../../../', import.meta.url));
const dirs = ['packages/engines/cold-verdict/src', 'apps/cold-verdict/static/ui/src', 'apps/cold-verdict/server'];
const files = dirs.flatMap((d) => readdirSync(join(root, d)).filter((f) => /\.tsx?$/.test(f)).map((f) => join(d, f)));

describe('the word for a temperature record', () => {
  it('is never "ticket" in a text a person reads', () => {
    const found = files.flatMap((f) => {
      const source = ts.createSourceFile(f, readFileSync(join(root, f), 'utf8'), ts.ScriptTarget.Latest, true);
      return shown(ts, source).filter((s) => /\btickets?\b/i.test(s.text)).map((s) => `${f}:${s.line} ${s.text.trim().slice(0, 60)}`);
    });
    expect(found).toEqual([]);
  });
  it('is not "ticket" in the agent, its skills or the pages about the app either', () => {
    const pages = ['apps/cold-verdict/JUDGES.md', 'docs/submission/cold-verdict/devpost.md', 'docs/submission/cold-verdict/help.md', 'docs/submission/cold-verdict/listing/listing.md'];
    const skills = readdirSync(join(root, 'apps/cold-verdict/skills'), { recursive: true }).map(String).filter((f) => f.endsWith('.md')).map((f) => join('apps/cold-verdict/skills', f));
    // in the manifest an input may keep its name `ticket`; its title and description are words
    const manifest = readFileSync(join(root, 'apps/cold-verdict/manifest.yml'), 'utf8').split('\n').filter((l) => /^\s*(title|description|prompt):/.test(l) && /\btickets?\b/i.test(l));
    expect(manifest).toEqual([]);
    const found = [...pages, ...skills].flatMap((f) => readFileSync(join(root, f), 'utf8').split('\n').map((l, i) => ({ l, i }))
      // a name in code marks, such as an input of an action, is not a word of the text
      .filter(({ l }) => /\btickets?\b/i.test(l.replace(/`[^`]*`/g, '')))
      .map(({ l, i }) => `${f}:${i + 1} ${l.slice(0, 60)}`));
    expect(found).toEqual([]);
  });
});
