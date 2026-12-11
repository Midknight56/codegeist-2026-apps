// Round 39: the privacy page says exactly what ticket text the app reads. It said "Ticket titles and descriptions are not
// read", while the sample read each ticket's title (summary) twice: once with no need (listing ids), once to make sure a
// ticket is still the sample's own before "Remove the sample" deletes it.
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const app = path.join(__dirname, '..');
const server = ['index.ts', 'sample.ts', 'core.ts'].map((f) => [f, fs.readFileSync(path.join(app, 'server', f), 'utf8')] as const);
const privacy = fs.readFileSync(path.join(app, '..', '..', 'docs/submission/between-queues/privacy.md'), 'utf8');
const listing = fs.readFileSync(path.join(app, '..', '..', 'docs/submission/between-queues/listing.md'), 'utf8');

describe('round 39: the privacy page matches the ticket text the app reads', () => {
  it('the app asks Jira for a ticket title in one place only: the sample removal guard', () => {
    const asks: string[] = [];
    for (const [f, s] of server) {
      for (const m of s.matchAll(/fields:\s*\[([^\]]*)\]/g)) if (/summary|description|comment/.test(m[1]!)) asks.push(`${f}: fields [${m[1]}]`);
      for (const m of s.matchAll(/fields=([a-z,]+)/g)) if (/summary|description|comment/.test(m[1]!)) asks.push(`${f}: fields=${m[1]}`);
    }
    expect(asks).toEqual(['index.ts: fields=summary,project']);
  });
  it('privacy.md says that read, and that the title is not stored', () => {
    expect(privacy).not.toContain('Ticket titles and descriptions are not read.');
    expect(privacy).toContain('the title of each ticket the sample made');
    expect(privacy).toContain('It does not store that title.');
  });
  it('privacy.md names what a filter edit run keeps: the filter name and the editor\'s display name', () => {
    expect(privacy).toMatch(/display name of the person who edited/);
  });
  it('the listing permission rows say the same reads', () => {
    expect(listing).toMatch(/\| `read:jira-work` \|[^\n]*title of each ticket the sample made/);
    expect(listing).toMatch(/\| `read:jira-user` \|[^\n]*display name of the person who edited/);
  });
});
