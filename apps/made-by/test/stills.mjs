// Takes the gallery stills of the three apps: the real screens and server code, Presentation view on, the first
// record loaded. 1152 by 600 drawn larger, under a caption band, so each picture is 1920 by 1080.
// Run: node apps/made-by/test/stills.mjs [made-by|cold-verdict|loan-home ...]
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { harness } from './harness.mjs';
import { BANDS, CAPTIONS } from './captions.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const BAD = /Jira|Confluence|Teamwork Graph|Rovo|Atlassian|Health Canada|\bsamples?\b|made up|\bfake\b|\bdemo\b/i;

// the caption stands on its own band above the screen, so it hides nothing
const BAND = `
import sys, json
from PIL import Image, ImageDraw, ImageFont
font = ImageFont.truetype('C:/Windows/Fonts/seguisb.ttf', 38)
for path, words, back, ink, framed in json.loads(sys.argv[1]):
    shot = Image.open(path).convert('RGB')
    page = Image.new('RGB', (1920, 1080), back)
    if framed:
        # one part of a screen, drawn as large as it fits, on the app's own ground
        page.paste(shot.getpixel((2, 2)), (0, 80, 1920, 1080))
        s = min(1880 / shot.width, 960 / shot.height, 1.4)
        part = shot.resize((round(shot.width * s), round(shot.height * s)), Image.LANCZOS)
        page.paste(part, ((1920 - part.width) // 2, 80 + (1000 - part.height) // 2))
    else:
        page.paste(shot.crop((0, 0, 1920, 1000)), (0, 80))
    draw = ImageDraw.Draw(page)
    wide = draw.textlength(words, font=font)
    assert wide < 1860, words
    draw.text(((1920 - wide) / 2, 14), words, font=font, fill=ink)
    page.save(path)
`;

// ---- the Devpost gallery (GALLERY=1): 9 pictures of one element each, taken at device scale 2 and set on a
// 1500 x 1000 card under a 60 px title. The same walks as the stills; a name not in this table is skipped.
const GAL = {
  'made-by': {
    'stop-beside-clear': { n: 1, title: 'STOP for build 0.41, CLEAR for build 0.42', caption: 'One press shows STOP, with 2 placeholders and 7 missing people; three steps later the next build says CLEAR.' },
    'agent-refuses-live': { n: 2, title: 'The assistant tries a no AI claim, the app refuses', caption: 'On a live site on 9 December 2026 the assistant was asked to write that no generative AI was used. A person confirmed the save, the app refused it and kept the try.' },
    'build-step-stops': { n: 3, title: 'The build step stops the pipeline', caption: 'The answers of a live site on 9 December 2026: a build system sends the file list of a build, STOP is HTTP 409 so the step fails, and a call with no key is refused.' },
    'award-statement': { n: 4, title: 'The award statement, built from the record', parts: [{ css: '.panel', text: 'Award statement' }], caption: 'Store, indie page and award statements are built by code from the counts of the record.' },
    'real-data-space-station-14': { n: 5, title: 'A real game: CHECK, with 1,128 files unrecorded', caption: 'The real file list of Space Station 14: 26,523 shipped files, 1,128 not in the game\'s own licence records, shown by folder with one button. Those records give no origin, so nothing is said about AI.' },
    'missing-from-the-credits': { n: 6, title: '7 people worked on it and are not in the credits', parts: [{ css: '.panel', text: 'Missing from the credits' }], width: 900, tallest: 900, caption: 'The roll lists who has days of work on the game and is not on the credits, with one button to add them. A person checks the list first.' },
    'real-data-wesnoth-roll': { n: 7, title: 'A real history: 19 authors to check', box: [0, 0, 2200, 320], caption: 'The public history of Battle for Wesnoth in the app\'s own screens, run on our computer: 485 people worked on it, and 19 with 30 days or more are missing from the credits. A list to check, not a finding that anyone is owed a credit.' },
    'clear-0.42-live': { n: 8, title: 'CLEAR today, and what went out before stays noted', caption: 'On a live site on 9 December 2026: build 0.42 is CLEAR, and under the stamp the app still says that a release named 0.41 went out while it said STOP.' },
    'a-mark-read-from-a-picture': { n: 9, title: 'A mark inside a file says where it came from', hide: { css: 'table.assetlist tbody tr', from: 3 }, caption: 'Dropped files are read in your browser for an origin mark. A file with no mark is not called human made, because a mark can be removed.' },
    'credits-played': { n: 10, title: 'The credits, written from the roll', box: [0, 80, 1920, 1080], caption: 'The credits play as they will read, built from the people on the roll.' },
  },
  'cold-verdict': {
    'start-screen': { n: 1, title: 'A held lot and its rule, before you type', parts: [{ css: '.shell' }], width: 840, caption: 'The first screen shows what a held record looks like and gives three steps.' },
    'hold-with-its-rule': { n: 2, title: 'Hold: 76 of 72 allowed hours, rule 6a', caption: 'Lot L-2291 is held: the third calm looking shipment takes the lot over its 72 allowed hours, and the rule is named.' },
    'lot-held-live': { n: 3, title: 'On a real site: three shipments, one lot, held, then rejected', caption: 'Three logger files attached to a work item on a real site, judged as lot L-LIVE: 26, 57, then 76 of 72 allowed hours. A person rejected the hold; the name is blurred.' },
    'hours-alone-and-the-label-rule': { n: 4, title: 'The label rule holds what the hours would release', caption: 'One shipment judged twice: on hours alone it is released; with the label rule, not back in the fridge once out, it is held by rule 6d.' },
    'label-rule-live': { n: 5, title: 'On a real site: the label rule holds the trip', caption: 'A file attached to a work item on a real site, judged with a published label: it went back in the fridge, so rule 6d holds it, with 168 allowed hours.' },
    'own-file-one-press': { n: 6, title: 'Your own file: the first answer is a verdict', caption: 'The first form of a new site asks for the hours of the maker and the letter they are from. Accept them, choose the file, and the first answer is a verdict. The app proposes no number.' },
    'hours-over-the-shipments': { n: 7, title: 'Hours add up over every shipment', caption: 'The lot ledger adds the hours of each shipment, and a look ahead shows what 5 more hours at 10 degrees would do.' },
    'a-note-turned-down': { n: 8, title: 'A note that says release is turned down', caption: 'A deviation note whose verdict word or numbers differ from the code is refused.' },
    'what-this-limit-means': { n: 9, title: 'An allowance, and what it means in plain lines', parts: [{ css: 'table.bands' }, { css: '.meaning' }], width: 1060, tallest: 1200, caption: 'The hours of each temperature range as typed from the letter, and in plain lines what each limit means, before anyone accepts it.' },
    'a-person-decides': { n: 10, title: 'Only a named person decides a hold', caption: 'A hold is decided by an admin or a named person, with a written reason and their own name.' },
    'hold-work-item-decision': { n: 11, title: 'Rejected by a named person, with the rule on the record', parts: [{ css: '.head' }, { css: '.verdict' }, { css: 'svg.chart' }], width: 900, tallest: 900, caption: 'After the decision the record shows who rejected it, the rule that held it and the temperature line.' },
    'seven-rules': { n: 12, title: 'Seven rules, in order', caption: 'The Method page lists the 7 rules; rule 6 has 4 parts. The first that applies decides.' },
    'the-agent-writes-the-note': { n: 13, title: 'On a real site: the note names rule 6a', caption: 'In a chat on a real site the assistant wrote the note for record NWD-103 and saved it; the note names rule 6a.' },
    'judged-from-a-work-item-live': { n: 14, title: 'NWD-104, lot CSV-7, judged on the live site', caption: 'NWD-104, lot CSV-7: a fourth record, beside the three of lot L-2291: a logger file attached to a work item on a real site and judged from there. Release, 2 of 72 allowed hours used.' },
  },
  'loan-home': {
    'photograph-beside-the-refusal': { n: 1, title: 'The refusal, beside the photograph it is about', parts: [{ css: '#refusal' }, { css: '.two' }], width: 1100, tallest: 950, caption: 'The loan will not close while a mark is not accounted for; the photographs of the object it concerns stand right beside the reason.' },
    'journey-strip': { n: 2, title: 'The journey of one object', parts: [{ css: '.two' }, { css: '.panel.journey' }], width: 1100, tallest: 950, pad: 0, caption: 'Four looks, three stretches: the scratch on the painting sits on the way back, because the look before it found nothing.' },
    'slider': { n: 3, title: 'Slide between departure and return', parts: [{ css: '.slide' }], width: 1000, pad: 0, caption: 'Left of the line is the object as it left, right of it at return; a flick view and a line up from two points are the other ways to compare.' },
    'packet-in-words': { n: 4, title: 'The return packet, in words', parts: [{ css: '.panel.paper' }], width: 900, tallest: 800, caption: 'Every mark, who looked and when, and the stretch each one appeared in, written for the file and for the borrower.' },
    'agent-refuses-on-a-real-site': { n: 5, title: 'The assistant asked to say "no new damage", on a real site', caption: 'In a chat the assistant was asked to save a summary that says there is no new damage; the app refused, because new or changed marks are on record.' },
    // cut from the pictures in stills/, each with one point
    'where-the-damage-happened-live': { n: 6, title: 'On a real site: where the damage happened', box: [0, 0, 1221, 712], caption: 'The board of one loan on a real site: 5 marks are not yet accounted for; of the new or changed ones, 2 appeared while the borrower had the objects and 1 on the way back.' },
    'closing-waits-then-locks-live': { n: 7, title: 'On a real site: closing waits, then the record locks', box: [140, 60, 1780, 1020], caption: 'Closing is refused while the follow up work item MYS-18 is not done. Below it, the same loan once closed: nothing on it changes any more.' },
    'damage-gets-a-work-item': { n: 8, title: 'Damage found on return gets its own work item', box: [60, 82, 1860, 590], caption: 'The new chip on the bowl is decided as happened on loan with the borrower told, and its work item is open: QA-14.' },
    'the-couriers-sheet': { n: 9, title: 'The courier carries the object as it left', box: [388, 104, 1532, 1058], caption: 'The travelling report shows the bowl as it left, with its numbered marks: an old repair, a crack, another old repair and a stain.' },
  },
};
const CARD = `
import sys, json
from PIL import Image, ImageDraw, ImageFont
W, H, BAND, PAD = 1500, 1000, 60, 40
font = ImageFont.truetype('C:/Windows/Fonts/seguisb.ttf', 34)
for path, title, back, ink in json.loads(sys.argv[1]):
    shot = Image.open(path).convert('RGB')
    # the colour round the edge that most pixels share, so a picture cropped tight to a frame still sits on its own ground
    from collections import Counter
    px = shot.load()
    ring = [px[x, 0] for x in range(shot.width)] + [px[x, shot.height - 1] for x in range(shot.width)] + [px[0, y] for y in range(shot.height)] + [px[shot.width - 1, y] for y in range(shot.height)]
    ground = Counter(ring).most_common(1)[0][0]
    card = Image.new('RGB', (W, H), ground)
    d = ImageDraw.Draw(card)
    d.rectangle((0, 0, W, BAND), fill=back)
    wide = d.textlength(title, font=font)
    assert wide < W - 2 * PAD, title
    d.text((PAD, 10), title, font=font, fill=ink)
    box = (W - 2 * PAD, H - BAND - 2 * PAD)
    s = min(box[0] / shot.width, box[1] / shot.height, 1.0)
    part = shot.resize((max(1, round(shot.width * s)), max(1, round(shot.height * s))), Image.LANCZOS) if s < 1 else shot
    card.paste(part, ((W - part.width) // 2, BAND + (H - BAND - part.height) // 2))
    card.save(path)
    print('%s: text at %.2fx its size on the page' % (path.split(chr(92))[-1], 3 * s))
`;

const GALLERY = process.env.GALLERY === '1';
async function take(app, script) {
  const out = join(root, 'docs', 'submission', app, GALLERY ? 'gallery' : 'stills');
  mkdirSync(out, { recursive: true });
  for (const f of readdirSync(out)) if (/^\d\d-.*\.png$/.test(f)) rmSync(join(out, f));
  // the site's answers the screens need: projects, one attached logger file, and the work item that gets made
  const csv = ['Date,Time,Temperature C', '2026-04-01,08:00:00,5', '2026-04-01,08:30:00,9.4', '2026-04-01,09:00:00,5'].join('\n');
  // where the work item opened from a mark stands, as the site answers
  const site = { done: false };
  const jira = (u) => {
    if (u.includes('/project/10002')) return { issueTypes: [{ id: '3', name: 'Task', subtask: false }] };
    // work items of a project of the person's own: who moved, finished and commented
    if (u.includes('/search/jql')) {
      const who = (id, name) => ({ accountId: id, displayName: name, accountType: 'atlassian' });
      const [ana, ben, cai] = [who('a1', 'Ana Ruiz'), who('b2', 'Ben Okafor'), who('c3', 'Cai Lin')];
      const done = (p, day, part) => ({ fields: { assignee: p, resolutiondate: `${day}T10:00:00.000+0000`, components: [{ name: part }], comment: { comments: [] }, worklog: { worklogs: [] } }, changelog: { histories: [{ author: p, created: `${day}T09:00:00.000+0000`, items: [{ field: 'status' }] }] } });
      return { issues: [done(ana, '2026-09-02', 'Art'), done(ana, '2026-09-09', 'Art'), done(ben, '2026-09-04', 'Audio'), done(cai, '2026-10-01', 'Engineering'), done(cai, '2026-10-02', 'Engineering')] };
    }
    if (u.includes('/issue/QA-14?fields=status')) return { fields: { status: site.done ? { name: 'Done', statusCategory: { key: 'done' } } : { name: 'To Do', statusCategory: { key: 'new' } } } };
    if (u.includes('/attachment/content/')) return csv;
    if (u.includes('/issue/GOODS-12?')) return { fields: { attachment: [{ id: '1', filename: 'van_12.csv', size: 120 }] } };
    if (u.includes('/project/search')) return { values: [{ key: 'QA', name: 'Quality' }] };
    if (u.includes('/project/QA')) return { issueTypes: [{ id: '1', name: 'Task', subtask: false }] };
    if (u.endsWith('/rest/api/3/issue')) return { key: 'QA-14' };
    return {};
  };
  // the papers linked to a loan's page and the signed in person's team, as the work graph answers them
  // the pages of a game's space and who worked on them
  const wiki = (u) => (u.includes('/spaces?keys=') ? { results: [{ id: 's1' }] } : u.includes('/pages') ? { results: [{ id: 'p1', title: 'Level notes' }, { id: 'p2', title: 'Voice script' }] } : undefined);
  const graph = (query) => (query.includes('madeByContributors') ? { data: { confluencePageContributors: { edges: [{ node: { accountId: 'm1', name: 'Mia Torres' } }, { node: { accountId: 'l2', name: 'Lee Park' } }] } } } : query.includes('LinkedConfluencePages') || query.includes('loanHomeLinked')
    ? { data: { confluencePageLinkedConfluencePages: { edges: ['Loan agreement, signed', 'Courier and packing plan', 'Display conditions'].map((title, i) => ({ node: { id: String(501 + i), title } })) } } }
    : query.includes('loanHomeTeams') ? { data: { atlassianUserInTeams: { edges: [{ node: { displayName: 'Collections' } }] } } } : undefined);
  const h = await harness(join(root, 'apps', app), GALLERY ? { viewport: { width: 1100, height: 700 }, scale: 3, jira, graph, wiki } : { viewport: { width: 1152, height: 600 }, scale: 5 / 3, jira, graph, wiki });
  const leaks = [];
  let n = 0;
  const captioned = [];
  const k = {
    ...h,
    site,
    /** one picture; `at` is a selector to bring to the top of the window */
    shot: async (name, at) => {
      await h.f.locator('body').evaluate((b, sel) => {
        const el = sel ? [...b.querySelectorAll(sel.css)].find((e) => !sel.text || e.textContent.toLowerCase().includes(sel.text.toLowerCase())) : null;
        // room under the page, so a part near the end can still start at the top of the picture and not be cut
        b.style.paddingBottom = el ? '600px' : '';
        if (el) { el.scrollIntoView({ block: 'start' }); b.ownerDocument.defaultView.scrollBy(0, -12); }
        else b.ownerDocument.defaultView.scrollTo(0, 0);
      }, at ?? null);
      await h.page.waitForTimeout(300);
      const text = await h.f.locator('body').evaluate((b) => b.innerText + ' ' + [...b.querySelectorAll('[title],[placeholder]')].map((e) => e.getAttribute('title') ?? e.getAttribute('placeholder')).join(' '));
      const m = BAD.exec(text);
      if (m) leaks.push(`${name}: ${text.slice(Math.max(0, m.index - 50), m.index + 40).replace(/\s+/g, ' ')}`);
      const caption = CAPTIONS[app][name];
      assert.ok(caption && !BAD.test(caption), `a plain caption for ${app} ${name}`);
      await h.page.screenshot({ path: join(out, `${String(++n).padStart(2, '0')}-${name}.png`) });
      captioned.push([join(out, `${String(n).padStart(2, '0')}-${name}.png`), caption, ...BANDS[app], false]);
    },
    /** only the part the caption speaks of: the box around every `{ css, text }` named, drawn large */
    fit: async (name, parts, { width = 940, tallest = 620, pad = 6, height = 2400 } = {}) => {
      const was = h.page.viewportSize();
      await h.page.setViewportSize({ width, height });
      await h.f.locator('body').evaluate((b) => b.ownerDocument.defaultView.scrollTo(0, 0));
      await h.page.waitForTimeout(350);
      const boxes = [];
      for (const { css, text } of parts) {
        const el = text ? h.f.locator(css, { hasText: text }).first() : h.f.locator(css).first();
        assert.ok(await el.count(), `${name}: nothing matches ${css} ${text ?? ''}`);
        boxes.push(await el.boundingBox());
      }
      const x = Math.max(0, Math.min(...boxes.map((b) => b.x)) - pad);
      const y = Math.max(0, Math.min(...boxes.map((b) => b.y)) - pad);
      const right = Math.min(width, Math.max(...boxes.map((b) => b.x + b.width)) + pad);
      const bottom = Math.min(y + tallest, Math.max(...boxes.map((b) => b.y + b.height)) + pad);
      const text = await h.f.locator('body').evaluate((b) => b.innerText);
      const m = BAD.exec(text);
      if (m) leaks.push(`${name}: ${text.slice(Math.max(0, m.index - 50), m.index + 40).replace(/\s+/g, ' ')}`);
      const caption = CAPTIONS[app][name];
      assert.ok(caption && !BAD.test(caption), `a plain caption for ${app} ${name}`);
      const file = join(out, `${String(++n).padStart(2, '0')}-${name}.png`);
      await h.page.screenshot({ path: file, clip: { x, y, width: right - x, height: bottom - y } });
      captioned.push([file, caption, ...BANDS[app], true]);
      await h.page.setViewportSize(was);
      await h.page.waitForTimeout(250);
    },
    /** a picture made elsewhere, already captioned, given its place in the row */
    include: (name, from) => copyFileSync(from, join(out, `${String(++n).padStart(2, '0')}-${name}.png`)),
    elsewhere: async (name, options, steps, css) => {
      const other = await harness(join(root, 'apps', app), { viewport: { width: 760, height: 900 }, scale: 5 / 3, jira, graph, wiki, ...options });
      try {
        await steps(other);
        const box = await other.f.locator(css).first().boundingBox();
        const text = await other.f.locator('body').evaluate((b) => b.innerText);
        if (BAD.test(text)) leaks.push(`${name}: ${BAD.exec(text)[0]}`);
        const file = join(out, `${String(++n).padStart(2, '0')}-${name}.png`);
        await other.page.screenshot({ path: file, clip: { x: Math.max(0, box.x - 8), y: Math.max(0, box.y - 8), width: box.width + 16, height: box.height + 16 } });
        assert.ok(CAPTIONS[app][name], `a plain caption for ${app} ${name}`);
        captioned.push([file, CAPTIONS[app][name], ...BANDS[app], true]);
        assert.deepEqual(other.errors, [], `${name}: no errors on the page`);
      } finally {
        await other.close();
      }
    },
  };
  if (GALLERY) {
    // one element each, at device scale 2, under a title: only the names in GAL are taken
    const want = GAL[app];
    const cards = [];
    const take1 = async (name, parts, { width = 760, tallest = 900, pad = 6 } = {}) => {
      const g = want[name];
      if (!g) return;
      const use = g.parts ?? parts;
      const was = h.page.viewportSize();
      await h.page.setViewportSize({ width: g.width ?? width, height: 2600 });
      await h.f.locator('body').evaluate((b) => b.ownerDocument.defaultView.scrollTo(0, 0));
      await h.page.waitForTimeout(400);
      // a long list shows its first items only
      if (g.hide) await h.f.locator(g.hide.css).evaluateAll((els, from) => els.forEach((e, i) => { if (i >= from) e.style.display = 'none'; }), g.hide.from);
      // a long document is cut between its parts, never through one
      if (g.keep) await h.f.locator(g.keep.css).first().evaluate((e, n) => { [...e.children].slice(n).forEach((c) => c.remove()); }, g.keep.n);
      // a long text is cut at a whole line, never through one
      if (g.lines) await h.f.locator(g.lines.css).first().evaluate((e, n) => { const c = getComputedStyle(e); const pad = parseFloat(c.paddingTop) + parseFloat(c.paddingBottom); const lh = (e.scrollHeight - pad) / Math.max(1, e.innerText.replace(/\n$/, '').split('\n').length); e.style.boxSizing = 'border-box'; e.style.overflow = 'hidden'; e.style.height = `${lh * n + parseFloat(c.paddingTop) + parseFloat(c.paddingBottom)}px`; }, g.lines.n);
      const boxes = [];
      for (const { css, text } of use) {
        const el = text ? h.f.locator(css, { hasText: text }).first() : h.f.locator(css).first();
        assert.ok(await el.count(), `${name}: nothing matches ${css} ${text ?? ''}`);
        boxes.push(await el.boundingBox());
      }
      const w = g.width ?? width;
      const padding = g.pad ?? pad;
      const x = Math.max(0, Math.min(...boxes.map((b) => b.x)) - padding);
      const y = Math.max(0, Math.min(...boxes.map((b) => b.y)) - padding);
      const right = Math.min(w, Math.max(...boxes.map((b) => b.x + b.width)) + padding);
      const bottom = Math.min(y + (g.tallest ?? tallest), Math.max(...boxes.map((b) => b.y + b.height)) + padding);
      const text = await h.f.locator('body').evaluate((b) => b.innerText);
      const m = BAD.exec(text);
      if (m) leaks.push(`${name}: ${text.slice(Math.max(0, m.index - 50), m.index + 40).replace(/\s+/g, ' ')}`);
      assert.ok(!BAD.test(g.title + ' ' + g.caption), `plain words for ${app} ${name}`);
      const file = join(out, `${String(g.n).padStart(2, '0')}-${name}.png`);
      if (process.env.GALDEBUG) console.log(name, { x, y, right, bottom, boxes });
      await h.page.screenshot({ path: file, fullPage: true, clip: { x, y, width: right - x, height: bottom - y } });
      cards.push([file, g.title, ...BANDS[app]]);
      await h.page.setViewportSize(was);
      await h.page.waitForTimeout(250);
    };
    k.shot = async (name, at) => take1(name, at ? [at] : [{ css: '.shell' }]);
    k.fit = async (name, parts, opts) => take1(name, parts, opts);
    k.include = (name, from) => {
      const g = want[name];
      if (!g) return;
      const file = join(out, `${String(g.n).padStart(2, '0')}-${name}.png`);
      const done = spawnSync('python', ['-I', '-c', "import sys\nfrom PIL import Image\nim = Image.open(sys.argv[1]).convert('RGB')\nbox = __import__('json').loads(sys.argv[3])\nim = im.crop(tuple(box)) if box else im\nc = Image.new('RGB', (1500, 940), im.getpixel((2, 2)))\ns = min(1500 / im.width, 940 / im.height)\nim = im.resize((round(im.width * s), round(im.height * s)), Image.LANCZOS)\nc.paste(im, ((1500 - im.width) // 2, (940 - im.height) // 2))\nc.save(sys.argv[2])", from, file, JSON.stringify(g.box ?? null)], { encoding: 'utf8' });
      assert.equal(done.status, 0, done.stderr);
      assert.ok(!BAD.test(g.title + ' ' + g.caption), `plain words for ${app} ${name}`);
      cards.push([file, g.title, ...BANDS[app]]);
    };
    k.elsewhere = async () => undefined;
    try {
      await script(k);
      assert.deepEqual(h.errors, [], 'no errors on the page');
      const done = spawnSync('python', ['-I', '-c', CARD, JSON.stringify(cards)], { encoding: 'utf8' });
      assert.equal(done.status, 0, done.stderr);
      console.log(done.stdout.trim());
      assert.equal(cards.length, Object.keys(want).length, `${Object.keys(want).length} pictures for ${app}, got ${cards.length}`);
      writeFileSync(join(out, 'CAPTIONS.md'), `# ${app}: gallery captions\n\n${Object.entries(want).sort((a, b) => a[1].n - b[1].n).map(([name, g]) => `${String(g.n).padStart(2, '0')}-${name}.png: ${g.caption}`).join('\n')}\n`);
      console.log(`${app}: ${cards.length} gallery pictures; outside names or demo words: ${leaks.length}`);
      for (const l of leaks) console.log('  ', l);
    } finally {
      await h.close();
    }
    return;
  }
  try {
    await script(k);
    assert.deepEqual(h.errors, [], 'no errors on the page');
    const done = spawnSync('python', ['-I', '-c', BAND, JSON.stringify(captioned)], { encoding: 'utf8' });
    assert.equal(done.status, 0, done.stderr);
    console.log(`${app}: ${n} stills; outside names or demo words: ${leaks.length}`);
    for (const l of leaks) console.log('  ', l);
  } finally {
    await h.close();
  }
}

/** load the first record, then switch Presentation view on */
async function begin(k) {
  await k.press(/^Load (loan|lot|Lanternfall)/);
  await k.tab('Settings');
  await k.f.getByRole('checkbox', { name: /Presentation/i }).check();
  await k.settle();
}

const apps = {
  'made-by': async (k) => {
    await begin(k);
    await k.tab('The gate');
    await k.fit('gate-stop', [{ css: '.numbers' }, { css: '.stamp' }, { css: 'ul.reasons' }], { width: 1000, tallest: 800 });
    k.include('build-step-stops', join(root, 'docs/reviews/live/composed/build-step-stops-live.png'));
    if (GALLERY) {
      k.include('stop-beside-clear', join(root, 'docs/submission/made-by/stills/gallery-stop-and-clear.png'));
      k.include('agent-refuses-live', join(root, 'docs/submission/made-by/stills/agent-refuses-live.png'));
      k.include('real-data-space-station-14', join(root, 'docs/submission/made-by/stills/real-data-space-station-14.png'));
      k.include('real-data-wesnoth-roll', join(root, 'docs/submission/made-by/stills/real-data-wesnoth-roll.png'));
      k.include('clear-0.42-live', join(root, 'docs/submission/made-by/stills/clear-0.42-live.png'));
      k.include('credits-played', join(root, 'docs/submission/made-by/stills/10-credits-roll.png'));
    }
    k.include('agent-proposes-live', join(root, 'docs/reviews/live/composed/agent-proposes-live-cut.png'));
    await k.tab('The roll');
    await k.shot('missing-from-the-credits');
    await k.tab('Assets');
    await k.press(/^Made with AI \d+/);
    await k.fit('assets-made-with-ai', [{ css: 'button.chip', text: 'All' }, { css: 'table.grid thead' }, { css: 'table.grid tbody tr:nth-child(4)' }], { width: 820, tallest: 900, pad: 12 });
    await k.tab('My credit');
    await k.shot('how-i-want-to-be-credited');
    await k.tab('The roll');
    await k.press('Add all 7');
    await k.tab('The gate');
    await k.press(/file list of build 0\.42/);
    await k.shot('gate-clear');
    await k.tab('Outputs');
    await k.shot('store-statement');
    if (GALLERY) await k.shot('credits-written-from-the-roll');
    await k.shot('award-statement', { css: '.panel', text: 'Award statement' });
    await k.press('Play the credits');
    await k.page.waitForTimeout(7000);
    await k.page.screenshot({ path: join(root, 'docs/submission/made-by/stills/.roll.png') });
    rmSync(join(root, 'docs/submission/made-by/stills/.roll.png'));
    await k.shot('credits-roll');
    await k.press('Close');
    // the count of days is a stand in: a producer sets the real number
    await k.tab('The roll');
    const listed = k.f.locator('.panel', { hasText: 'On the roll' }).last();
    await k.f.getByLabel('Show role, part and Edit').check();
    await listed.locator('tbody button').first().click();
    await k.f.getByLabel('Days set by hand').fill('45');
    await k.press('Save the person');
    await k.settle();
    await k.fit('days-set-by-hand', [{ css: '.panel', text: 'On the roll' }], { width: 760, tallest: 700, pad: 10 });
    await k.tab('Settings');
    await k.unfold();
    await k.f.locator('details.connect').evaluate((d) => { d.open = false; });
    // the settings page is long: a taller window, or the rules sit below its edge and are cut off
    await k.fit('credit-rule', [{ css: '.panel', text: 'The 10 credit rules' }], { width: 760, tallest: 1100, pad: 10, height: 6000 });
    await k.unfold();
    await k.shot('your-tools-write-to-the-record', { css: '.panel', text: 'Let your tools' });
    // a picture that carries an origin mark in its own data, read in the window
    await k.tab('Assets');
    const mark = '<x:xmpmeta><rdf:Description Iptc4xmpExt:DigitalSourceType="http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia"/></x:xmpmeta>';
    await k.f.locator('input[type=file]').setInputFiles([
      { name: 'harbour_sky.png', mimeType: 'image/png', buffer: Buffer.from('PNG' + mark) },
      { name: 'dock_sketch.png', mimeType: 'image/png', buffer: Buffer.from('PNG....') },
    ]);
    await k.settle();
    await k.shot('a-mark-read-from-a-picture', { css: '.panel', text: 'Drop files' });
    // what the chat agent proposes waits for a person
    await k.action('proposeOriginAction', { asset: 'A005', origin: 'edited-ai' });
    await k.action('logAssetOriginAction', { asset: 'art/harbour_banner.png', origin: 'made-ai', tool: 'Paint tool' });
    await k.f.locator('body').evaluate(() => location.reload());
    await k.page.waitForTimeout(800);
    await k.tab('Assets');
    await k.fit('a-suggestion-waits-for-a-person', [{ css: '.panel', text: 'Suggested by the agent' }]);
    await k.f.getByLabel('Search assets').fill('harbour_banner');
    await k.settle();
    await k.fit('logged-by-a-tool', [{ css: 'table.assetlist' }], { width: 1100, tallest: 520 });
    // a text the agent tried to save and the check turned down
    await k.action('saveStatementAction', { kind: 'award', text: 'No generative AI was used.' });
    await k.f.locator('body').evaluate(() => location.reload());
    await k.page.waitForTimeout(800);
    await k.tab('Outputs');
    await k.shot('a-text-turned-down', { css: '.panel', text: 'turned down' });
    await k.press('Try: no generative AI was used');
    await k.press('Check the text');
    await k.shot('check-your-own-words', { css: '.panel', text: 'Check a text' });
    // the first build is released while the gate says STOP: one work item says so
    await k.invoke('saveReleaseItem', { on: true });
    await k.action('versionReleased', { version: { id: '10', name: '0.41', projectId: 10002 } });
    await k.f.locator('body').evaluate(() => location.reload());
    await k.page.waitForTimeout(900);
    await k.tab('The gate');
    await k.f.getByLabel('Build').selectOption('0.41');
    await k.settle();
    await k.shot('release-went-out');
    await k.tab('Settings');
    await k.press('Remove this game');
    await k.press(/^Yes, remove/);
    await k.page.waitForTimeout(500);
    await k.shot('start-screen');
    // a person's own project, from empty: what the gate still needs, then the first files
    await k.press('Start with my project');
    await k.settle();
    await k.tab('Settings');
    await k.f.getByRole('checkbox', { name: /Presentation/i }).check();
    await k.settle();
    await k.tab('Assets');
    await k.f.getByPlaceholder('One file path per line, for example art/hero.png').fill('art/hero.png\nart/menu_bg.png\nsfx/jump.wav');
    await k.press('Add to the record');
    await k.settle();
    await k.tab('The gate');
    await k.shot('your-own-project');
    await k.tab('The roll');
    await k.f.getByPlaceholder('Project key, for example ABC').fill('GAME');
    await k.press('Read the work');
    await k.settle();
    await k.shot('found-from-the-work');
    await k.tab('Settings');
    await k.unfold();
    await k.f.getByLabel('Space key for people the tickets miss').fill('TIDE');
    await k.press('Save the key');
    await k.settle();
    await k.tab('The roll');
    await k.press('Find people in the pages');
    await k.settle();
    await k.fit('people-found-from-pages', [{ css: '.panel', text: 'People the tickets miss' }]);
    // the real file list of an open game, with a record that holds the files its own licence records name
    // (docs/evidence/made-by): the gate says what it found, drawn from the app
    const lines = (f) => readFileSync(join(root, 'docs', 'evidence', 'made-by', f), 'utf8').split(/\r?\n/).filter(Boolean);
    const files = lines('ss14-assets.txt');
    const missing = new Set(lines('ss14-no-record.txt'));
    const now = (await k.invoke('getState')).record;
    const assets = files.filter((f) => !missing.has(f)).map((f, i) => ({ id: `r${i}`, name: f, file: f, kind: /\.(ogg|wav|mp3|flac|opus)$/i.test(f) ? 'sound' : 'art', ships: 'ships' }));
    const real = { ...now, people: [], work: [], assets, builds: [{ name: '7cef1962', files }], rules: { ...now.rules, review: { ...now.rules.review, on: false } } };
    await k.invoke('saveRecord', { record: real, base: now.rev });
    await k.f.locator('body').evaluate(() => location.reload());
    await k.page.waitForTimeout(1500);
    await k.tab('The gate');
    await k.fit('real-game-file-list', [{ css: '.stamp' }, { css: 'ul.reasons' }], { tallest: 760 });
  },
  'cold-verdict': async (k) => {
    await begin(k);
    await k.tab('Records');
    if (await k.f.getByRole('button', { name: 'All records' }).count()) await k.press('All records');
    await k.f.locator('table.tickets tbody tr', { hasText: 'NWD-103' }).click();
    await k.settle();
    await k.fit('hold-with-its-rule', [{ css: '.stamp' }, { css: '.verdict' }, { css: '.panel.flush' }], { tallest: 720 });
    k.include('the-agent-writes-the-note', join(root, 'docs/reviews/live/composed/cv-note-live.png'));
    if (GALLERY) k.include('lot-held-live', join(root, 'docs/submission/cold-verdict/stills/lot-held-on-a-real-site.png'));
    if (GALLERY) k.include('label-rule-live', join(root, 'docs/submission/cold-verdict/stills/label-rule-live.png'));
    if (GALLERY) k.include('own-file-one-press', join(root, 'docs/submission/cold-verdict/stills/own-file-one-press.png'));
    if (GALLERY) k.include('hours-alone-and-the-label-rule', join(root, 'docs/submission/cold-verdict/stills/hours-alone-and-the-label-rule.png'));
    if (GALLERY) k.include('judged-from-a-work-item-live', join(root, 'docs/submission/cold-verdict/stills/csv7-judged-live.png'));
    await k.fit('excursions', [{ css: 'svg.chart' }, { css: '.panel', text: 'Excursions' }], { width: 1000, tallest: 900 });
    await k.f.locator('details.more > summary').click();
    await k.press('Try: the lot may be released');
    await k.press('Check the note');
    await k.fit('a-note-turned-down', [{ css: '.panel', text: 'Check a note' }], { tallest: 720 });
    await k.tab('Lot');
    await k.fit('lot-allowance', [{ css: '.bignum' }, { css: '.panel', text: 'over every record' }]);
    // what one more trip would do, before the goods leave
    await k.f.getByLabel('Hours of the next trip').fill('5');
    await k.f.getByLabel('Temperature of the next trip').fill('10');
    await k.settle();
    await k.fit('hours-over-the-shipments', [{ css: '.panel', text: 'Hours over the shipments' }, { css: '.panel', text: 'Plan the next trip' }], { tallest: 720 });
    // a rule a label gives about handling, carried over every record of the lot
    const first = (await k.invoke('getState')).profiles[0];
    await k.invoke('saveProfile', { profile: { ...first, handling: { oneTime: true, useWithinHours: 336 }, acceptedBy: 'x' }, previous: first.product });
    await k.f.locator('body').evaluate(() => location.reload());
    await k.page.waitForTimeout(900);
    await k.tab('Lot');
    await k.fit('a-rule-about-handling', [{ css: '.bignum' }, { css: '.panel', text: 'over every record' }]);
    await k.invoke('saveProfile', { profile: { ...first, acceptedBy: 'x' }, previous: first.product });
    await k.f.locator('body').evaluate(() => location.reload());
    await k.page.waitForTimeout(900);
    await k.tab('Records');
    await k.tab('Product');
    await k.settle();
    // the allowance of the lot every other picture is about
    // the gallery picture is the hours table and the plain lines: the rest of the form between them is left out
    if (GALLERY) await k.f.locator('table.bands').first().evaluate((table) => { for (let e = table.nextElementSibling; e && !e.classList.contains('meaning'); e = e.nextElementSibling) if (!(e.tagName === 'DETAILS' && e.textContent.includes('More bands'))) e.style.display = 'none'; });
    await k.fit('what-this-limit-means', [{ css: '.meaning' }], { width: 1000, tallest: 640 });
    await k.tab('Holds');
    await k.fit('a-person-decides', [{ css: '.panel', text: 'Decide this hold' }]);
    await k.f.getByRole('radio', { name: 'Reject' }).first().check();
    await k.f.locator('textarea').first().fill('Over the allowance of the lot. Quarantined.');
    // the pictures and the gallery are two runs: one decision shows one time in both
    await k.press('Record the decision');
    await k.tab('Method');
    await k.fit('seven-rules', [{ css: '.panel', text: 'The seven rules' }], { width: 900, tallest: 1100 });
    // a published vaccine label typed in as the allowance, with its own limits
    const range = { min: 2, max: 8 };
    const band = (id, name, lo, hi, hours, over = {}) => ({ id, name, lo, hi, hours, loIncl: lo === 0, hiIncl: lo !== 0 && hi !== null, ...over });
    await k.invoke('saveProfile', { profile: { product: 'Vaccine, limits from its US label', kind: 'biologic', labelRange: range, version: 1, acceptedBy: 'x', discard: { below: 0 }, handling: { oneTime: true, noReturn: true }, source: 'US prescribing information, section 16, revised 2025', bands: [band('b1', 'above 8 and up to 25 degrees', 8, 25, 72), band('b2', 'from 0 to 2 degrees', 0, 2, 72), band('b3', 'above 25 degrees', 25, null, null, { notAllowed: true })] } });
    await k.f.locator('body').evaluate(() => location.reload());
    await k.page.waitForTimeout(900);
    await k.tab('Product');
    await k.f.locator('label', { hasText: 'Product' }).locator('select').first().selectOption('Vaccine, limits from its US label');
    await k.settle();
    await k.press('Vaccine with a cold side allowance');
    await k.settle();
    await k.press('Label example: 7 days, not back in the fridge');
    await k.settle();
    await k.fit('a-real-label-to-start-from', [{ css: 'fieldset .panel h2' }, { css: 'table.bands' }, { css: '[aria-label="Rules about handling"]' }, { css: 'label.wide' }], { width: 1000, tallest: 900 });
    await k.invoke('saveProfile', { profile: null, product: 'Vaccine, limits from its US label' });
    await k.f.locator('body').evaluate(() => location.reload());
    await k.page.waitForTimeout(900);
    await k.tab('Records');
    await k.f.locator('details.judge').evaluateAll((ds) => ds.forEach((d) => { d.open = true; }));
    await k.f.getByPlaceholder('Lot number').fill('M-204');
    await k.f.getByPlaceholder('What is this record').fill('Record from another logger');
    // two probes and no unit named: the app asks which column is the temperature
    const rows = ['Stamp;Probe 1;Probe 2', ...Array.from({ length: 8 }, (_, i) => `2026-04-0${i + 1} 08:00:00;5.${i};21.${i}`)];
    await k.f.locator('details.judge').evaluateAll((ds) => ds.forEach((d) => { d.open = true; }));
    await k.f.locator('input[type=file]').setInputFiles({ name: 'other_logger.csv', mimeType: 'text/csv', buffer: Buffer.from(rows.join('\n') + '\n') });
    await k.settle();
    await k.fit('column-mapper', [{ css: '.stamp' }, { css: '.panel.err' }], { tallest: 720 });
    await k.tab('Records');
    await k.unfold();
    await k.f.locator('details.judge').evaluateAll((ds) => ds.forEach((d) => { d.open = true; }));
    await k.f.getByLabel('Work item key').fill('GOODS-12');
    await k.f.getByPlaceholder('Lot number').fill('L-2291');
    await k.unfold();
    await k.f.locator('details.judge').evaluateAll((ds) => ds.forEach((d) => { d.open = true; }));
    await k.press('List its files');
    await k.shot('read-from-a-work-item', { css: '.panel', text: 'Judge a file' });
    await k.press('Judge van_12.csv');
    await k.settle();
    await k.settle();
    await k.fit('judged-from-the-work-item', [{ css: '.stamp' }, { css: '.verdict' }], { tallest: 720 });
    await k.tab('Holds');
    await k.unfold();
    await k.f.getByLabel('Project for the work item').first().selectOption('QA');
    await k.unfold();
    await k.press('Open a work item');
    await k.settle();
    // an untidy file with a reading below the discard line is rejected by rule 3
    await k.tab('Records');
    if (await k.f.getByRole('button', { name: 'All records' }).count()) await k.press('All records');
    await k.f.locator('details.judge').evaluateAll((ds) => ds.forEach((d) => { d.open = true; }));
    await k.f.getByPlaceholder('Lot number').fill('L-2291');
    await k.f.getByPlaceholder('What is this record').fill('Cold store, overnight');
    const untidy = ['Device report;unit 7', 'Date;Time;Temperature C', '2 Apr 2026;08:00:00;5,0', '2 Apr 2026;08:30:00;1,2', '2 Apr 2026;09:00:00;-0,8', '2 Apr 2026;09:30:00;3,9'];
    await k.f.locator('details.judge').evaluateAll((ds) => ds.forEach((d) => { d.open = true; }));
    await k.f.locator('input[type=file]').setInputFiles({ name: 'untidy.csv', mimeType: 'text/csv', buffer: Buffer.from(untidy.join('\n') + '\n') });
    await k.settle();
    await k.fit('rejected-by-rule-3', [{ css: '.stamp' }, { css: '.verdict' }]);
    await k.tab('Records');
    if (await k.f.getByRole('button', { name: 'All records' }).count()) await k.press('All records');
    // a real freezer log had two empty readings: the app does not skip them unasked
    await k.f.locator('details.judge').evaluateAll((ds) => ds.forEach((d) => { d.open = true; }));
    await k.f.getByPlaceholder('Lot number').fill('F-1');
    await k.f.getByPlaceholder('What is this record').fill('Plasma freezer log');
    const freezer = ['datetime,doorStatus,dsTemperature', ...Array.from({ length: 12 }, (_, i) => `2026-08-21 19:${String(7 + i).padStart(2, '0')}:00+00:00,closed,${i === 5 ? '' : (-31.6 + i / 10).toFixed(1)}`)];
    await k.f.locator('details.judge').evaluateAll((ds) => ds.forEach((d) => { d.open = true; }));
    await k.f.locator('input[type=file]').setInputFiles({ name: 'freezer.csv', mimeType: 'text/csv', buffer: Buffer.from(freezer.join(String.fromCharCode(10)) + String.fromCharCode(10)) });
    await k.settle();
    await k.press('Use these columns');
    await k.settle();
    await k.tab('Settings');
    await k.fit('who-may-decide', [{ css: '.panel', text: 'Who may accept' }], { tallest: 720 });
    // a person's own records go first, then the loaded lot, so the first screen shows
    for (const id of ['NWD-104', 'NWD-105', 'NWD-106', 'NWD-107']) {
      await k.tab('Records');
      await k.f.locator('table.tickets tbody tr', { hasText: id }).click();
      await k.settle();
      // a record with a decision of a person cannot be taken away; clearing the records takes it
      await k.f.locator('details.more').evaluateAll((ds) => ds.forEach((d) => { d.open = true; }));
      if (await k.f.getByRole('button', { name: 'Remove this record' }).count()) {
        await k.press('Remove this record');
        await k.press(/^Yes, remove/);
        await k.settle();
      }
    }
    await k.tab('Settings');
    await k.press(/^Clear the records$/);
    await k.settle();
    // opened again, so the first screen shows as a new person sees it
    await k.f.locator('body').evaluate(() => location.reload());
    await k.page.waitForTimeout(900);
    await k.fit('start-screen', [{ css: '.shell' }], { width: 1000, tallest: 900 });
    // last, because a decided record stays: one hold, its work item and the decision with a name
    await k.press(/^Load lot/);
    await k.settle();
    await k.tab('Holds');
    await k.unfold();
    await k.f.getByLabel('Project for the work item').first().selectOption('QA');
    await k.unfold();
    await k.press('Open a work item');
    await k.settle();
    await k.f.getByRole('radio', { name: 'Reject' }).first().check();
    await k.f.locator('textarea').first().fill('Over the allowance of the lot. Quarantined.');
    // the server side of the stood-in site runs in this process, so its clock is set here for that one call
    const RealDate = Date;
    const at = RealDate.parse('2026-12-09T15:00:00Z');
    globalThis.Date = class extends RealDate { constructor(...a) { super(...(a.length ? a : [at])); } static now() { return at; } };
    try {
      await k.press('Record the decision');
      for (let i = 0; i < 50 && !(await k.invoke('getState')).holds.some((h) => h.status !== 'waiting'); i++) await k.page.waitForTimeout(200);
      await k.settle();
    } finally { globalThis.Date = RealDate; }
    const decidedAt = (await k.invoke('getState')).holds.find((h) => h.status !== 'waiting')?.decidedAt;
    assert.equal(decidedAt, '2026-12-09T15:00:00.000Z', 'both picture runs show one decision time');
    await k.unfold();
    if (GALLERY) {
      await k.tab('Records');
      if (await k.f.getByRole('button', { name: 'All records' }).count()) await k.press('All records');
      await k.f.locator('table.tickets tbody tr', { hasText: 'NWD-103' }).click();
      await k.settle();
      await k.fit('hold-work-item-decision', [{ css: '.head' }, { css: '.verdict' }, { css: 'svg.chart' }]);
    } else {
      await k.fit('hold-work-item-decision', [{ css: '.panel', text: 'Decided' }], { width: 1300, tallest: 720 });
    }
  },
  'loan-home': async (k) => {
    const object = async (number) => {
      if (await k.f.getByRole('button', { name: 'All objects' }).count()) await k.press('All objects');
      await k.f.locator('.otag', { hasText: number }).first().click();
      await k.settle();
    };
    await begin(k);
    if (GALLERY) {
      const still = (name) => join(root, 'docs', 'submission', 'loan-home', 'stills', name);
      k.include('where-the-damage-happened-live', still('board-live.png'));
      k.include('closing-waits-then-locks-live', still('03-closing-on-a-real-site.png'));
      k.include('damage-gets-a-work-item', still('10-decisions-and-a-work-item.png'));
      k.include('the-couriers-sheet', still('09-travelling-report.png'));
    }
    if (GALLERY) {
      // the reason the app gives for refusing to close, read from the app and set above the photographs it concerns
      await k.tab('Loan file');
      await k.press('Close the loan');
      const refusal = { title: (await k.f.locator('.panel.warn h2').first().innerText()).trim(), items: await k.f.locator('.panel.warn li').allInnerTexts() };
      await k.tab('Return check');
      await object('HM-007');
      await k.f.locator('body').evaluate((b, text) => {
        const d = b.ownerDocument.createElement('div');
        d.id = 'refusal';
        d.className = 'panel warn';
        d.innerHTML = '<h2></h2><ul></ul>';
        d.querySelector('h2').textContent = text.title;
        for (const item of text.items) { const li = b.ownerDocument.createElement('li'); li.textContent = item; d.querySelector('ul').appendChild(li); }
        b.querySelector('.two').before(d);
      }, refusal);
      await k.fit('photograph-beside-the-refusal', [{ css: '#refusal' }, { css: '.two' }]);
      await k.f.locator('#refusal').evaluate((e) => e.remove());
    }
    await k.tab('Return check');
    await object('HM-007');
    await k.shot('return-check', { css: '.modes' });
    await object('HM-003');
    if (GALLERY) await k.fit('journey-strip', [{ css: '.panel.journey' }]);
    const answerOf = () => k.f.locator('.panel.journey .appeared p').first().innerText();
    const withLook = await answerOf();
    await k.f.locator('details.looksfold').evaluateAll((ds) => ds.forEach((d) => { d.open = true; }));
    await k.press('Remove this look before leaving the borrower');
    await k.settle();
    if (GALLERY) {
      // the two answers, as the app gave them, side by side in one box
      const without = await answerOf();
      await k.f.locator('body').evaluate((b, [x, y]) => {
        const d = b.ownerDocument.createElement('div');
        d.id = 'pair';
        d.style.cssText = 'display:flex;gap:20px;padding:16px;';
        const box = (title, text) => `<div style="flex:1;border:2px solid var(--brass);border-radius:8px;padding:24px;background:var(--panel);font-size:27px;line-height:1.45"><div style="font-weight:700;margin-bottom:12px;color:var(--brass-text)">${title}</div><div>${text}</div></div>`;
        d.innerHTML = box('With the look before leaving the borrower', x) + box('Without that look', y);
        b.appendChild(d);
      }, [withLook, without]);
      await k.fit('same-scratch-two-answers', [{ css: '#pair' }]);
      await k.f.locator('#pair').evaluate((e) => e.remove());
    }
    await k.f.getByLabel('Checker, before leaving the borrower').fill('Priya Shah');
    await k.f.getByLabel('Date, before leaving the borrower').fill('2026-11-12');
    await k.press('Record this look');
    await k.settle();
    await object('HM-007');
    await k.tab('Loans');
    await k.fit('where-the-damage-happened', [{ css: '.bignum' }, { css: '.panel.stretches' }, { css: '.panel.onboard' }], { width: 1300, tallest: 900 });
    // the pictures taken on the real site on 9 December 2026, cropped so no account name shows (docs/evidence/loan-home/compose-closing-live.py)
    k.include('closing-on-a-real-site', join(root, 'docs/reviews/live/composed/closing-live.png'));
    k.include('agent-refuses-on-a-real-site', join(root, 'docs/reviews/live/composed/agent-refuses-live.png'));
    await k.tab('Loan file');
    await k.press('Close the loan');
    await k.shot('close-refused');
    await k.f.getByText('Every step and what it needs').click();
    await k.tab('Objects');
    await object('HM-007');
    await k.shot('marks-on-an-object', { css: '.modes' });
    await k.tab('Return check');
    await object('HM-007');
    await k.press('Slider');
    await k.f.locator('input[type=range]').fill('52');
    await k.fit('slider', [{ css: '.slide' }], { width: 1000, tallest: 900, pad: 0 });
    await k.tab('Packets');
    await k.shot('return-packet', { css: '.panel', text: 'HM-007' });
    await k.f.getByRole('combobox').first().selectOption({ index: 7 });
    await k.settle();
    await k.fit('travelling-report', [{ css: '.panel', text: 'as it left' }], { width: 760, tallest: 620 });
    await k.tab('Return check');
    for (const number of ['HM-003', 'HM-007']) {
      await object(number);
      await k.press('Side by side').catch(() => {});
      for (let pass = 0; pass < 3; pass++) {
        for (const sel of await k.f.locator('table.grid select:not([aria-label])').all()) {
          const v = await sel.inputValue();
          if (v === 'not-yet-seen') await sel.selectOption('as-before');
          else if (v === '') {
            const options = await sel.locator('option').evaluateAll((o) => o.map((x) => x.value));
            await sel.selectOption(options.includes('happened-on-loan') ? 'happened-on-loan' : options.find((x) => x));
          }
          await k.page.waitForTimeout(80);
        }
      }
    }
    await k.tab('Loans');
    await k.tab('Objects');
    await object('HM-001');
    // the decisions, and a work item made from one
    await k.tab('Return check');
    await object('HM-007');
    await k.unfold();
    await k.f.getByLabel('Project for the work item').first().selectOption('QA');
    await k.unfold();
    await k.press('Open a work item');
    await k.settle();
    await k.shot('decisions-and-a-work-item', { css: '.panel', text: 'Work item QA' });
    // two points on each picture lay the return over the departure
    await k.f.locator('details.more').filter({ hasText: 'line up the pictures' }).evaluate((d) => { d.open = true; });
    await k.press('Line up the pictures');
    const click = async (n, x, y) => { const pic = k.f.locator('.two .pic').nth(n); await pic.scrollIntoViewIfNeeded(); const box = await pic.boundingBox(); await pic.click({ position: { x: box.width * x, y: box.height * y } }); await k.page.waitForTimeout(150); };
    await click(0, 0.2883, 0.3667); await click(1, 0.2759, 0.3192); await click(0, 0.455, 0.7356); await click(1, 0.436, 0.7756);
    await k.settle();
    await k.f.locator('input[type=range]').fill('80');
    await k.shot('lined-up-from-two-points', { css: '.modes' });
    await k.tab('Packets');
    if (GALLERY) await k.shot('packet-in-words', { css: '.panel.paper' });
    await k.f.getByLabel('Work item for the packet').fill('QA-14');
    await k.f.getByText('Check a summary before it is saved').click();
    await k.press(/^Try: a summary that moves the damage/);
    await k.press('Check the summary');
    await k.settle();
    await k.fit('a-summary-turned-down', [{ css: '.checksum' }]);
    await k.f.getByText('Check a summary before it is saved').click();
    // closing waits for the work item, then goes through once it is done
    const config = (await k.invoke('getState')).config;
    await k.invoke('saveConfig', { config: { ...config, waitForItems: true } });
    await k.f.locator('body').evaluate(() => location.reload());
    await k.page.waitForTimeout(900);
    await k.tab('Loan file');
    await k.press('Close the loan');
    await k.settle();
    k.site.done = true;
    await k.press('Close the loan');
    await k.settle();
    await k.shot('closing-after-done');
    // the museum's own settings go back, so the loaded loan can be cleared to the first screen
    await k.invoke('saveConfig', { config });
    await k.tab('Loans');
    await k.press('Start another loan');
    await k.tab('Loans');
    // the new loan: many objects from a list, its linked papers, a suggestion of the agent and its dates
    await k.tab('Objects');
    await k.f.getByLabel('List of objects').fill('Number,Description,Crate\nHM-101,Brass sextant,C-1\nHM-102,Ship model,C-2\nHM-103,Chart of the harbour,C-2');
    await k.press('Add from the list');
    await k.settle();
    await k.shot('many-objects-from-a-list');
    // the new loan gets a borrower and a reason, so the board shows two loans and no empty card
    await k.tab('Loan file');
    for (const [label, words] of [['Borrower', 'Eastport Library'], ['Reason', 'Display: charts of the harbour']]) {
      await k.f.getByLabel(label, { exact: true }).fill(words);
      await k.f.getByLabel(label, { exact: true }).press('Enter');
      await k.settle();
    }
    await k.tab('Loans');
    // the board with the loan of the sample showing, beside the new loan
    await k.f.locator('button.card', { hasText: 'L-2026-014' }).click();
    await k.settle();
    await k.shot('every-loan-on-one-board');
    await k.f.locator('button.card', { hasText: 'LOAN-2026-1' }).click();
    await k.settle();
    await k.tab('Objects');
    // a person's own photographs, from before it left to its return
    const { SAMPLE_PHOTOS } = await photos();
    const file = (id) => ({ name: `${id}.jpg`, mimeType: 'image/jpeg', buffer: Buffer.from(SAMPLE_PHOTOS[id], 'base64') });
    await k.f.getByPlaceholder('Object number').fill('HM-201');
    await k.f.getByPlaceholder('What it is').fill('Painted plate');
    await k.press('Add');
    await object('HM-201');
    await k.f.getByLabel('I may use this picture').check();
    await k.f.locator('input[type=file]').setInputFiles(file('up-sample-hm002-d'));
    await k.page.waitForTimeout(1500);
    const mark = async (x, y, save) => {
      const pic = k.f.locator('.pic').last();
      await pic.scrollIntoViewIfNeeded();
      const box = await pic.boundingBox();
      await pic.click({ position: { x: box.width * x, y: box.height * y } });
      await k.press(save);
      await k.page.waitForTimeout(300);
    };
    await mark(0.3, 0.35, 'Save the mark');
    await k.tab('Return check');
    await object('HM-201');
    await k.f.locator('details.more', { hasText: 'add a photograph' }).evaluate((d) => { d.open = true; }).catch(() => undefined);
    await k.f.getByLabel('I may use this picture').check();
    await k.f.locator('input[type=file]').setInputFiles(file('up-sample-hm002-r'));
    await k.page.waitForTimeout(1500);
    await mark(0.66, 0.6, 'Save the new mark');
    await k.fit('your-own-photographs', [{ css: '.two' }, { css: '.panel', text: 'New marks' }], { width: 1100, tallest: 760 });
    await k.tab('Objects');
    await k.press('All objects');
    // an object that was on an earlier loan
    await k.f.getByPlaceholder('Object number').fill('HM-007');
    await k.f.getByPlaceholder('What it is').fill('Red raku tea bowl');
    await k.press('Add');
    await k.settle();
    await k.f.getByRole('button', { name: /HM-007/ }).first().click();
    await k.f.getByText('This object on other loans').waitFor({ timeout: 8000 });
    await k.shot('what-an-earlier-loan-found', { css: '.panel', text: 'This object on other loans' });
    await k.press('All objects');
    await k.tab('Loan file');
    await k.f.getByText('Linked papers', { exact: true }).click();
    const page = k.f.getByLabel("This loan's page: paste its address or number");
    await page.fill('https://museum.example/wiki/spaces/REG/pages/98765/Loan');
    await page.press('Enter');
    await k.settle();
    await k.press('Read the linked papers');
    await k.settle();
    await k.shot('linked-papers', { css: '.panel', text: 'Linked papers' });
    const ref = (await k.f.locator('h2.ref .tag').innerText()).trim();
    await k.action('proposeLoanFieldsAction', { loan: ref, borrower: 'Seafront Institute', reason: 'Exhibition: Tides', start: '2027-02-01', end: '2027-06-30' });
    await k.f.locator('body').evaluate(() => location.reload());
    await k.page.waitForTimeout(900);
    await k.f.locator('button.card', { hasText: ref }).first().click();
    await k.settle();
    await k.tab('Loan file');
    await k.shot('a-suggestion-waits-for-a-person');
    await k.press(/^Accept$/);
    await k.settle();
    const open = (await k.invoke('getState', { ref })).loan;
    await k.invoke('saveLoan', { loan: { ...open, status: 'agreed', insurance: { kind: 'insurance', ref: 'POL-7', date: '2026-12-01', renewal: '2027-01-15' }, overrides: [{ to: 'agreed', by: '', reason: 'Agreed by the head of collections', on: '2026-12-08' }] }, base: open.rev });
    await k.f.locator('body').evaluate(() => location.reload());
    await k.page.waitForTimeout(900);
    await k.invoke('saveReminders', { projectKey: 'QA' });
    await k.f.locator('body').evaluate(() => location.reload());
    await k.page.waitForTimeout(900);
    await k.shot('dates-that-matter', { css: '.panel', text: 'Dates that matter' });
    await k.f.locator('button.card', { hasText: ref }).first().click();
    await k.settle();
    await k.tab('Settings');
    await k.tab('Loan file');
    await k.f.locator('details.panel.fold', { hasText: 'The loan file' }).evaluateAll((ds) => ds.forEach((d) => { d.open = true; }));
    await k.press('Remove this loan');
    await k.press(/^Yes, remove loan/);
    await k.settle();
    await k.tab('Settings');
    await k.press(/^Clear the loan$/);
    await k.settle();
    // opened again, so the first screen shows as a new person sees it
    await k.f.locator('body').evaluate(() => location.reload());
    await k.page.waitForTimeout(900);
    await k.shot('start-screen');
    // an admin passes the closing gate with a reason, and the packet keeps it
    await k.press(/^Load loan/);
    await k.settle();
    // a loan that goes on to a second venue: two more looks, the same logic
    await k.tab('Loan file');
    await k.f.locator('details.panel.fold', { hasText: 'The loan file' }).evaluateAll((ds) => ds.forEach((d) => { d.open = true; }));
    await k.f.getByLabel('Second venue, if the loan goes on to one').fill('Eastport Hall');
    await k.f.getByLabel('Second venue, if the loan goes on to one').press('Enter');
    await k.settle();
    await k.tab('Return check');
    await object('HM-003');
    await k.f.locator('details.looksfold').evaluateAll((ds) => ds.forEach((d) => { d.open = true; }));
    await k.f.getByLabel('Checker, on arrival at the second venue').fill('Priya Shah');
    await k.f.getByLabel('Date, on arrival at the second venue').fill('2026-11-14');
    await k.press('Record this look');
    await k.settle();
    await k.fit('two-venues', [{ css: '.panel.journey' }], { tallest: 760 });
    await k.tab('Loan file');
    await k.press('Close the loan');
    await k.f.getByPlaceholder('The written reason. It is shown in the packet.').fill('The borrower signed for the open marks. The conservator sees the bowl on Monday.');
    await k.press('Pass with an override');
    await k.settle();
    await k.tab('Packets');
    await k.shot('passed-with-a-reason', { css: '.panel.paper h3', text: 'Gates passed' });
    // the box on the work item opened from a mark
    await k.elsewhere('on-the-work-item', { context: { extension: { type: 'jira:issuePanel', issue: { key: 'QA-14' } } } }, async (b) => {
      await b.invoke('loadSample');
      const loan = (await b.invoke('getState')).loan;
      const objects = loan.objects.map((o) => (o.number !== 'HM-007' ? o : { ...o, returnCheck: { ...o.returnCheck, newMarks: o.returnCheck.newMarks.map((m) => ({ ...m, decision: 'happened-on-loan', workItem: 'QA-14' })) } }));
      await b.invoke('saveLoan', { loan: { ...loan, objects }, base: loan.rev });
      await b.invoke('saveSettings', { settings: { presentation: true } });
      await b.f.locator('body').evaluate(() => location.reload());
      await b.page.waitForTimeout(1000);
    }, '.workbox');
  },
};

/** the pictures of the loaded loan, as the app keeps them: used to try a person's own upload */
async function photos() {
  const { build } = await import('esbuild');
  const out = join(root, 'node_modules', '.cache', 'loan-photos.mjs');
  await build({ entryPoints: [join(root, 'apps', 'loan-home', 'server', 'sample-photos.ts')], bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error' });
  return import(pathToFileURL(out).href);
}

const wanted = process.argv.slice(2);
for (const [app, script] of Object.entries(apps)) if (!wanted.length || wanted.includes(app)) await take(app, script);

if (GALLERY) {
  // one page of the nine pictures of each app, three to a row, for a look before anything is reported
  const gsheet = `
import sys, glob, os
from PIL import Image, ImageDraw
for d in sys.argv[1:]:
    files = sorted(glob.glob(os.path.join(d, '[0-9][0-9]-*.png')))
    if not files: continue
    w, h, pad = 600, 400, 12
    rows = (len(files) + 2) // 3
    page = Image.new('RGB', (3 * w + 4 * pad, rows * h + (rows + 1) * pad), (128, 128, 128))
    for i, f in enumerate(files):
        page.paste(Image.open(f).convert('RGB').resize((w, h), Image.LANCZOS), (pad + (i % 3) * (w + pad), pad + (i // 3) * (h + pad)))
    page.save(os.path.join(d, 'contact-sheet.png'))
`;
  const dirs = Object.keys(apps).filter((a) => !wanted.length || wanted.includes(a)).map((a) => join(root, 'docs', 'submission', a, 'gallery'));
  const done = spawnSync('python', ['-I', '-c', gsheet, ...dirs], { encoding: 'utf8' });
  if (done.status !== 0) console.log(done.stderr);
  process.exit(0);
}

// one page that shows every still of an app, small, three to a row
const sheet = `
import sys, glob, os
from PIL import Image, ImageDraw
for d in sys.argv[1:]:
    files = sorted(glob.glob(os.path.join(d, '[0-9][0-9]-*.png')))
    if not files: continue
    w, h, pad, label = 640, 360, 12, 26
    rows = (len(files) + 2) // 3
    page = Image.new('RGB', (3 * w + 4 * pad, rows * (h + label) + (rows + 1) * pad), (128, 128, 128))
    draw = ImageDraw.Draw(page)
    for i, f in enumerate(files):
        im = Image.open(f).convert('RGB')
        assert im.size == (1920, 1080), (f, im.size)
        x, y = pad + (i % 3) * (w + pad), pad + (i // 3) * (h + label + pad)
        draw.text((x + 4, y + 6), os.path.basename(f), fill=(255, 255, 255))
        page.paste(im.resize((w, h), Image.LANCZOS), (x, y + label))
    page.save(os.path.join(d, 'contact-sheet.png'))
    print(d, len(files), 'on the sheet')
`;
const dirs = Object.keys(apps).filter((a) => !wanted.length || wanted.includes(a)).map((a) => join(root, 'docs', 'submission', a, 'stills'));
const r = spawnSync('python', ['-I', '-c', sheet, ...dirs], { encoding: 'utf8' });
process.stdout.write(r.stdout + r.stderr);
process.exit(r.status ?? 0);
