import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

// What each site call needs, read from Atlassian's own API description (swagger-v3.v3.json, 7 Dec 2026).
const NEEDS: [string, string][] = [
  ['/rest/api/3/myself', 'read:jira-user'],
  ['/rest/api/3/user/search', 'read:jira-user'],
  ['/rest/api/3/mypermissions', 'read:jira-work'],
  ['/rest/api/3/project/search', 'read:jira-work'],
  ['/rest/api/3/project/${key}', 'read:jira-work'],
  ['/rest/api/3/issue/${key}?fields=status,comment', 'read:jira-work'],
  ['/rest/api/3/issue`', 'write:jira-work'],
  ['/wiki/api/v2/', 'read:page:confluence'],
  ['requestTeamworkGraph', 'read:graph:page:confluence'],
];

const app = join(dirname(fileURLToPath(import.meta.url)), '..');
const server = readdirSync(join(app, 'server')).map((f) => readFileSync(join(app, 'server', f), 'utf8')).join('\n');
const manifest = readFileSync(join(app, 'manifest.yml'), 'utf8').replace(/\r/g, '');
const scopes = [...manifest.split('\n  scopes:\n')[1].split('\napp:')[0].matchAll(/- (\S+)/g)].map((m) => m[1]);

describe('every call the server makes has its permission in the manifest', () => {
  it('asks for what it calls', () => {
    const missing = NEEDS.filter(([path, scope]) => server.includes(path) && !scopes.includes(scope));
    expect(missing).toEqual([]);
    // the list names real calls only, so it cannot rot unseen
    expect(NEEDS.filter(([path]) => !server.includes(path))).toEqual([]);
  });
});
