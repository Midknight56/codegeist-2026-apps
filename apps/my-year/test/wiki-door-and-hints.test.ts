// The app opens from the wiki, and a hint when a sentence does not speak of the work it cites.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { checkDraftText, checkSection, sampleYear } from '@cg/engine-my-year';
// @ts-expect-error a plain script
import { listingManifest } from '../../../tools/listing-manifest-bz.mjs';

const sam = sampleYear();
const work = sam.template[0];
const read = (f: string) => readFileSync(`apps/my-year/${f}`, 'utf8').replace(/\r\n/g, '\n');
const item = sam.ledger.items.find((i) => i.id === 'SAM-106')!;
const hints = (text: string) => (checkSection(text, work, sam.ledger).hints ?? []).map((h) => h.hint);

describe('My Year opens from Confluence too', () => {
  it('has a page there, and the Jira only copy does not', () => {
    const m = read('manifest.yml');
    expect(m).toMatch(/confluence:globalPage:\n    - key: my-year-confluence-page\n/);
    const copy = listingManifest('my-year', m, read('listing.app-id'));
    expect(copy).not.toMatch(/confluence/i);
    expect(copy).toContain('jira:globalPage:');
  });
});

describe('a hint when the words and the mark do not meet', () => {
  it(`says so when nothing in the sentence is about "${item.title}"`, () => {
    expect(hints('I delivered the payment gateway migration [SAM-106].')).toEqual([`Nothing here matches the title of SAM-106, "${item.title}". Check that it is the right mark.`]);
  });
  it('is a hint, not a refusal', () => expect(checkSection('I delivered the payment gateway migration [SAM-106].', work, sam.ledger).ok).toBe(true));
  it.each([
    `I delivered the ${item.title} [SAM-106].`,
    `I reworked the ${item.title.split(' ')[0]} work [SAM-106].`,
    'I delivered it [SAM-106].',
    'I finished 143 things this year [SAM-106].',
  ])('is quiet for: %s', (text) => expect(hints(text)).toEqual([]));
  it('the agent gets it too; the sample achievements have none, and what a person learned is marked as theirs to say', () => {
    const out = checkDraftText('I delivered the payment gateway migration [SAM-106].', sam.template, 'achievements', sam.ledger, sam.ledger.person) as any;
    expect(out.hints.length).toBe(1);
    const of = (id: string) => checkSection(sam.draft.sections[id], sam.template.find((s) => s.id === id)!, sam.ledger).hints ?? [];
    expect(of('achievements')).toEqual([]);
    expect(of('skills')[0].hint).toContain('The work does not say');
  });
  it('shows under the sentence', () => expect(read('static/ui/src/Tabs.tsx')).toContain('hinted.get(s)'));
});

describe('a sentence whose item and numbers hold, with words only the person can vouch for', () => {
  it('the agent is told which sentences are linked, and the screen shows one plain state, "Backed by your work", with the detail in its hover', () => {
    const text = `I attached a document about the problem to ${item.title} [SAM-106].`;
    const out = checkDraftText(text, sam.template, 'achievements', sam.ledger, sam.ledger.person) as any;
    expect(out.ok).toBe(true);
    expect(out.linked).toEqual([text]);
    expect(read('static/ui/src/Tabs.tsx')).toContain("hinted.has(s) ? 'Needs a look' : linked.has(s) || marksIn(s).length ? 'Backed by your work' : 'Your view'");
    expect(read('src/actions.ts')).toContain('"linked" lists sentences');
  });
});
