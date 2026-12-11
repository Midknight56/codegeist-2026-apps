import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

// What each site call needs, read from Atlassian's own API description (swagger-v3.v3.json, 7 Dec 2026).
const NEEDS: [string, string][] = [
  ['/rest/api/3/myself', 'read:jira-user'],
  ['/rest/api/3/user/groups', 'read:jira-user'],
  ['/rest/api/3/user/bulk', 'read:jira-user'],
  ['/rest/api/3/mypermissions', 'read:jira-work'],
  ['/rest/api/3/search/jql', 'read:jira-work'],
];

const app = join(dirname(fileURLToPath(import.meta.url)), '..');
const server = readdirSync(join(app, 'server')).map((f) => readFileSync(join(app, 'server', f), 'utf8')).join('\n');
const manifest = readFileSync(join(app, 'manifest.yml'), 'utf8').replace(/\r/g, '');
const scopes = [...manifest.split('\n  scopes:\n')[1].split('\napp:')[0].matchAll(/- (\S+)/g)].map((m) => m[1]);

describe('every call the server makes has its permission in the manifest', () => {
  it('asks for what it calls', () => {
    const missing = NEEDS.filter(([path, scope]) => server.includes(path) && !scopes.includes(scope));
    expect(missing).toEqual([]);
  });
});
