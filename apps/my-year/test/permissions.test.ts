// Every call the app makes is covered by a permission it asks for. A call that is not covered answers 401 on a real site, and a person
// is then asked to "Allow access" again and again, because allowing cannot give what the app never asked for.
// api-scopes.json holds the scopes Atlassian's published API descriptions ask for, for each call (read 8 December 2026).
import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import table from './api-scopes.json';

const here = (p: string) => new URL(p, import.meta.url);
const manifest = readFileSync(here('../manifest.yml'), 'utf8').replace(/\r\n/g, '\n');
const asked = new Set([...manifest.split('\n  scopes:\n')[1].split('\napp:')[0].matchAll(/^ {4}- (\S+)$/gm)].map((m) => m[1]));

/** "GET /rest/api/3/issue/{}" for every call written in the app's own code. */
function calls(): string[] {
  const out = new Set<string>();
  for (const f of readdirSync(here('../src/'))) {
    if (!f.endsWith('.ts') || f.includes('selftest')) continue;
    const text = readFileSync(here(`../src/${f}`), 'utf8').replace(/\r\n/g, '\n');
    for (const m of text.matchAll(/route`(\/(?:rest|wiki)\/[^`]*)`/g)) {
      const tail = text.slice(m.index! + m[0].length, m.index! + m[0].length + 300).split(';\n')[0].split('route`')[0];
      const said = tail.match(/method: '([A-Z]+)'|, '(POST|PUT|DELETE)'\)/);
      out.add(`${said ? said[1] ?? said[2] : 'GET'} ${m[1].split('?')[0].replace(/\$\{[^}]*\}/g, '{}')}`);
    }
  }
  return [...out].sort();
}

describe('permissions', () => {
  it('finds the calls', () => {
    expect(calls().length).toBeGreaterThan(5);
  });
  it('every call is in the list, so a new one is looked up before it ships', () => {
    expect(calls().filter((c) => !(c in table))).toEqual([]);
  });
  it('every call is covered by a permission the app asks for', () => {
    const uncovered = calls().flatMap((c) => ((table as Record<string, string[]>)[c] ?? []).filter((s) => !asked.has(s)).map((s) => `${c} needs ${s}`));
    expect(uncovered).toEqual([]);
  });
});
