// The Devpost gallery of First Pass: 9 pictures, each one area of the real screen (built with `vite build --mode mock`), at device
// scale 2, under a short title on a 1500 x 1000 card. Usage: node apps/first-pass/tools/gallery-shots.mjs <out folder>. Picture 06 reads the real public app bundled in the Build check tab.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { start, sheet } from '../../../docs/reports/gallery-lib.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const out = path.resolve(process.argv[2] ?? 'shots');
const g = await start({ root: path.join(here, '..', 'static', 'desk', 'build-mock'), out, viewport: { width: 540, height: 1100 }, bg: '#f4efe0', ink: '#1d1b16', setup: () => { localStorage.setItem('fp.presentation', '1'); } });
const { page } = g;
const wide = async (n) => { await page.setViewportSize({ width: n, height: 1100 }); await page.waitForTimeout(250); };
const tab = async (name) => { await page.locator('nav button', { hasText: name }).first().click(); await page.waitForTimeout(450); };
await page.goto(g.url); await page.waitForTimeout(800);
await g.grab('01-the-stamp-before-anything-is-loaded.png', 'One stamp: Do not send, Check first, or Send it', [page.locator('section.card.first')]);
await page.getByRole('button', { name: /^Load/ }).first().click(); await page.waitForTimeout(3000);
await wide(780);
await g.grab('02-three-things-would-fail-review.png', 'Three things would fail review', [page.locator('.stamprow'), page.locator('button.nextfix'), page.locator('details.finding.must').nth(1)]);
await wide(540);
await g.grab('03-two-answers-are-older-than-the-work.png', 'Two answers are older than the work', [page.getByRole('heading', { name: 'Stale answers' }), page.locator('h3:has-text("Stale answers") ~ ul')]);
await page.locator('details.finding.must > summary').nth(1).click(); await page.locator('.finding.must', { hasText: 'G3' }).getByRole('button', { name: 'Fix it' }).click(); await page.waitForTimeout(700);
await g.grab('04-fix-it-lands-on-the-question.png', 'Fix it lands on the exact question', [page.locator('.q.focus')]);
await page.locator('.q.focus select').selectOption('true'); await page.waitForTimeout(300);
await tab('Build check');
await page.getByRole('button', { name: /pocket-garden-2\.4\.0-clean\.ipa/ }).first().click(); await page.waitForTimeout(900);
await tab('Release desk');
// with an old answer still on the desk the stamp reads CHECK FIRST (the film shows it); answering it again makes it SEND IT
await tab('Answers'); await page.getByRole('button', { name: /Stale/ }).first().click();
await page.locator('.q', { hasText: 'sell subscriptions' }).locator('select').selectOption('true'); await page.waitForTimeout(500);
await tab('Release desk');
await g.grab('05-the-stamp-turns-to-send-it.png', 'Every answer current, clean build: Send it', [page.locator('.stamprow')]);
// a real public app nobody here made
{
  await tab('Build check');
  await page.getByRole('button', { name: /CountAway 1\.2\.7/ }).click(); await page.waitForTimeout(3000);
  await wide(620);
  await g.grab('06-a-real-public-app-read-in-the-browser.png', 'A real public app, read in the browser', [page.locator('.publicread')]);
}
await tab('Release desk');
// the chain from the words of a work item to a stale answer
const chain = JSON.parse(fs.readFileSync(path.join(out, '..', 'stale-chain.json'), 'utf8'));
const esc = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;');
await g.drawn('07-a-work-item-changes-a-form-answer.png', 'A finished work item changes a form answer', `<style>
  body{margin:0;background:#fbfaf5;color:#1d1b16;font:19px/1.45 system-ui,'Segoe UI',sans-serif;padding:20px}
  #w{display:grid;grid-template-columns:1fr;gap:14px;width:760px} .box{background:#fff;border:1px solid #d9d4c5;border-left:6px solid #1d1b16;padding:12px 16px}
  .box b{display:block;font:700 15px 'Courier New',monospace;text-transform:uppercase;margin-bottom:6px} .tag{display:inline-block;border:1px solid #1d1b16;border-radius:10px;padding:0 9px;font:600 16px 'Courier New',monospace}
  ul{margin:6px 0 0;padding-left:20px;font-size:17px} .red{border-left-color:#b3261e}</style>
  <div id="w"><div class="box"><b>1. The words</b>${esc(chain.description)}</div>
  <div class="box"><b>2. The agent reads, code tags</b>Store impact: ${chain.tagsFound.map((t) => `<span class="tag">${esc(t)}</span>`).join('')}<br><br>${esc(chain.saved)}</div>
  <div class="box red"><b>3. The desk asks again</b>${chain.newlyStale.length} answers were given before it was finished:<ul>${chain.newlyStale.slice(0, 4).map((x) => `<li>${esc(x.question)}</li>`).join('')}<li>and ${chain.newlyStale.length - 4} more</li></ul></div></div>`, '#w');
await tab('Rejections');
await wide(900);
await g.grab('08-a-past-rejection-is-remembered.png', 'A past rejection stays on the desk', [page.locator('fieldset.plainset')], 4);
await page.setViewportSize({ width: 540, height: 1100 });
await page.goto(`${g.url}?readonly=1`); await page.waitForTimeout(2500);
await wide(560);
await g.grab('09-a-reader-can-look-but-not-change.png', 'A person who can only read is told so', [page.locator('.banner').first(), page.locator('.stamprow')]);
await g.done();
await sheet(out, fs.readdirSync(out).filter((f) => /^\d\d-.*\.png$/.test(f)));
