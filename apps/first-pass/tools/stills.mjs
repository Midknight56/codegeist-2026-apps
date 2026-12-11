// Takes pictures of the Custom UI built with `vite build --mode mock` (a fake backend), in a headless browser.
// No window opens and nothing plays. Usage: node tools/shot.mjs <out folder>
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const root = path.resolve(process.argv[2], 'static', 'desk', 'build-mock');
const out = path.resolve(process.argv[3] ?? 'shots');
fs.mkdirSync(out, { recursive: true });
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const server = http.createServer((req, res) => {
  const asked = req.url.split('?')[0];
  const f = path.join(root, asked === '/' ? 'index.html' : asked);
  if (!fs.existsSync(f)) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'content-type': types[path.extname(f)] ?? 'application/octet-stream' });
  fs.createReadStream(f).pipe(res);
});
await new Promise((r) => server.listen(0, r));
const url = `http://127.0.0.1:${server.address().port}/`;
const base = path.join(process.env.LOCALAPPDATA, 'ms-playwright');
const shell = fs.readdirSync(base).filter((d) => d.startsWith('chromium_headless_shell-')).sort().pop();
const exe = path.join(base, shell, 'chrome-headless-shell-win64', 'chrome-headless-shell.exe');
const browser = await chromium.launch({ executablePath: exe, args: ['--mute-audio'] });
const context = await browser.newContext({ viewport: { width: 1120, height: 630 }, deviceScaleFactor: 1.72 });
const page = await context.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
const shot = (n) => page.screenshot({ path: path.join(out, n), fullPage: true });
await page.goto(url);
await page.waitForTimeout(700);
let n = 0;
const files = [];
const later = []; // pictures with a number of their own, put on the contact sheet at the end
const still = async (name) => {
  const f = `${String(++n).padStart(2, '0')}-${name.replace(/\W+/g, '-').toLowerCase().replace(/^-|-$/g, '')}.png`;
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: path.join(out, f) });
  files.push(f);
};
// the view switch is this browser's own, so the first screen can be taken in it too
await page.evaluate(() => localStorage.setItem('fp.presentation', '1'));
await page.reload(); await page.waitForTimeout(700);
const box = page.getByLabel(/Presentation view/);
let onFirst = false;
if (await box.count()) { await box.first().check(); onFirst = true; await page.waitForTimeout(300); }
await still('first screen');
const load = page.getByRole('button', { name: /^Load/ });
if (await load.count()) { await load.first().click(); await page.waitForTimeout(3000); }
const tabs = await page.locator('nav button').allInnerTexts();
for (const t of tabs) {
  await page.locator('nav button', { hasText: t }).first().click();
  await page.waitForTimeout(450);
  // the release desk is taller, so the verdict and the first three blockers are in one picture
  if (/^Release desk/.test(t)) await page.setViewportSize({ width: 1120, height: 900 });
  await still(t.replace(/\d+$/, ''));
  await page.setViewportSize({ width: 1120, height: 630 });
  const row = page.locator('td[title].hot, td[title], .frow, tbody tr[style], .card[role=button], .chipbtn').first();
  if (await row.count()) {
    await row.click().catch(() => {});
    await page.waitForTimeout(450);
    await still(`${t.replace(/\d+$/, '')} opened`);
    const close = page.getByRole('button', { name: /^Close/ }).first();
    if (await close.count()) await close.click().catch(() => {});
  }
}
// "Fix it" on the data form blocker lands on its question; answer it, read the clean build, and the stamp turns green
const tabButton = async (name) => { await page.locator('nav button', { hasText: name }).first().click(); await page.waitForTimeout(350); };
await tabButton('Release desk');
// two answers have gone stale, for two different reasons: ads were added, and a subscription was added
await page.getByRole('heading', { name: 'Stale answers' }).evaluate((el) => el.scrollIntoView({ block: 'center' })); await page.waitForTimeout(300);
// the work item of the ads change, so the panel picture shows the same key as the desk
const adsKey = await page.evaluate(() => (document.body.innerText.match(/(FPDEMO-\d+) \(ads\)/) || [])[1] || null);
if (!adsKey) throw new Error('the desk shows no work item key for the ads change');
await page.screenshot({ path: path.join(out, '14-two-answers-gone-stale.png') }); later.push('14-two-answers-gone-stale.png');
// the same list, close: the answers that finished work made old, with the work items that did it (real screen, cropped to the list)
{
  const box = await page.evaluate(() => { const h = [...document.querySelectorAll('h3')].find((x) => x.textContent === 'Stale answers'); let u = h.nextElementSibling; while (u && u.tagName !== 'UL') u = u.nextElementSibling; const a = h.getBoundingClientRect(); const b = u.getBoundingClientRect(); const x = Math.min(a.x, b.x) - 14; return { x: Math.max(0, x), y: a.y + window.scrollY - 14, width: Math.max(a.right, b.right) - x + 28, height: b.bottom - a.y + 18 }; });
  await page.screenshot({ path: path.join(out, '15-from-a-work-item-to-a-stale-answer.png'), clip: box, fullPage: true }); later.push('15-from-a-work-item-to-a-stale-answer.png');
}
await page.evaluate(() => window.scrollTo(0, 0));
await page.locator('details.finding.must > summary').nth(1).click(); await page.locator('.finding.must', { hasText: 'G3' }).getByRole('button', { name: 'Fix it' }).click(); await page.waitForTimeout(700);
await page.screenshot({ path: path.join(out, '08-fix-it-lands-on-the-question.png') }); files.push('08-fix-it-lands-on-the-question.png');
await page.locator('.q.focus select').selectOption('true'); await page.waitForTimeout(300);
await tabButton('Build check');
await page.getByRole('button', { name: /pocket-garden-2\.4\.0-clean\.ipa/ }).first().click(); await page.waitForTimeout(900);
await tabButton('Release desk');
await page.evaluate(() => window.scrollTo(0, 0));
console.log('stamp:', await page.locator('.stamp-line').innerText());
await page.screenshot({ path: path.join(out, '09-check-first.png') }); files.push('09-check-first.png');
// the panel on one of the sample's own work items, on a page of its own
await page.setViewportSize({ width: 760, height: 420 }); await page.goto(`${url}?panel=${adsKey}`); await page.waitForTimeout(1500);
{ const file = `${String(files.length + 1).padStart(2, '0')}-on-a-work-item.png`; await page.screenshot({ path: path.join(out, file) });
  // this one picture is a capture of the live site, kept beside the records; the render above only stands in when it is gone
  const live = fileURLToPath(new URL('../../../docs/submission/first-pass/records/live-panel-fpdemo-3.png', import.meta.url));
  if (fs.existsSync(live)) fs.copyFileSync(live, path.join(out, file));
  files.push(file); }
// A real public app nobody here made (CountAway 1.2.7, Apache 2.0, from F-Droid, bundled in the desk): what the reader finds in it.
{
  await page.setViewportSize({ width: 1120, height: 630 }); await page.goto(url); await page.waitForTimeout(700);
  await page.getByRole('button', { name: /^Load/ }).first().click(); await page.waitForTimeout(3000);
  await tabButton('Build check');
  await page.getByRole('button', { name: /CountAway 1\.2\.7/ }).click(); await page.waitForTimeout(3000);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.locator('.publicread').screenshot({ path: path.join(out, '11-a-real-public-build.png') }); files.push('11-a-real-public-build.png');
}
// how an answer is reached: the real list of checks of the desk, opened
await tabButton('Release desk');
await page.locator('details.foldall > summary').click(); await page.waitForTimeout(400);
await page.locator('details.foldall').evaluate((el) => el.scrollIntoView({ block: 'start' })); await page.waitForTimeout(300);
{ const file = `${String(files.length + 1).padStart(2, '0')}-how-it-decides.png`; await page.locator('details.foldall').screenshot({ path: path.join(out, file) }); files.push(file); }
await page.locator('details.foldall > summary').click();
// a person who may read the project but not edit it: the desk says so, and nothing they try is saved
{
  const ro = await context.newPage();
  await ro.setViewportSize({ width: 1120, height: 700 });
  await ro.goto(`${url}?readonly=1`); await ro.waitForTimeout(2500);
  await ro.screenshot({ path: path.join(out, '13-read-only-view.png') });
  later.push('13-read-only-view.png');
  await ro.close();
}

files.push(...later);
// a contact sheet of every still
const sheet = await context.newPage();
const cells = files.map((f) => `<figure><img src="data:image/png;base64,${fs.readFileSync(path.join(out, f)).toString('base64')}"><figcaption>${f}</figcaption></figure>`).join('');
await sheet.setContent(`<style>body{margin:8px;background:#222;color:#eee;font:11px sans-serif;display:grid;grid-template-columns:repeat(3,420px);gap:8px}img{width:420px}figure{margin:0}</style>${cells}`);
await sheet.screenshot({ path: path.join(out, '00-contact-sheet.png'), fullPage: true });
console.log('stills:', files.length, files.join(' '), '| errors:', errors.length ? errors.slice(0, 2) : 'none');
await browser.close();
server.close();
