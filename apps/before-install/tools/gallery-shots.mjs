// The Devpost gallery of Before Install: 9 pictures, each one area of the real screen (built with `vite build --mode mock`), at device
// scale 2, under a short title on a 1500 x 1000 card. Usage: node apps/before-install/tools/gallery-shots.mjs <out folder>
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { start, sheet } from '../../../docs/reports/gallery-lib.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const out = path.resolve(process.argv[2] ?? 'shots');
const g = await start({ root: path.join(here, '..', 'static', 'desk', 'build-mock'), out, viewport: { width: 760, height: 1000 }, bg: '#f4efe3', ink: '#221d12', band: '#8a6200', colorScheme: 'light', setup: () => { localStorage.setItem('bi.presentation', '1'); document.addEventListener('DOMContentLoaded', () => document.documentElement.setAttribute('data-color-mode', 'light')); } });
const { page } = g;
const wide = async (n) => { await page.setViewportSize({ width: n, height: 1000 }); await page.waitForTimeout(250); };
const tab = async (name) => { await page.locator('nav button', { hasText: name }).first().click(); await page.waitForTimeout(450); };
const loaded = async () => { await page.goto(g.url); await page.waitForTimeout(800); await page.getByRole('button', { name: 'Create a starter project and load it' }).click(); await page.waitForTimeout(3000); };
const esc = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;');
// 1. the whole chain, drawn from what the app's own code wrote and printed
const loop = JSON.parse(fs.readFileSync(path.join(out, '..', 'closed-loop.json'), 'utf8'));
// only what the app counts as findings: a shape change and what a script reaches are shown there as information
const RULE_INFO_ONLY = ['S1', 'I2'];
const newOnes = loop.findings.filter((f) => !RULE_INFO_ONLY.includes(f.rule));
await g.drawn('01-one-reason-one-line-one-build-that-holds.png', 'One reason, one line, one build that holds', `<style>
  body{margin:0;background:#fbf8f1;color:#221d12;font:19px/1.45 Consolas,monospace;padding:20px}
  #w{width:620px} .step{background:#fff;border:1px solid #d9d0bc;border-left:7px solid #8a6200;border-radius:4px;padding:12px 16px;margin:0 0 14px} .step b{display:block;font:700 15px system-ui;text-transform:uppercase;letter-spacing:1px;margin-bottom:6px}
  .f{font-size:16px;padding:4px 0;border-bottom:1px solid #eee6d2}.f:last-child{border:0} .w{color:#8a6200} .why{margin-top:8px;background:#fff8e1;border:1px solid #e2c97c;padding:8px 10px;font:italic 17px system-ui}
  pre{margin:0;font:19px/1.5 Consolas,monospace;white-space:pre-wrap} .bad{border-left-color:#b3261e} .bad pre{color:#b3261e;font-weight:700}</style>
  <div id="w"><div class="step"><b>1. The new findings, and why they are fine</b>${newOnes.slice(0, 3).map((f) => `<div class="f"><b style="display:inline;font:700 15px Consolas">${esc(f.rule)}</b> <span class="w">${esc(f.file)}${f.line ? ':' + f.line : ''}</span></div>`).join('')}${newOnes.length > 3 ? `<div class="f">and ${newOnes.length - 3} more</div>` : ''}<div class="why">${esc(loop.by)}: "${esc(loop.reason)}"</div></div>
  <div class="step"><b>2. The line npm reads</b><pre>${esc(loop.allowScripts)}</pre></div>
  <div class="step bad"><b>3. The build</b><pre>${esc(loop.command)}\n${esc(loop.output)}</pre></div></div>`, '#w');
await page.goto(g.url); await page.waitForTimeout(800);
await g.grab('02-a-worked-result-on-the-first-screen.png', 'A worked result, before anything is loaded', [page.locator('.worked')]);
await page.getByRole('button', { name: 'Create a starter project and load it' }).click(); await page.waitForTimeout(3000);
await page.locator('tbody tr', { hasText: '2.3.1' }).first().click(); await page.waitForTimeout(900);
await wide(800);
await g.grab('03-new-lines-first-each-with-its-file-and-line.png', 'New lines first, each with its file and line', [page.locator('.verdict'), page.locator('.frow.new').nth(1)]);
await page.locator('.frow.new', { hasText: 'postinstall' }).first().click(); await page.waitForTimeout(500);
await g.grab('04-one-finding-and-the-lines-around-it.png', 'One finding, and the lines around it', [page.locator('aside.detail h3').first(), page.locator('aside.detail pre.around')], 6, true);
await page.getByRole('button', { name: /^Close/ }).first().click();
await page.getByPlaceholder('Reason to refuse').fill('The install script gathers every environment variable and posts it to an outside host');
await page.getByRole('button', { name: 'Refuse', exact: true }).click(); await page.waitForTimeout(700);
await page.locator('.card.bad details summary').first().click(); await page.waitForTimeout(300);
await wide(620);
await g.grab('05-refused-with-a-reason.png', 'Refused, with a reason', [page.locator('.card.bad').first()]);
await tab('Requests');
await page.locator('tbody tr', { hasText: '1.0.1' }).first().click(); await page.waitForTimeout(900);
await page.locator('.reason', { hasText: 'A script runs at install' }).locator('input').fill('The script builds the seed list once, from rows inside the package. We read scripts/build.js');
await page.locator('.reason', { hasText: 'Runs commands' }).locator('input').fill('It runs one fixed command, node --version, and takes no input from outside');
await page.getByRole('button', { name: /Approve 1\.0\.1/ }).first().click(); await page.waitForTimeout(700);
await page.locator('.card.ok details summary').first().click(); await page.waitForTimeout(300);
await g.grab('06-approved-for-the-exact-bytes.png', 'Approved for the exact bytes, with its reasons', [page.locator('.card.ok').first()]);
await tab('Approved');
await g.grab('07-the-line-for-package-json.png', 'The line that lets that version run its script', [page.locator('pre#allow').locator('xpath=preceding::h3[1]'), page.locator('pre#allow')]);
await g.grab('08-a-script-that-guards-the-build.png', 'A short script guards your build', [page.locator('div.card:has(h3:has-text("Guard your build"))').first()]);
await loaded();
await tab('Check');
await page.getByPlaceholder(/package name/).fill('yargs'); await page.getByPlaceholder(/^version/).fill('18.0.0');
await page.getByRole('button', { name: 'Check', exact: true }).last().click(); await page.waitForTimeout(2500);
await wide(800);
await g.grab('09-a-real-update-two-lines-to-read.png', 'A real update: two lines to read', [page.locator('.verdict'), page.locator('.diff').first()]);
await g.done();
await sheet(out, fs.readdirSync(out).filter((f) => /^\d\d-.*\.png$/.test(f)));
