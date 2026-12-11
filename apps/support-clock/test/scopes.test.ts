// Every REST call the server makes needs its scope in the manifest (read from Atlassian's published API file, swagger-v3).
// A self check runs as the app and can miss this; a person would get "403 scope does not match".
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const root = path.join(__dirname, '..');
const server = ['server', 'src'].flatMap((d) => (fs.existsSync(path.join(root, d)) ? fs.readdirSync(path.join(root, d)).filter((f) => f.endsWith('.ts') || f === 'index.js').map((f) => fs.readFileSync(path.join(root, d, f), 'utf8')) : [])).join('\n');
const manifest = fs.readFileSync(path.join(root, 'manifest.yml'), 'utf8');
const has = (scope: string) => new RegExp(`- ['"]?${scope}['"]?\\s*$`, 'm').test(manifest);

describe('the manifest asks for what the server calls', () => {
  it.each([
    [/\/rest\/api\/3\/myself/, 'read:jira-user'],
    [/\/rest\/api\/3\/user\?accountId/, 'read:jira-user'],
    [/\/rest\/api\/3\/version\b|route`\/rest\/api\/3\/version/, 'manage:jira-project'],
    [/'POST', route`\/rest\/api\/3\/project`|'DELETE', route`\/rest\/api\/3\/project\/\$\{[^}]+\}\?enableUndo/, 'manage:jira-configuration'],
    [/'POST', route`\/rest\/api\/3\/issue/, 'write:jira-work'],
  ])('%s needs %s', (call, scope) => {
    if (call.test(server)) expect(has(scope), `${scope} is missing`).toBe(true);
  });
});

describe('the platform limits of the manifest', () => {
  it('every action description is at most 255 characters', () => {
    const all = manifest.split(/\r?\n/).map((l) => /^\s+description: "(.*)"$/.exec(l)?.[1]).filter((d): d is string => d !== undefined);
    expect(all.length).toBeGreaterThan(8);
    expect(all.filter((d) => d.length > 255)).toEqual([]);
  });
});

describe('the app stores names, so it reports them every week', () => {
  it('asks for the report scope and runs the report on a weekly trigger', () => {
    expect(has('report:personal-data')).toBe(true);
    expect(manifest).toMatch(/scheduledTrigger:[\s\S]*function: erase-fn[\s\S]*interval: week/);
    expect(manifest).toMatch(/key: erase-fn\s+handler: index\.eraseClosedAccounts/);
  });
});

describe('every GraphQL text in the server has the operation name the gateway asks for', () => {
  it('starts "query midknight_..." or "mutation midknight_..."', () => {
    const source = ['server', 'src'].flatMap((d) => (fs.existsSync(path.join(root, d)) ? fs.readdirSync(path.join(root, d)).filter((f) => f.endsWith('.ts') || (d === 'src' && f === 'index.js' && !fs.existsSync(path.join(root, 'server', 'index.ts')))).map((f) => fs.readFileSync(path.join(root, d, f), 'utf8')) : [])).join('\n');
    const texts = [...source.matchAll(/`\s*(?:query|mutation|subscription)\b[^`]*\{[^`]*`/g)].map((m) => m[0]);
    expect(texts.length).toBeGreaterThan(0);
    expect(texts.filter((t) => !/^`\s*(query|mutation)\s+midknight_[A-Za-z0-9]{4,80}\b/.test(t))).toEqual([]);
  });
});

describe('the daily run is in the manifest', () => {
  it('runs once a day', () => {
    expect(manifest).toMatch(/function: daily-fn\s+interval: day/);
    expect(manifest).toMatch(/key: daily-fn\s+handler: index\.dailyRun/);
  });
});

describe('the app holds no test hook', () => {
  it('has no web trigger in its manifest; the development script adds one and the strip script takes it out again', async () => {
    expect(manifest).not.toMatch(/webtrigger/);
    const { addSelftest } = await import('../scripts/add-selftest.mjs');
    const { stripSelftest } = await import('../scripts/strip-selftest.mjs');
    const dev = addSelftest(manifest);
    expect(dev).toContain('webtrigger');
    expect(dev).toContain('index.selfcheck');
    expect(stripSelftest(dev)).not.toContain('webtrigger');
    expect(stripSelftest(dev)).not.toContain('index.selfcheck');
  });
});
