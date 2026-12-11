// Who can install: an app that asks for Teamwork Graph permissions needs an organization admin, every other app a site
// admin. Atlassian: "Installing apps with the Teamwork Graph scopes requires organization administrator permissions due
// to the organization-wide data access these scopes provide." (platform/teamwork-graph/limitations-and-considerations/)
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = join(__dirname, '..');
const read = (p: string) => readFileSync(join(ROOT, p), 'utf8').replace(/\r\n/g, '\n');
const APPS = readdirSync(join(ROOT, 'apps')).filter((a) => existsSync(join(ROOT, 'apps', a, 'manifest.yml')));
const GRAPH = APPS.filter((a) => /^\s+- read:graph:/m.test(read(`apps/${a}/manifest.yml`)));
const QUOTE = 'Installing apps with the Teamwork Graph scopes requires organization administrator permissions';
/** The pages that tell a person how to install the app. */
const pages = (a: string) => [`docs/submission/${a}/devpost.md`, `docs/submission/${a}/devpost-paste.md`, `apps/${a}/JUDGES.md`, `docs/submission/${a}/help.md`, `docs/submission/${a}/INSTALL.md`]
  .filter((p) => existsSync(join(ROOT, p)));
const sentences = (s: string) => s.split(/\n|(?<=[.!?])\s+/);
const SITE_ADMIN = /\bsite admin|admin of (the|a|your) (Jira )?site|Jira (site )?admin(istrator)? installs/i;

describe('who can install', () => {
  it('seven apps ask for Teamwork Graph permissions', () => {
    expect(GRAPH.sort()).toEqual(['before-install', 'cold-verdict', 'fair-count', 'first-pass', 'loan-home', 'made-by', 'support-clock']);
    expect(APPS.length).toBe(12);
  });

  it.each(GRAPH)('%s says an organization admin installs it, and quotes Atlassian', (a) => {
    for (const p of pages(a)) {
      expect(read(p), p).toMatch(/organization admin/);
      expect(read(p), p).toContain(QUOTE);
      expect(sentences(read(p)).filter((s) => /install/i.test(s) && SITE_ADMIN.test(s)), p).toEqual([]);
    }
    expect(pages(a).length).toBeGreaterThanOrEqual(4);
    // the judge guide's first step, where the person is told which account to use
    const first = /^1\. Open the install(ation)? link.*$/m.exec(read(`apps/${a}/JUDGES.md`))?.[0] ?? '';
    expect(first).toContain('organization admin');
  });

  it.each(APPS.filter((a) => !GRAPH.includes(a)))('%s still says a site admin', (a) => {
    const needs = read(`docs/submission/${a}/devpost.md`).split('\n').find((l) => l.startsWith('**What the site needs:**')) ?? '';
    expect(needs).toContain('site admin');
    for (const p of pages(a)) expect(read(p), p).not.toContain(QUOTE);
  });
});
