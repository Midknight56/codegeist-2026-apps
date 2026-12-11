// The texts say no more than the code does, and nothing other than the code and the other texts say.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { HOSTS } from '../server/reader';

const root = join(__dirname, '..', '..', '..');
const read = (p: string) => readFileSync(join(root, p), 'utf8').replace(/\r\n/g, '\n');
const sub = (f: string) => read(`docs/submission/out-for-delivery/${f}`);
const app = (f: string) => read(`apps/out-for-delivery/${f}`);

describe('cross read: the texts say what the code does', () => {
  it('never says the cap keeps the app inside the free tier at any size', () => {
    expect(sub('devpost.md')).not.toContain("stays inside Forge's free tier");
    expect(sub('devpost.md')).toContain('about 331 sites that use their whole cap');
  });
  it('gives the words each refused link really gets', () => {
    expect(sub('JUDGES-MORE.md')).toContain('"Not tracked. Only public links can be tracked."');
    expect(sub('JUDGES-MORE.md')).toMatch(/does not exist[\s\S]{0,120}"Not tracked\. Not found: .*Check the number\."/);
  });
  it('does not show or say that the app put a flag on a work item', () => {
    expect(sub('gallery/CAPTIONS.md')).not.toContain('the app flagged it');
    expect(app('scripts/gallery-shots.mjs')).not.toContain('the app flagged it');
    // the flag in that run was put on by the run's own setup, so its row is not drawn as a thing the app does
    expect(app('scripts/workitem-still.mjs')).toContain("h.field === 'Flagged' && !h.from");
    expect(app('scripts/test-run.mjs')).toContain('the run put the flag on first');
  });
  it('names every outside host the app may call, in the privacy page and the listing', () => {
    for (const host of HOSTS) {
      expect(sub('privacy.md'), host).toContain(host);
      expect(sub('listing/listing.md'), host).toContain(`| \`${host}\` |`);
    }
    expect(sub('privacy.md')).toContain('six public services');
  });
  it('says the field can go on any company managed project, not only the starter', () => {
    expect(sub('listing/listing.md')).not.toContain("field on the starter project's own screens");
    expect(sub('listing/listing.md')).toMatch(/`manage:jira-project` \|.*company managed project/);
  });
  it('points at the lines that save an account id', () => {
    const proof = sub('privacy.md').split('\n')[1];
    for (const [, file, line] of proof.matchAll(/apps\/out-for-delivery\/(server\/\w+\.ts):(\d+)/g)) {
      const text = app(file).split('\n')[Number(line) - 1];
      expect(text, `${file}:${line}`).toMatch(/by: input\.by|od:accounts|od:pres:/);
    }
    expect([...proof.matchAll(/server\/\w+\.ts:\d+/g)].length).toBe(3);
  });
  it('tells the agent the verdict the tool gives for an open issue', () => {
    const skill = app('skills/wait-or-work-around/SKILL.md');
    expect(skill).toContain('"Likely a long wait" on an issue open over 30 days');
    expect(skill).not.toContain('"Work around" on an issue open over 30 days');
    expect(skill).toContain('"Work around" is given only when');
  });
  it('plans the film with the message the starter really gives', ({ skip }) => {
    skip(!existsSync(join(root, 'docs/submission/out-for-delivery/FILM.md')), 'needs docs/submission/out-for-delivery/FILM.md, a working file that is not in the public copy');
    expect(sub('FILM.md')).toContain('Created OFDS with 4 work items');
    expect(sub('FILM.md')).toContain('OFDS-1 and OFDS-2 were woken now');
  });
  it('gives one tagline, and the count out of the issues that could be read', ({ skip }) => {
    skip(!existsSync(join(root, 'docs/submission/out-for-delivery/PAGE-CHECK.md')), 'needs docs/submission/out-for-delivery/PAGE-CHECK.md, a working file that is not in the public copy');
    const line = sub('PAGE-CHECK.md').split('## Devpost tagline')[1].trim().split('\n')[0];
    expect(sub('listing/listing.md')).toContain(line);
    expect(sub('listing/listing.md')).not.toContain('Of 851 open GitHub issues');
  });
  it('says what happens past the cap to a link that was never read, and what is counted', () => {
    expect(sub('help.md')).toContain('A link you paste that the app never read is refused with the same line.');
    expect(sub('JUDGES-MORE.md')).toContain('A pasted link never read before is refused with the same line.');
    expect(sub('privacy.md')).toContain('a monthly count of the server time your site used');
  });
});
