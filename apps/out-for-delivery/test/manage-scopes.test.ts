// Rule 39: the two "manage" scopes (manage:jira-configuration, manage:jira-project) are reached only from four places,
// each behind a Jira administrator check: the panel hint (fieldHint), Settings "Check its screens" (fieldScreens),
// Settings "Add to N screens" (addFieldToScreens), and the starter project (createStarter, removeStarter, fieldOnStarter).
// The development self check (proof) also reaches them; its web trigger is only in development deploys.
// Which call needs which scope is read from Atlassian's published API file (swagger-v3), 9 Dec 2026.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(__dirname, '..');
const source = readFileSync(join(root, 'server/index.ts'), 'utf8');
const manifest = readFileSync(join(root, 'manifest.yml'), 'utf8');

const MANAGE_CALLS = [
  /jroute`\/rest\/api\/3\/issuetypescreenscheme\//,
  /jroute`\/rest\/api\/3\/screenscheme\?/,
  /jroute`\/rest\/api\/3\/screens[?/]/,
  /'POST', jroute`\/rest\/api\/3\/project`/,
  /'DELETE', jroute`\/rest\/api\/3\/project\/\$\{[^}]+\}\?enableUndo/,
  /jroute`\/rest\/api\/3\/field\/\$\{[^}]+\}\/context`/,
];

/** Top level blocks of the server: define('name', ...) and (export) (async) function name, each up to the next one. */
export function blocks(text: string): { name: string; entry: boolean; body: string }[] {
  const starts = [...text.matchAll(/^(?:define\('(\w+)'|(export )?(?:async )?function (\w+))/gm)].map((m) => ({ at: m.index!, name: m[1] ?? m[3], entry: !!(m[1] || m[2]) }));
  return starts.map((s, i) => ({ name: s.name, entry: s.entry, body: text.slice(s.at, starts[i + 1]?.at ?? text.length) }));
}
/** The blocks that hold a manage-scope call, and every block that reaches them, up to the entry points. */
export function reach(text: string): { holders: string[]; entries: Map<string, string[]> } {
  const all = blocks(text);
  const holders = all.filter((b) => MANAGE_CALLS.some((c) => c.test(b.body))).map((b) => b.name);
  const entries = new Map<string, string[]>();
  const seen = new Set<string>();
  const walk = (name: string, path: string[]) => {
    if (seen.has(`${name}<${path.join('<')}`)) return;
    seen.add(`${name}<${path.join('<')}`);
    // a resolver (define) or an exported function is an entry point: Forge can call it from outside
    const callers = all.filter((b) => b.name !== name && new RegExp(`\\b${name}\\(`).test(b.body)).map((b) => b.name);
    if (!callers.length || all.find((b) => b.name === name)?.entry) entries.set(name, [...(entries.get(name) ?? []), ...path]);
    for (const c of callers) walk(c, [...path, name]);
  };
  holders.forEach((h) => walk(h, []));
  return { holders, entries };
}

describe('rule 39: the manage scopes are reached only from the four admin places', () => {
  const { holders, entries } = reach(source);
  const body = (n: string) => blocks(source).find((b) => b.name === n)?.body ?? '';

  it('only these functions make a manage-scope call', () => {
    expect([...new Set(holders)].sort()).toEqual(['createStarter', 'fieldTest', 'removeStarter', 'screenPorts']);
  });
  it('only these entry points reach one', () => {
    expect([...entries.keys()].sort()).toEqual(['addFieldToScreens', 'createStarter', 'fieldScreens', 'getItem', 'proof', 'removeStarter']);
  });
  it('every Settings and starter entry point checks for a Jira administrator first', () => {
    for (const n of ['addFieldToScreens', 'createStarter', 'fieldScreens', 'removeStarter']) {
      expect(body(n).split('\n').slice(0, 3).join('\n'), n).toMatch(/^\s*await requireAdmin\(/m);
    }
  });
  it('the panel (getItem) reaches them only through fieldHint, which stops for anyone but an administrator', () => {
    expect(entries.get('getItem')).toContain('fieldHint');
    expect(body('fieldHint')).toMatch(/const admin = await isAdmin\(who\);\s*if \(!admin\) return null;/);
  });
  it('the self check is reached only through the web trigger, which the published manifest does not have', () => {
    expect(entries.get('proof')).toBeDefined();
    expect(manifest).not.toMatch(/webtrigger/);
  });
  it('fails when a new path reaches a manage-scope call', () => {
    const extra = source + "\ndefine('sneaky', async () => { await jira('app', 'POST', jroute`/rest/api/3/project`, {}); });\n";
    expect([...reach(extra).entries.keys()]).toContain('sneaky');
  });
});
