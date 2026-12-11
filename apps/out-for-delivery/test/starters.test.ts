// The agent's conversation starters are what a judge presses first. A starter with a link must reach the route action:
// in the live chat (film take 5, 10 Dec 2026) the starter "Where is the fix for <link>?" became a link card whose address
// took the "?", and the agent listed the week's arrivals instead of the route.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { linkIn } from '@cg/engine-out-for-delivery';

const manifest = readFileSync(resolve(__dirname, '..', 'manifest.yml'), 'utf8');
const block = manifest.slice(manifest.indexOf('conversationStarters:'), manifest.indexOf('actions:', manifest.indexOf('conversationStarters:')));
const starters = [...block.matchAll(/^\s+- "(.*)"$/gm)].map((m) => m[1]);

describe('the agent starters', () => {
  it('are read from the manifest', () => {
    expect(starters.length).toBeGreaterThanOrEqual(3);
  });

  // Production, 10 Dec 2026: a starter's address became a card, and Rovo gave the action "<redacted URL>". A starter names
  // its link with no address, and the app reads that form.
  it('hold no web address', () => {
    for (const s of starters) expect(s, s).not.toMatch(/https?:\/\/|\b[a-z0-9-]+\.(?:com|org|dev)\//i);
  });

  it('ask for the route of an issue the route action reads', () => {
    expect(starters).toContain('Show the route of pydantic/pydantic issue 13993');
    expect(linkIn('Show the route of pydantic/pydantic issue 13993')).toBe('https://github.com/pydantic/pydantic/issues/13993');
  });
});

// Production, 11 Dec 2026 (film take ofd10): asked to tell OFDS-3 "the fix is out in version 9.9", the agent wrote its own
// note with the right version and showed it for review, so the note check never ran. The person's own words go to the
// action as written; the action checks them.
describe('the agent prompt', () => {
  const prompt = manifest.slice(manifest.indexOf('prompt: |'), manifest.indexOf('conversationStarters:'));
  it("sends a person's own note words to post_tracking_note as written, never corrected", () => {
    expect(prompt).toMatch(/words of a note[^\n]*as written[^\n]*post_tracking_note/);
    expect(prompt).toMatch(/Never correct (them|those words)/);
  });
  // the same take: the link went in as an address, and the review card showed it as a preview with the host's logo
  it('gives post_tracking_note its link as owner/repo issue N, not as an address', () => {
    expect(prompt).toMatch(/post_tracking_note, write the link as owner\/repo issue N/);
  });
});
