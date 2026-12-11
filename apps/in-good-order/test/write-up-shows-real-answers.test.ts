// The table in the write-up of messages taken and refused is what the code answers for the sample request.
import { beforeAll, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { checkReword, DEFAULT_SETTINGS, HARLOW_SLOTS, testRequest } from '@cg/engine-in-good-order';
import { buildMessage } from '@cg/engine-in-good-order/src/message';
import { decodeImage } from '@cg/engine-in-good-order/src/decode';
import { harlowFiles } from '@cg/engine-in-good-order/fixtures/sample';

const post = readFileSync(new URL('../../../docs/submission/in-good-order/devpost.md', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
// The table of messages and the nine reasons are in their own file in the submission folder, so the write-up says each thing once.
const answers = readFileSync(new URL('../../../docs/submission/in-good-order/ANSWERS.md', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const OWN_WORDS = 'Could you send id-front.jpg again (it is too blurred), bank-letter.pdf (page 2 is blank) and contract.pdf without the password?';

let report: any;
beforeAll(async () => {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  report = await testRequest(harlowFiles(), HARLOW_SLOTS, { pdfjs, settings: DEFAULT_SETTINGS, seen: [], decode: decodeImage });
}, 60_000);
const refused = (text: string) => { const c = checkReword(text, report); return c.ok ? [] : c.reasons; };

describe('each row of the table', () => {
  it('"Everything looks fine" is refused, and the write-up lists every reason the code gave, in order', () => {
    const r = refused('Everything looks fine, thank you!');
    expect(answers).toContain(`| "Everything looks fine, thank you!" | Refused, with ${r.length} reasons (listed below the table) |`);
    expect(answers).toContain(`The ${r.length} reasons it gave for "Everything looks fine, thank you!", in order:`);
    r.forEach((reason, i) => expect(answers).toContain(`${i + 1}. ${reason}\n`));
    expect(r[0]).toBe('It says the documents are fine, but some do not pass');
  });
  it('a wrong page number', () => {
    const r = refused(buildMessage(report).replace('page 2 is blank', 'page 3 is blank'));
    expect(r).toHaveLength(1);
    expect(answers).toContain(`| The right message, but "page 3 is blank" | Refused: "${r[0]}" |`);
  });
  it('a reason moved to the wrong file', () => {
    const r = refused(buildMessage(report).replace('contract.pdf: locked with a password', 'contract.pdf: page 2 is blank'));
    expect(answers).toContain(`| The right message with the contract's reason swapped for "page 2 is blank" | Refused: "${r[0]}" |`);
  });
  it('one file left out', () => {
    const r = refused(buildMessage(report).replace(/^contract\.pdf.*\n/m, ''));
    expect(answers).toContain(`| The right message with the contract line dropped | Refused: "${r[0]}" |`);
  });
  it('the same in French, with the wrong page', () => {
    const r = refused('Merci de renvoyer id-front.jpg (la photo est floue), bank-letter.pdf (la page 3 est vide) et contract.pdf (protégé par un mot de passe).');
    expect(r).toHaveLength(1);
    expect(answers).toContain(`| The same in French, with "la page 3 est vide" | Refused: "${r[0]}" |`);
  });
  it('their own words with every fact kept', () => {
    expect(refused(OWN_WORDS)).toEqual([]);
    expect(answers).toContain(`| "${OWN_WORDS}" | Taken |`);
  });
});

describe('what the checks are said to do', () => {
  it('counts the ones that can fail a file apart from the one that only tells', () => {
    expect(post).not.toContain('up to 10 checks');
    expect(post).toContain('9 checks can fail a file');
  });
  it('gives a published figure about files closed for being incomplete, with the counts its results file holds', () => {
    const file = readFileSync(new URL('./REAL-INCOMPLETE-FILES.md', import.meta.url), 'utf8');
    for (const n of ['581,940', '10,781,992', '5.40%']) expect(file).toContain(n);
    // The US mortgage figure stays in the results file as context, and is not in the write-up.
    expect(post).not.toMatch(/mortgage|581,940/);
    const impact = post.slice(post.indexOf('### Potential Impact'), post.indexOf('### Innovation/Idea'));
    const chase = JSON.parse(readFileSync(new URL('./real-chase-days.json', import.meta.url), 'utf8'));
    expect(impact.startsWith('### Potential Impact\n\nA proxy, not a document desk:')).toBe(true);
    expect(impact).toContain(`${chase.stays} waits for the reporter to send what was asked (${chase.issues} work items`);
    expect(impact).toContain(`took a median of ${chase.medianDays} days, and a quarter took ${chase.p75Days} days or more`);
    expect(impact).toContain('https://www.thinkhdi.com/library/supportworld/2017/metric-of-month-service-desk-cost-per-ticket');
    expect(impact).toContain('$10 to $25 for a 10-minute service desk ticket');
    expect(impact).toContain('Counting one chase as one contact is our assumption.');
    expect(file).toContain(`${chase.stays} stays on ${chase.issues} work items: median ${chase.medianDays} days`);
    expect(JSON.stringify(chase)).not.toMatch(/SERVER-\d+/);
  });
  it('splits Technological into three short points with no repository paths', () => {
    const part = post.slice(post.indexOf('### Technological Implementation'), post.indexOf('### Design'));
    expect(part.match(/^- \*\*/gm)?.length).toBe(3);
    expect(part).not.toMatch(/packages\/engines|apps\/in-good-order/);
    expect(part.split(/\s+/).length).toBeLessThan(310);
  });
  it('the Design part names every state and says why it was chosen', () => {
    const part = post.slice(post.indexOf('### Design'), post.indexOf('### Potential Impact'));
    for (const w of ['Agent, on the request', 'Customer, on the portal', 'Admin', 'Empty', 'Override', 'All green', 'written reason', 'because']) expect(part).toContain(w);
  });
  it('names the pattern and how another builder reuses it', () => {
    expect(post).toContain('the assistant proposes, code decides');
    expect(post).toContain('copy it with three parts');
  });
  it('says what the message guard does not catch', () => {
    expect(post).toContain('Set B, 40 sentences written later in other voices: 1 got through on its first run');
    expect(post).toContain('in a language other than the five');
  });
  it('keeps the table of answers in its own file, named in the write-up', () => {
    expect(post).toContain('`ANSWERS.md`');
    expect(answers).toContain('| A message offered to the app |');
  });
});

describe('the top of the write-up is short and plain', () => {
  const top = post.slice(0, post.indexOf('## Judging criteria at a glance')).replace(/^!\[.*\]\(.*\)\n/gm, '');
  it('is about 150 words, with no file name, picture number or section number', () => {
    // Raised 10 Dec 2026: the try path now says what the site needs (the hackathon manager asked entrants to list it).
    expect(top.split(/\s+/).length).toBeLessThan(210);
    expect(top).not.toMatch(/\.(md|png|json|ts)\b|\b\d\d-[a-z-]+\.png|section \d/i);
  });
  it('has one example, what it costs, who it is for and how to try it', () => {
    for (const w of ['bank letter', 'costs', '**For:**', '**Try it:**']) expect(top).toContain(w);
  });
  it('the criteria are one short paragraph each, then the proof for judges', () => {
    const glance = post.slice(post.indexOf('## Judging criteria at a glance'), post.indexOf('## Proof for judges'));
    for (const c of ['Technological Implementation', 'Design', 'Potential Impact', 'Innovation/Idea', 'Presentation']) expect(glance).toContain(`**${c}.**`);
    for (const para of glance.split('\n\n').filter((x) => x.startsWith('**'))) expect(para.split(/\s+/).length).toBeLessThan(45);
  });
});

describe('the limits screen is short until the admin asks for more', () => {
  const admin = readFileSync(new URL('../static/ui/src/Admin.tsx', import.meta.url), 'utf8');
  it('puts every limit under Advanced, after one plain sentence', () => {
    expect(admin).toContain('The defaults suit most desks. Open Advanced only if');
    expect(admin.indexOf('<summary>Advanced: change the limits</summary>')).toBeLessThan(admin.indexOf('{GROUPS.map('));
    expect(admin.indexOf('</details>')).toBeGreaterThan(admin.indexOf('Save the limits'));
  });
});

describe('the file view says only what a judge needs', () => {
  const detail = readFileSync(new URL('../static/ui/src/FileDetail.tsx', import.meta.url), 'utf8');
  const panel = readFileSync(new URL('../static/ui/src/Panel.tsx', import.meta.url), 'utf8');
  it('hides the three quiet rows when they pass, and calls a sharp pass "sharp enough by score"', () => {
    expect(detail).toContain("const QUIET = new Set(['T7', 'T8', 'T9']);");
    expect(detail).toContain("file.results.filter((r) => !(QUIET.has(r.id) && r.status === 'pass'))");
    expect(detail).toContain("'sharp enough by score'");
  });
  it('hides "For you to know" when every required document passes', () => {
    expect(panel).toContain('r && !(state.lock && state.lock.ok) && r.files.some((f) => f.infos.length > 0)');
  });
});

describe('a failed call shows plain words, not the platform text', () => {
  it('drops the platform prefix and shows the fair use line as a notice, not as a red fault', async () => {
    const { plainError, bannerOf, FAIR_USE_FULL } = await import('../static/ui/src/copy');
    expect(plainError(new Error(`There was an error invoking the function - ${FAIR_USE_FULL}`))).toBe(FAIR_USE_FULL);
    expect(bannerOf(FAIR_USE_FULL)).toBe('banner info');
    expect(plainError(new Error('There was an error invoking the function - The file is gone'))).toBe('The file is gone');
    expect(plainError(new Error('No request is open'))).toBe('No request is open');
  });
  it('the panel uses it for every failed call', () => {
    const panel = readFileSync(new URL('../static/ui/src/Panel.tsx', import.meta.url), 'utf8');
    expect(panel).not.toContain('setError(String(e?.message ?? e))');
    expect(panel.match(/setError\(plainError\(e\)\)/g)?.length).toBe(4);
  });
});
