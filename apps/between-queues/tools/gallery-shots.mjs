// The Devpost gallery: 9 real screens of the page built with `vite build --mode mock` (the real check code on a small
// fake site), in story order. Each picture is one area of the screen, taken at twice the scale, then set on a
// 1500 x 1000 (3:2) card under a short title. Headless; no window opens and nothing plays.
//   node tools/gallery-shots.mjs <out folder>
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'static', 'page', 'build-mock');
const out = path.resolve(process.argv[2] ?? 'shots');
const pres = '0'; // round 41: the view a judge sees after install (Presentation view off)
fs.mkdirSync(out, { recursive: true });
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };
const server = http.createServer((req, res) => {
  const u = req.url.split('?')[0];
  const f = path.join(root, u === '/' ? 'index.html' : u);
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'content-type': types[path.extname(f)] ?? 'application/octet-stream' });
  fs.createReadStream(f).pipe(res);
});
await new Promise((r) => server.listen(0, r));
const url = `http://127.0.0.1:${server.address().port}/?presentation=${pres}`;
const base = path.join(process.env.LOCALAPPDATA, 'ms-playwright');
const shell = fs.readdirSync(base).filter((d) => d.startsWith('chromium_headless_shell-')).sort().pop();
const exe = path.join(base, shell, 'chrome-headless-shell-win64', 'chrome-headless-shell.exe');
const browser = await chromium.launch({ executablePath: exe, args: ['--mute-audio'] });
// UTC, so the times on still 14 read as TEST-RUN.md writes them
const page = await browser.newPage({ viewport: { width: 780, height: 900 }, deviceScaleFactor: 2, timezoneId: 'UTC' });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
// round 42: every filled button on the screen when a picture is taken, found by its look (a dark fill), not by its
// class, so a filled button made any other way is counted too. Written to filled-buttons.json in the out folder.
const filled = {};
const countFilled = async (n) => {
  filled[n] = await page.evaluate(() => [...document.querySelectorAll('button')].filter((b) => {
    if (!b.offsetParent || getComputedStyle(b).visibility === 'hidden') return false;
    const m = getComputedStyle(b).backgroundColor.match(/[\d.]+/g);
    if (!m || (m[3] !== undefined && Number(m[3]) < 0.5)) return false;
    const [r, g, bl] = m.slice(0, 3).map(Number);
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl < 90;
  }).map((b) => b.textContent.replace(/\s+/g, ' ').trim()));
};
// no picture while anything says it is busy ("Counting...", "Running the check...")
const shot = async (n, full = true) => {
  await page.waitForFunction(() => !document.querySelector('.busy') && ![...document.querySelectorAll('.pair-line')].some((e) => e.textContent.includes('Checking')), null, { timeout: 15000 });
  await page.waitForTimeout(150);
  return page.screenshot({ path: path.join(out, n), fullPage: full });
};
const say = async (what) => console.log(what, '|', (await page.locator('.headline').first().innerText()).replace(/\s+/g, ' '));

const W = 1500, H = 1000, BAND = 150, PAD = 40;
const card = await browser.newPage({ viewport: { width: W, height: H } });
const idle = () => page.waitForFunction(() => !document.querySelector('.busy') && ![...document.querySelectorAll('.pair-line')].some((e) => e.textContent.includes('Checking')), null, { timeout: 15000 });
// one picture: the area that holds every named element, nothing else, set under its title
const grab = async (n, title, sels) => {
  await idle();
  await page.waitForTimeout(200);
  await countFilled(n);
  const r = await page.evaluate((ss) => {
    const rs = ss.map((s) => { const e = document.querySelector(s); if (!e) throw new Error(`not on the page: ${s}`); return e.getBoundingClientRect(); });
    const x = Math.min(...rs.map((b) => b.left)), y = Math.min(...rs.map((b) => b.top));
    return { x: x + window.scrollX - 2, y: y + window.scrollY - 2, width: Math.max(...rs.map((b) => b.right)) - x + 4, height: Math.max(...rs.map((b) => b.bottom)) - y + 4 };
  }, sels);
  const png = await page.screenshot({ fullPage: true, clip: r });
  await card.setContent(`<html><body style="margin:0;width:${W}px;height:${H}px;background:#f4e6dc;font-family:Bahnschrift,'Arial Narrow','Segoe UI',sans-serif;display:flex;flex-direction:column;justify-content:center;">
    <div style="display:flex;align-items:center;padding:0 ${PAD}px 28px;box-sizing:border-box;font-size:60px;font-weight:700;font-stretch:condensed;color:#2a1d18;">${title}</div>
    <div style="display:flex;justify-content:center;padding:0 ${PAD}px;">
      <img src="data:image/png;base64,${png.toString('base64')}" style="max-width:${W - 2 * PAD}px;max-height:${H - BAND - PAD}px;border-radius:10px;box-shadow:0 4px 18px rgba(42,29,24,.18);">
    </div></body></html>`);
  await card.waitForTimeout(100);
  const scale = Math.min((W - 2 * PAD) / (r.width * 2), (H - BAND - PAD) / (r.height * 2), 1) * 2;
  await card.screenshot({ path: path.join(out, n) });
  console.log(n, `text at ${scale.toFixed(2)}x the page's own size`);
};
const more = async () => { if (await page.locator('.tasks').count()) return; if (!(await page.getByRole('button', { name: 'Try an example', exact: true }).count())) await page.getByRole('button', { name: 'Check', exact: true }).click(); await page.getByRole('button', { name: 'Try an example', exact: true }).click(); };
// the guided path lives on Check; the tasks on Explore
const toCheck = async () => { await page.getByRole('button', { name: 'Check', exact: true }).click(); };
const press = async (name) => { await more(); await page.locator('.tasks').getByRole('button', { name, exact: true }).click(); };
// story order: the gap on a real release, the two things nobody else does (the edit caught at once, the daily run),
// then the repair, the check failing again, a set of 3 repaired, the usual fix going wrong, your own filters, the write
await page.goto(url);
await page.locator('.headline', { hasText: '3 missing' }).waitFor();
await grab('01-the-gap.png', '3 fixed bugs missing from the release notes', ['.result .headline', '.result .lanes']);
await toCheck(); await page.getByRole('button', { name: 'Preview the repair' }).click();
await page.locator('pre.rule.big').waitFor();
await grab('04-the-repair-tested-first.png', 'The repair, tested first: 3 missing becomes 0', ['.repair .compare', 'pre.rule.big']);
await page.getByRole('button', { name: 'Save as a check' }).click();
await page.locator('.saved.centre').waitFor();
await page.getByRole('button', { name: 'Use this repair' }).click();
await page.locator('.saved.centre.pass').waitFor();
await page.locator('.saved.centre').getByRole('button', { name: 'Put the old rule back' }).click();
await page.locator('.saved.centre.fail').waitFor();
await grab('05-the-old-rule-fails-again.png', 'Old rule back: the same 3 tickets fail', ['.saved.centre']);
// gallery 18 (round 42, design anchor d): a first use with no help, from the screen it opens on to Passed. Four real
// screens of the stand-in page, each cut to the part that changed, with the press that led to it
{
  const frames = [];
  // round 44: numbered as the step bar is, 1 to 4; Use this repair is step 4 in the app too
  const cut = async (num, label, sels) => {
    await idle();
    await page.waitForTimeout(200);
    const boxes = [];
    for (const s of sels) { const b = await (typeof s === 'string' ? page.locator(s).first() : s).boundingBox(); if (!b) throw new Error(`not on the page: ${s}`); boxes.push(b); }
    const x = Math.min(...boxes.map((b) => b.x)), y = Math.min(...boxes.map((b) => b.y));
    const sc = await page.evaluate(() => ({ x: window.scrollX, y: window.scrollY }));
    const clip = { x: x + sc.x - 4, y: y + sc.y - 4, width: Math.max(...boxes.map((b) => b.x + b.width)) - x + 8, height: Math.max(...boxes.map((b) => b.y + b.height)) - y + 8 };
    await countFilled(`18-first-use-open-to-passed.png, frame ${frames.length + 1}`);
    frames.push({ num, label, png: (await page.screenshot({ clip, fullPage: true })).toString('base64') });
  };
  await page.goto(url);
  await page.locator('.headline', { hasText: '3 missing' }).waitFor();
  await cut(1, 'See the gap', ['.steps', '.result .headline', '.result .lanes']);
  await page.getByRole('button', { name: 'Preview the repair' }).click();
  await page.locator('pre.rule.big').waitFor();
  await cut(2, 'Preview the repair', ['.repair .compare', page.getByRole('button', { name: 'Save as a check' })]);
  await page.getByRole('button', { name: 'Save as a check' }).click();
  await page.locator('.saved.centre.waiting').waitFor();
  await cut(3, 'Save as a check', ['.saved.centre', page.getByRole('button', { name: 'Use this repair' })]);
  await page.getByRole('button', { name: 'Use this repair' }).click();
  await page.locator('.saved.centre.pass').waitFor();
  await cut(4, 'Use this repair', ['.saved.centre']);
  const strip = await browser.newPage({ viewport: { width: 2400, height: 1000 } });
  await strip.setContent(`<html><body style="margin:0;background:#f4e6dc;font-family:Bahnschrift,'Arial Narrow','Segoe UI',sans-serif;">
    <div id="strip" style="width:2400px;box-sizing:border-box;padding:28px 32px 32px;">
      <div style="font-size:46px;font-weight:700;color:#2a1d18;margin:0 0 20px">From open to Passed, with no help</div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:28px 32px;align-items:start;">
        ${frames.map((f, i) => `<div><div style="font-size:32px;font-weight:700;color:#2a1d18;margin:0 0 10px">${f.num ? `${f.num}. ` : ''}${f.label}</div><img style="display:block;max-width:1152px;border-radius:8px;box-shadow:0 3px 14px rgba(42,29,24,.18)" src="data:image/png;base64,${f.png}"></div>`).join('')}
      </div>
    </div></body></html>`);
  await strip.waitForTimeout(100);
  await strip.locator('#strip').screenshot({ path: path.join(out, '18-first-use-open-to-passed.png') });
  await strip.close();
  console.log('18-first-use-open-to-passed.png:', frames.map((f) => f.label).join(' | '));
}
await page.goto(url);
await page.locator('.headline', { hasText: '3 missing' }).waitFor();
await press('Try other rules');
await page.locator('.set-example').getByRole('button', { name: 'Check these 3 queues' }).click();
await page.locator('.set-example .set-result').waitFor();
await page.locator('.set-example').getByRole('button', { name: 'Preview the repair for this set' }).click();
await page.locator('.set-fix').waitFor();
await grab('06-a-set-of-3-repaired.png', 'Three queues or more, repaired too', ['.set-fix']);
await page.goto(url);
await page.locator('.headline', { hasText: '3 missing' }).waitFor();
await more();
await page.locator('.trap', { hasText: 'The usual fix' }).click();
await page.locator('.traps .cmp-row.good-row').waitFor();
await grab('07-the-usual-fix-goes-wrong.png', 'The usual fix puts a bug in both queues', ['.traps .fixcmp']);
await page.locator('.trap', { hasText: 'The usual fix' }).click();
await press('Check two of my queues');
await page.getByRole('button', { name: /Check (the sample project|project) BQ/ }).click();
await page.locator('.headline', { hasText: '4 missing' }).waitFor();
await press('Find leaking pairs in my filters');
await page.locator('.pairs li').first().waitFor();
await page.waitForFunction(() => document.querySelectorAll('.pair-line').length && ![...document.querySelectorAll('.pair-line')].some((e) => e.textContent.includes('Checking')));
await grab('08-your-own-filters-scanned.png', 'It finds your own filters that leak', ['.pairs']);
// gallery 00: the PLAT pair is clean today, so scope minus both lists says 0. The app still names the kind of ticket
// not made yet that falls between, and the repair that closes it, tested on the same tickets.
await page.locator('.pairs li', { hasText: 'PLAT my work' }).getByRole('button', { name: 'Open' }).click();
await page.locator('.result .ahead').waitFor();
await grab('00-zero-today-still-leaks.png', 'Nothing missing today. Tomorrow\'s ticket still is.', ['.result .headline', '.result .ahead']);
await page.getByRole('button', { name: 'Preview the repair' }).click();
await page.locator('pre.rule.big').waitFor();
await page.locator('details.more-repair summary').click();
await page.locator('.more-repair .possible').waitFor();
await page.addStyleTag({ content: '.repair .next, .repair > p:not(.small), .more-repair > summary, .more-repair > .actions, .more-repair > p { display: none !important; }' });
await grab('00b-zero-today-repaired.png', 'The repair, tested, and where new tickets land', ['pre.rule.big', '.more-repair .possible']);
await page.reload();
await page.locator('.headline').waitFor();
await press('Check two of my queues');
await page.getByRole('button', { name: /Check (the sample project|project) BQ/ }).click();
await page.locator('.headline', { hasText: '4 missing' }).waitFor();
await press('Find leaking pairs in my filters');
await toCheck(); await page.getByRole('button', { name: 'Preview the repair' }).click();
await page.locator('pre.rule.big').waitFor();
await page.getByRole('button', { name: 'Save as a check' }).click();
await page.locator('.saved.centre').waitFor();
await page.getByRole('button', { name: /^Use this repair in filter/ }).click();
await page.locator('.confirm').waitFor();
await grab('09-write-after-you-confirm.png', 'Written into your filter only after you confirm', ['.confirm']);
// gallery 02 is live still 30: the filter edit run on the development site after a real edit of "BQL every other
// label" (round 45, 10 Dec 2026, 3:02 PM, 8.7.0). The replay of the same card is still 22.
{
  const live = fs.readFileSync(path.join(out, '..', 'stills', '30-live-filter-edit-caught.png')).toString('base64');
  await page.setContent(`<body style="margin:0;background:#fff"><div id="live" style="width:1336px;height:511px;overflow:hidden;position:relative"><img style="position:absolute;left:0;top:0" src="data:image/png;base64,${live}"></div></body>`);
  await grab('02-a-filter-edit-caught-at-once.png', 'Live: a filter edit, caught the moment it is saved', ['#live']);
}
// gallery 11: a plain software project (a public week of Apache Hadoop, split by component), not a service desk: the
// repair tested on the tickets, and where each kind of ticket not made yet lands. A coverage count alone shows neither.
await page.goto(url);
await page.locator('.headline', { hasText: '3 missing' }).waitFor();
await page.getByRole('button', { name: 'Try an example' }).click();
await page.locator('.own-site select').selectOption('-1');
await page.locator('.headline', { hasText: 'missing' }).waitFor();
await idle();
await page.getByRole('button', { name: 'Preview the repair' }).click();
await page.locator('pre.rule.big').waitFor();
await page.locator('details.more-repair summary').click();
await page.locator('.more-repair .possible').waitFor();
// only the counts, the new rule and the table: the buttons and notes between them are hidden for this picture
await page.addStyleTag({ content: '.repair .next, .repair > p:not(.small), .more-repair > summary, .more-repair > .actions, .more-repair > p { display: none !important; }' });
await grab('11-software-project-repair-and-prediction.png', 'Apache Hadoop: tested first, and new tickets too', ['.repair .compare', '.more-repair .possible']);
await page.reload();
// gallery 03 is the live card of still 14: the labels sample's check on project BQL after the real daily run on the
// development site, the same run as raw/daily-watch-log-dev-2026-12-10.txt, so the gallery and the guide tell one story. Only the BQL card is cut out
{
  const live = fs.readFileSync(path.join(out, '..', 'stills', '14-daily-watch-failed.png')).toString('base64');
  await page.setContent(`<body style="margin:0;background:#fff"><div id="live" style="width:1250px;height:251px;overflow:hidden;position:relative"><img style="position:absolute;left:-10px;top:-700px" src="data:image/png;base64,${live}"></div></body>`);
  await grab('03-the-daily-run-catches-it.png', 'Once a day, it runs again on its own', ['#live']);
}
// gallery 17: live, the Facilities desk on the development site (version 8.2.0, 10 Dec 2026). Left, still 35: Jira's own
// NOT search for requests no team queue takes, 14 of 14 (three strips of one screen, names cut out). Right, still 36:
// the app on the same desk, 16 in no team queue, the one queue repair tested with Jira's search, and the kinds not made yet
{
  const b64 = (n) => fs.readFileSync(path.join(out, '..', 'stills', n)).toString('base64');
  const pair = await browser.newPage({ viewport: { width: 2481, height: 1000 } });
  await pair.setContent(`<html><body style="margin:0;background:#f4e6dc;font-family:Bahnschrift,'Arial Narrow','Segoe UI',sans-serif;">
    <div id="pair" style="display:flex;gap:40px;align-items:flex-start;padding:28px 32px 32px;width:2481px;box-sizing:border-box;">
      <div style="width:1180px"><div style="font-size:34px;font-weight:700;color:#2a1d18;margin:0 0 14px">Jira's own NOT search: 14 of 14</div><img style="display:block;width:1180px" src="data:image/png;base64,${b64('35-jira-desk-not-search-live.png')}"></div>
      <div style="width:1180px"><div style="font-size:34px;font-weight:700;color:#2a1d18;margin:0 0 14px">Between Queues, same desk: 16, and a tested repair</div><img style="display:block;width:1180px" src="data:image/png;base64,${b64('36-app-desk-repair-live.png')}"></div>
    </div></body></html>`);
  await pair.waitForTimeout(100);
  await pair.locator('#pair').screenshot({ path: path.join(out, '17-live-desk-jira-not-search-vs-app.png') });
  await pair.close();
  console.log('17-live-desk-jira-not-search-vs-app.png made from stills 35 and 36');
}
// gallery 15b (round 42, judge B): the fair baseline beside gallery 15. Left, live still 33: Jira's own search for the
// empty field, project = BQL AND labels is EMPTY, finds the same 4 tickets (reporter pixelated; cut to its left part,
// rule, keys and the 4 of 4 count, so the words stay readable). Right, live still 29:
// the app on the same pair writes the repaired rule and tests it on the same 10 tickets
{
  const b64 = (n) => fs.readFileSync(path.join(out, '..', 'stills', n)).toString('base64');
  const pair = await browser.newPage({ viewport: { width: 2481, height: 1000 } });
  await pair.setContent(`<html><body style="margin:0;background:#f4e6dc;font-family:Bahnschrift,'Arial Narrow','Segoe UI',sans-serif;">
    <div id="pair" style="display:flex;gap:40px;align-items:flex-start;padding:28px 32px 32px;width:2481px;box-sizing:border-box;">
      <div style="width:1180px"><div style="font-size:34px;font-weight:700;color:#2a1d18;margin:0 0 14px">A search for the empty field: the same 4, today</div><div style="width:1180px;overflow:hidden;background:#fff"><img style="display:block;width:1850px" src="data:image/png;base64,${b64('33-jira-labels-empty-4-live.png')}"></div></div>
      <div style="width:1180px"><div style="font-size:34px;font-weight:700;color:#2a1d18;margin:0 0 14px">Between Queues: the repair, tested on the same 10</div><img style="display:block;width:1180px" src="data:image/png;base64,${b64('29-live-one-press-repair.png')}"></div>
    </div></body></html>`);
  await pair.waitForTimeout(100);
  await pair.locator('#pair').screenshot({ path: path.join(out, '15b-live-empty-field-search-vs-repair.png') });
  await pair.close();
  console.log('15b-live-empty-field-search-vs-repair.png made from stills 33 and 29');
}
// gallery 15 (round 44: rebuilt from the new live still 34, taken on 8.5.0 with the 4 step bar): left, live still 32,
// Jira's own NOT search on the BQL pair, no work items; right, live still 34, the app on the same pair, 4 missing
// gallery 16d (round 44, both judges; round 45 retake on 8.7.0): the prediction coming true. Before (still 38,
// 2:54 PM): 0 missing, and the app names a ticket with a label not named in either rule. BQL-12 was made at 2:55 PM
// with the label perf. After (still 39, 2:57 PM): 1 missing, BQL-12. Jira's own search for neither rule finds it (still 40)
{
  const b64 = (n) => fs.readFileSync(path.join(out, '..', 'stills', n)).toString('base64');
  const head = (t) => `<div style="font-size:34px;font-weight:700;color:#2a1d18;margin:0 0 14px">${t}</div>`;
  const page = async (w, html, sel, name) => {
    const p = await browser.newPage({ viewport: { width: w, height: 1000 } });
    await p.setContent(`<html><body style="margin:0;background:#f4e6dc;font-family:Bahnschrift,'Arial Narrow','Segoe UI',sans-serif;">${html}</body></html>`);
    await p.waitForTimeout(100);
    await p.locator(sel).screenshot({ path: path.join(out, name) });
    await p.close();
    console.log(`${name} made`);
  };
  await page(2481, `<div id="pair" style="display:flex;gap:40px;align-items:flex-start;padding:28px 32px 32px;width:2481px;box-sizing:border-box;">
      <div style="width:1180px">${head("Jira's own NOT search: no work items")}<img style="display:block;width:1180px" src="data:image/png;base64,${b64('32-jira-not-search-0-live.png')}"></div>
      <div style="width:1180px">${head('Between Queues, same pair: 4 missing')}<img style="display:block;width:1180px" src="data:image/png;base64,${b64('34-app-same-pair-4-missing-live.png')}"></div>
    </div>`, '#pair', '15-live-jira-not-search-vs-app.png');
  await page(2481, `<div id="true" style="padding:28px 32px 32px;width:2481px;box-sizing:border-box;">
      <div style="display:flex;gap:40px;align-items:flex-start;">
        <div style="width:1180px">${head('1. Before, 2:54 PM: 0 missing, and the app names a ticket with a label not named in either rule')}<img style="display:block;width:1180px" src="data:image/png;base64,${b64('38-before-zero-missing-prediction-live.png')}"></div>
        <div style="width:1180px">${head('3. After, 2:57 PM: BQL-12 is missing, as named')}<img style="display:block;width:1180px" src="data:image/png;base64,${b64('39-after-new-ticket-bql-12-missing-live.png')}"></div>
      </div>
      <div style="margin-top:28px">${head("2. BQL-12 made at 2:55 PM with the label perf. Jira's own search for neither rule finds it")}<img style="display:block;width:1568px" src="data:image/png;base64,${b64('40-jira-neither-rule-finds-bql-12-live.png')}"></div>
    </div>`, '#true', '16d-live-prediction-comes-true.png');
}
// gallery 16c (round 43, judge A): today there is nothing for any search to find. Left, live still 37: Jira's own
// search for what neither saved filter of gallery 16 takes says there are no work items. Right, gallery 16, live:
// the app on the same pair still names the kind of ticket not made yet that falls between them
{
  const b64 = (d, n) => fs.readFileSync(path.join(out, '..', d, n)).toString('base64');
  const pair = await browser.newPage({ viewport: { width: 2481, height: 1000 } });
  await pair.setContent(`<html><body style="margin:0;background:#f4e6dc;font-family:Bahnschrift,'Arial Narrow','Segoe UI',sans-serif;">
    <div id="pair" style="display:flex;gap:40px;align-items:flex-start;padding:28px 32px 32px;width:2481px;box-sizing:border-box;">
      <div style="width:1180px"><div style="font-size:34px;font-weight:700;color:#2a1d18;margin:0 0 14px">Jira's own search for neither queue, today: nothing</div><img style="display:block;width:1180px" src="data:image/png;base64,${b64('stills', '37-jira-neither-rule-zero-today-live.png')}"></div>
      <div style="width:1180px"><div style="font-size:34px;font-weight:700;color:#2a1d18;margin:0 0 14px">Between Queues, same pair: a ticket not made yet falls between</div><img style="display:block;width:1180px" src="data:image/png;base64,${b64('gallery', '16-live-zero-today-prediction.png')}"></div>
    </div></body></html>`);
  await pair.waitForTimeout(100);
  await pair.locator('#pair').screenshot({ path: path.join(out, '16c-live-nothing-to-search-yet-a-gap.png') });
  await pair.close();
  console.log('16c-live-nothing-to-search-yet-a-gap.png made from still 37 and gallery 16');
}
// gallery 12, 12b and 13 are live screens of the Facilities desk on the development site (9 Dec 2026), kept as
// taken like gallery 10, so this tool does not make them
// gallery 14: a real team's filter run through the app: Red Hat AMQ Broker's "7.14.0 Fixed Issues" and its plain
// opposite, replayed key by key from the app's own check on Red Hat's public Jira (raw/redhat-pair-2026-12-09.json)
await page.goto(`${url}&redhat=1`);
await page.locator('.headline', { hasText: '34 missing' }).waitFor();
await page.getByRole('button', { name: 'Preview the repair' }).click();
await page.locator('pre.rule.big').waitFor();
await grab('14-red-hat-release-list.png', "Red Hat's filter and a rule we wrote: 34 on neither list", ['.repair']);
fs.writeFileSync(path.join(out, 'filled-buttons.json'), JSON.stringify(filled, null, 2) + '\n');
for (const [n, b] of Object.entries(filled)) if (b.length > 1) console.log('MORE THAN ONE FILLED BUTTON:', n, b);
console.log('errors:', errors.length ? errors : 'none');
await browser.close();
server.close();
