// The Devpost gallery of Support Clock: 9 pictures, each one area of the real screen (built with `vite build --mode mock`), at device
// scale 2, under a short title on a 1500 x 1000 card. Usage: node apps/support-clock/tools/gallery-shots.mjs <out folder>
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { start, sheet } from '../../../docs/reports/gallery-lib.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const out = path.resolve(process.argv[2] ?? 'shots');
const g = await start({ root: path.join(here, '..', 'static', 'desk', 'build-mock'), out, viewport: { width: 900, height: 1000 }, bg: '#0f1a2e', ink: '#e8edf7', band: '#e0b04a', setup: () => { localStorage.setItem('sc.presentation', '0'); } });
const { page } = g;
const wide = async (n) => { await page.setViewportSize({ width: n, height: 1000 }); await page.waitForTimeout(250); };
const tab = async (name) => { await page.locator('nav button', { hasText: name }).first().click(); await page.waitForTimeout(450); };
const openCard = async (text) => {
  const card = page.locator('.card-mini', { hasText: text }).first();
  if (!(await card.count())) for (const b of await page.getByRole('button', { name: /^Show all/ }).all()) { await b.click(); if (await card.count()) break; }
  await card.click(); await page.waitForTimeout(600);
};
const loadAgain = async (query) => {
  await page.goto(g.url + query); await page.waitForTimeout(800);
  await page.locator('summary', { hasText: 'Use my own project' }).click(); await page.locator('select').first().selectOption({ index: 1 }); await page.waitForTimeout(200);
  await page.getByRole('button', { name: /^Load/ }).first().click(); await page.waitForTimeout(3000);
  await tab('Board');
};
await loadAgain('');
await wide(760);
// the first picture: the same two lines, without and with Support Clock, drawn from the answers the code gives (assistant-call.json)
const firstCall = JSON.parse(fs.readFileSync(path.join(out, "..", "assistant-call.json"), "utf8"));
const escFirst = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;');
const lines = ['FROM node:20-alpine', 'FROM postgres:13'];
await g.drawn('01-the-same-two-lines-without-and-with.png', 'The same two lines, without and with', `<style>
  body{margin:0;background:#0b1730;color:#eaf0ff;font:20px/1.45 system-ui,'Segoe UI',sans-serif;padding:26px 30px}
  #w{width:760px} h2{font:700 15px system-ui;text-transform:uppercase;letter-spacing:1px;color:#9fb2d6;margin:0 0 8px}
  .row{display:grid;grid-template-columns:1fr;gap:10px;margin:0 0 22px}
  .card{background:#12254a;border:1px solid #2a4478;border-left:7px solid #7d8fb3;border-radius:6px;padding:12px 16px}
  code{font:19px Consolas,monospace;color:#ffb02e;display:block;margin-bottom:6px} p{margin:0;font-weight:600}
  .plain p{color:#9fb2d6;font-weight:400}.with .card{border-left-color:#6aa8ff}.with .no{border-left-color:#ff5a4d}.with p{color:#6aa8ff}.with .no p{color:#ff5a4d}
  </style><div id="w"><h2>Without</h2><div class="row plain">${lines.map((l) => `<div class="card"><code>${l}</code><p>The line goes into the file. Nothing there says whether your team agreed to this release, or refused it.</p></div>`).join('')}</div>
  <h2>With: the answer the assistant is given</h2><div class="row with">${firstCall.answers.map((a, n) => `<div class="card ${/^Do not use/.test(a.answer) ? 'no' : ''}"><code>${escFirst(lines[n] ?? a.line)}</code><p>${escFirst(a.answer)}</p></div>`).join('')}</div></div>`, '#w');
await openCard('billing service');
await wide(820);
await g.grab('02-a-red-card-closes-three-ways.png', 'A red card closes three ways', [page.locator('aside.detail h3').first(), page.locator('aside.detail table').first()], 4, true);
await page.getByRole('button', { name: 'Exception', exact: true }).first().click();
await page.getByLabel('Reason').fill('The vendor ships the fix in March');
await page.getByLabel('Reason').scrollIntoViewIfNeeded(); await page.getByRole('button', { name: 'Save the exception' }).scrollIntoViewIfNeeded(); await page.waitForTimeout(400);
await g.grab('03-an-administrator-signs-for-it.png', 'An administrator signs, with a reason and a date', [page.getByLabel('Reason'), page.getByText(/Only a Jira administrator can approve/).first(), page.getByRole('button', { name: 'Save the exception' })], 10, true);
await page.getByRole('button', { name: 'Save the exception' }).click(); await page.waitForTimeout(500);
await page.getByRole('button', { name: /^Close/ }).first().click(); await page.waitForTimeout(300);
await tab('Board'); await wide(760);
await g.grab('04-the-board-after-one-exception.png', 'One signed for, and the board names who', [page.locator('div.signed').first(), page.locator('p.legend').first(), page.locator('div.clocks').first()]);
await tab('Check a file'); await wide(760);
await page.locator('textarea').fill(['FROM node:20-alpine', 'FROM postgres:13'].join('\n')); await page.getByRole('button', { name: 'Check it' }).click(); await page.waitForTimeout(1500);
await g.grab('05-the-answer-for-a-dockerfile.png', 'The same answer, on screen', [page.locator('article.finding').first(), page.locator('article.finding').last()]);
const call = JSON.parse(fs.readFileSync(path.join(out, "..", "assistant-call.json"), "utf8"));
const esc = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;');
await g.drawn('06-an-assistant-asks-before-it-writes.png', 'A coding assistant asks first', `<style>
  body{margin:0;background:#0f1a2e;color:#e8edf7;font:20px/1.5 system-ui,'Segoe UI',sans-serif;padding:20px}
  #w{width:760px} .box{background:#16243d;border:1px solid #2c3f63;border-radius:6px;padding:14px 18px;margin-bottom:14px} .box b{display:block;font-size:14px;text-transform:uppercase;letter-spacing:1px;color:#a9b6d0;margin-bottom:6px}
  pre{margin:0;font:18px/1.5 Consolas,monospace} .ans{border-left:5px solid #e0b04a;padding:6px 12px;margin:8px 0;background:#101c33} .ans.no{border-left-color:#ff6b5e} .where{font:15px Consolas,monospace;color:#a9b6d0}</style>
  <div id="w"><div class="box"><b>The assistant calls ${esc(call.tool)}</b><pre>${esc(call.arguments.text)}</pre></div>
  <div class="box"><b>The answer it passes on</b>${call.answers.map((a) => `<div class="ans${/^Do not use/.test(a.answer) ? ' no' : ''}"><div class="where">${esc(a.line)}</div>${esc(a.answer)}</div>`).join('')}</div></div>`, '#w');
// somebody who is no administrator asks; an administrator decides
await loadAgain('?member=1');
await openCard('billing service');
await page.getByRole('button', { name: 'Ask an administrator for an exception' }).click();
await page.getByLabel('Reason').fill('The vendor ships the fix in March'); await page.waitForTimeout(300);
await wide(820);
await page.getByRole('button', { name: /^Send the request/ }).scrollIntoViewIfNeeded(); await page.waitForTimeout(300);
await g.grab('07-a-member-asks-only-an-administrator-signs.png', 'A member asks. Only an administrator signs', [page.getByLabel('Reason'), page.getByText(/Only a Jira administrator can approve/).first(), page.getByRole('button', { name: /^Send the request/ })], 10, true);
await loadAgain('');
await tab('Add'); await wide(760);
await page.locator('input[placeholder^="A product and its version"]').fill('postgres 16'); await page.keyboard.press('Enter'); await page.waitForTimeout(1500);
await g.grab('08-every-date-shows-where-it-came-from.png', 'Every date shows where it came from', [page.locator('article.finding').first()]);
await page.setViewportSize({ width: 760, height: 430 }); await page.goto(`${g.url}?panel=1`); await page.waitForTimeout(1200);
await g.grab('09-on-the-upgrade-work-item.png', 'On the upgrade work item in Jira', [page.locator('body > div, #root > *').first()], 0);
await g.done();
await sheet(out, fs.readdirSync(out).filter((f) => /^\d\d-.*\.png$/.test(f)));
