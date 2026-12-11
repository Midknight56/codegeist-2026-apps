// The app asks for no project or component write scope. The sample's tickets go into an empty project the person
// made, so write:jira-work is enough (Jira API spec: POST /issue/bulk, DELETE /issue/{id}, POST and DELETE /filter).
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const root = path.join(__dirname, '..');
const manifest = fs.readFileSync(path.join(root, 'manifest.yml'), 'utf8');
const scopes = [...manifest.matchAll(/^\s*-\s*([a-z:.\-]+)\s*$/gm)].map((m) => m[1]).filter((s) => s.includes(':'));

describe('no project or component write scope', () => {
  it('manifest.yml names none of write:project, delete:project, write:project.component, manage:jira-project or manage:jira-configuration', () => {
    expect(scopes.length).toBeGreaterThan(3);
    for (const bad of [/^write:project:/, /^delete:project:/, /^write:project\.component:/, /^delete:project\.component:/, /^manage:jira-project$/, /^manage:jira-configuration$/]) {
      expect(scopes.filter((s) => bad.test(s)), String(bad)).toEqual([]);
    }
  });
  it('no code builds a project write or a component route', () => {
    const files = (dir: string): string[] => fs.readdirSync(path.join(root, dir), { withFileTypes: true })
      .flatMap((e) => (e.isDirectory() ? files(path.join(dir, e.name)) : /\.(ts|tsx|mjs)$/.test(e.name) ? [path.join(dir, e.name)] : []));
    for (const f of [...files('server'), ...files('static/page/src')]) {
      const s = fs.readFileSync(path.join(root, f), 'utf8');
      expect(s, f).not.toMatch(/route`\/rest\/api\/3\/component|kind: '(?:project|projectDelete|component)'/);
      expect(s, f).not.toMatch(/route`\/rest\/api\/3\/project`/);
    }
  });
});
