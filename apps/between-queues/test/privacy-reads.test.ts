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
  // the Marketplace personal data answer: the app stores account ids only (server.test.ts, "storage keeps the account id")
  it('privacy.md: a filter edit run keeps the editor\'s account id, never the name, and the name is read only to show the card', () => {
    const stores = privacy.slice(privacy.indexOf('## What it stores'), privacy.indexOf('## What leaves Atlassian'));
    expect(stores).toMatch(/the account id of the person who edited it, never their name/);
    expect(stores).not.toMatch(/display name of the person who edited/);
    expect(stores).toMatch(/It stores no display name, email address or user name\. The only people data it stores are account ids\./);
    expect(privacy).toMatch(/reads that person's display name from Jira, as the app, and does not store it/);
  });
  it('the listing permission rows say the same reads', () => {
    expect(listing).toMatch(/\| `read:jira-work` \|[^\n]*title of each ticket the sample made/);
    expect(listing).toMatch(/\| `read:jira-user` \|[^\n]*display name of the person who edited a saved filter when the card is shown\. Only the account id is stored/);
  });
});
