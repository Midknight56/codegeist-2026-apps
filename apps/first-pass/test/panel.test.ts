// The panel on a work item: what this work item does to its release.
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { emptyState, panelFacts } from '../static/desk/src/model';

const root = path.join(__dirname, '..');
const manifest = fs.readFileSync(path.join(root, 'manifest.yml'), 'utf8');
const app = fs.readFileSync(path.join(root, 'static', 'desk', 'src', 'App.tsx'), 'utf8');
const state = () => { const s = emptyState(); s.settings = { ...s.settings, version: '2.4.0', stores: ['google'] }; s.answers = { 'google.dataFormAds': { value: false, answeredAt: '2026-01-01T00:00:00Z' } }; return s; };

describe('what the panel says', () => {
  const items = [{ key: 'A-1', summary: 'Rewarded ads', version: '2.4.0', versions: ['2.4.0'], tags: ['ads'], done: true, resolvedAt: '2026-02-01T00:00:00Z' }];
  it('gives the stamp of the release of this work item', () => {
    const f = panelFacts(state(), items, 'A-1')!;
    expect(f.releases[0].version).toBe('2.4.0');
    expect(f.releases[0].headline).toMatch(/^Do not send|^Send it/);
  });
  it('names the store answers its tags will ask again', () => {
    const f = panelFacts(state(), items, 'A-1')!;
    expect(f.tags).toEqual(['ads']);
    expect(f.questions.length).toBeGreaterThan(0);
  });
  it('knows nothing of a work item it did not read', () => {
    expect(panelFacts(state(), items, 'A-9')).toBeNull();
  });
});

describe('the module', () => {
  it('is in the manifest and on the screen', () => {
    expect(manifest).toContain('jira:issuePanel:');
    expect(app).toContain('function IssuePanel(');
  });
});
