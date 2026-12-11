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
// pictures in the light theme, as most sites show it (the app follows the site's own light or dark)
await context.addInitScript(() => document.addEventListener('DOMContentLoaded', () => document.documentElement.setAttribute('data-color-mode', 'light')));
const page = await context.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
const shot = (n) => page.screenshot({ path: path.join(out, n), fullPage: true });
await page.goto(url);
await page.waitForTimeout(700);
let n = 0;
const files = [];
const still = async (name) => {
  const f = `${String(++n).padStart(2, '0')}-${name.replace(/\W+/g, '-').toLowerCase().replace(/^-|-$/g, '')}.png`;
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: path.join(out, f) });
  files.push(f);
};
await page.evaluate(() => localStorage.setItem('bi.presentation', '1'));
await page.reload(); await page.waitForTimeout(700);
const tabButton = async (name) => { await page.locator('nav button', { hasText: name }).first().click(); await page.waitForTimeout(450); };
const into = (sel) => page.locator(sel).first().evaluate((el) => el.scrollIntoView({ block: 'center' }));
// a picture that starts at a heading, in a taller window, so no card is cut across at the top or the bottom
const hereFrom = async (name, sel, back = 90, last = false) => {
  await page.setViewportSize({ width: 1120, height: 1000 });
  await page.waitForTimeout(200);
  const box = await page.locator(sel)[last ? 'last' : 'first']().evaluate((el, b) => { const r = el.getBoundingClientRect(); return { y: Math.max(0, r.top + window.scrollY - b), page: document.documentElement.scrollHeight }; }, back);
  const file = `${String(++n).padStart(2, '0')}-${name.replace(/\W+/g, '-').toLowerCase()}.png`;
  await page.screenshot({ path: path.join(out, file), fullPage: true, clip: { x: 0, y: box.y, width: 1120, height: Math.min(1000, box.page - box.y) } }); files.push(file);
  await page.setViewportSize({ width: 1120, height: 630 });
};
const here = async (name) => { const file = `${String(++n).padStart(2, '0')}-${name.replace(/\W+/g, '-').toLowerCase()}.png`; await page.screenshot({ path: path.join(out, file) }); files.push(file); };
await still('first screen');
await page.getByRole('button', { name: 'Create a starter project and load it' }).click(); await page.waitForTimeout(3000);
await still('requests');
await page.locator('tbody tr', { hasText: '2.3.1' }).first().click(); await page.waitForTimeout(700); await still('what changed in the new version');
await page.locator('.frow.new', { hasText: 'postinstall' }).first().click(); await page.waitForTimeout(400); await still('one finding');
await page.getByRole('button', { name: /^Close/ }).first().click();
await page.getByPlaceholder('Reason to refuse').fill('The install script gathers every environment variable and posts it to an outside host');
await page.getByRole('button', { name: 'Refuse', exact: true }).click(); await page.waitForTimeout(700);
await page.locator('.card.bad details summary').first().click(); await into('.card.bad'); await page.waitForTimeout(300); await here('refused with its reason');
await tabButton('Requests');
await page.locator('tbody tr', { hasText: '1.0.1' }).first().click(); await page.waitForTimeout(900);
await page.getByRole('button', { name: /Approve 1\.0\.1/ }).first().click(); await page.waitForTimeout(400);
await into('.bad-text'); await page.waitForTimeout(300); await here('a reason is needed');
await page.locator('.reason', { hasText: 'A script runs at install' }).locator('input').fill('The script builds the seed list once, from rows inside the package. We read scripts/build.js');
await page.locator('.reason', { hasText: 'Runs commands' }).locator('input').fill('It runs one fixed command, node --version, and takes no input from outside');
await page.getByRole('button', { name: /Approve 1\.0\.1/ }).first().click(); await page.waitForTimeout(700);
await page.locator('.card.ok details summary').first().click(); await hereFrom('approved with its reasons', '.card.ok', 160);
await tabButton('Approved'); await page.locator('tbody details summary').last().click(); await page.waitForTimeout(300); await still('the approved list and the lines to copy');
await page.getByRole('heading', { name: 'Guard your build' }).evaluate((el) => el.scrollIntoView({ block: 'center' })); await page.waitForTimeout(300); await here('guard your build');
await tabButton('Lockfile'); await page.getByRole('button', { name: 'package-lock.json' }).click(); await page.waitForTimeout(500); await still('a lockfile checked');
await tabButton('Check'); await page.getByRole('button', { name: 'Clear' }).click(); await page.waitForTimeout(300);
await page.getByPlaceholder(/package name/).fill('ua-parser-js'); await page.getByPlaceholder(/^version/).fill('0.7.29');
await page.getByRole('button', { name: 'Check', exact: true }).last().click(); await page.waitForTimeout(800); await still('a version on the malicious list');
await tabButton('Settings'); { const f = `${String(++n).padStart(2, '0')}-settings.png`; await page.evaluate(() => window.scrollTo(0, 0)); await page.screenshot({ path: path.join(out, f), fullPage: true }); files.push(f); }
await page.setViewportSize({ width: 760, height: 360 }); await page.goto(`${url}?panel=1`); await page.waitForTimeout(900); await here('on the request work item');
// a real package among the starter requests: 15 things, none of them new
await page.setViewportSize({ width: 1120, height: 630 }); await page.goto(url);
await page.evaluate(() => { localStorage.setItem('bi.presentation', '1'); }); await page.reload(); await page.waitForTimeout(700);
await page.getByRole('button', { name: 'Create a starter project and load it' }).click(); await page.waitForTimeout(3000);
await page.locator('tbody tr', { hasText: 'esbuild' }).first().click(); await page.waitForTimeout(2000);
await still('a real package, nothing new');
// approving an update: the reasons for unchanged lines are already there, the new ones are asked for
await page.goto(url); await page.waitForTimeout(700);
await page.getByRole('button', { name: 'Create a starter project and load it' }).click(); await page.waitForTimeout(3000);
await page.locator('tbody tr', { hasText: '2.3.1' }).first().click(); await page.waitForTimeout(900);
await hereFrom('only new lines need a new reason', 'h3#approval', 20);
// a real update with nothing new: one reason, one button
await page.goto(url); await page.waitForTimeout(700);
await page.getByRole('button', { name: 'Create a starter project and load it' }).click(); await page.waitForTimeout(3000);
await page.locator('tbody tr', { hasText: 'esbuild' }).first().click(); await page.waitForTimeout(2000);
await page.locator('#one-why').fill('We already run 0.25.11 and nothing here is new'); await hereFrom('nothing new, one reason', 'h3#approval', 20);
// a real update that does have new findings: yargs 17.7.3 to 18.0.0, from saved copies of both
await page.goto(url); await page.waitForTimeout(700);
await page.getByRole('button', { name: 'Create a starter project and load it' }).click(); await page.waitForTimeout(3000);
await tabButton('Check');
await page.getByPlaceholder(/package name/).fill('yargs'); await page.getByPlaceholder(/^version/).fill('18.0.0');
await page.getByRole('button', { name: 'Check', exact: true }).last().click(); await page.waitForTimeout(2500); await still('a real update with new findings');
// a version the registry does not have: the app says so and keeps nothing
await page.getByPlaceholder(/^version/).fill('99.0.0');
await page.getByRole('button', { name: 'Check', exact: true }).last().click(); await page.waitForTimeout(1800); await still('a version the registry does not know');
// the closed loop, from an approval to a failed build: the words are what the app's own code wrote and printed
{
  const loop = JSON.parse(fs.readFileSync(path.join(out, '..', 'closed-loop.json'), 'utf8'));
const esc = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const draw = await context.newPage();
  await draw.setViewportSize({ width: 1280, height: 720 });
  // only what the app counts as findings: a shape change and what a script reaches are shown there as information
  const RULE_INFO_ONLY = ['S1', 'I2'];
  const rows = loop.findings.filter((f) => !RULE_INFO_ONLY.includes(f.rule)).map((f) => `<div class="f${f.atInstall ? ' inst' : ''}"><b>${esc(f.rule)}</b> <span class="w">${esc(f.file)}${f.line ? ':' + f.line : ''}</span><code>${esc(f.text.length > 70 ? f.text.slice(0, 69) + '...' : f.text)}</code></div>`).join('');
  await draw.setContent(`<style>
    body{margin:0;background:#fbf8f1;color:#221d12;font:18px/1.45 Consolas,monospace;padding:26px 34px}
    h1{font-size:28px;color:#8a6200;margin:0 0 4px} .sub{font:17px system-ui,sans-serif;color:#554a33;margin:0 0 18px}
    .cols{display:grid;grid-template-columns:1fr 1fr 1fr;gap:26px;align-items:start}
    .col h2{font:700 19px system-ui,sans-serif;margin:0 0 8px;color:#221d12} .col h2 i{display:inline-block;width:30px;height:30px;line-height:30px;text-align:center;border-radius:50%;background:#8a6200;color:#fff;font-style:normal;margin-right:8px}
    .card{background:#fff;border:1px solid #d9d0bc;border-left:7px solid #8a6200;border-radius:4px;padding:12px 14px}
    .f{padding:6px 0;border-bottom:1px solid #eee6d2;font-size:15px} .f:last-child{border:0} .f code{display:block;color:#554a33;font-size:14px;margin-top:2px} .w{color:#8a6200}.inst b{color:#b3261e}
    .why{margin-top:12px;background:#fff8e1;border:1px solid #e2c97c;padding:8px 10px;font:italic 16px system-ui,sans-serif}
    pre{margin:0;font:20px/1.5 Consolas,monospace;white-space:pre-wrap} .bad{border-left-color:#b3261e}.bad pre{color:#b3261e;font-weight:700;font-size:18px}
    .note{font:15px/1.4 system-ui,sans-serif;color:#554a33;margin-top:10px}
    .foot{font:14px system-ui,sans-serif;color:#7a6e55;margin-top:22px;border-top:1px solid #d9d0bc;padding-top:8px}
  </style>
  <h1>One reason in Jira, one line for npm, one build that holds</h1>
  <p class="sub">${esc(loop.approved)} runs a script when it is installed. A person says why, and the build then stops anything nobody said yes to.</p>
  <div class="cols">
    <div class="col"><h2><i>1</i>The new findings, each with its line</h2><div class="card">${rows}<div class="why">Why, written on the work item by ${esc(loop.by)}: "${esc(loop.reason)}"</div></div></div>
    <div class="col"><h2><i>2</i>The line npm reads</h2><div class="card"><pre>${esc(loop.allowScripts)}</pre></div><p class="note">Pinned to this exact version. The next version needs a new yes.</p></div>
    <div class="col"><h2><i>3</i>The build, run by a team's own pipeline</h2><div class="card bad"><pre>${esc(loop.command)}\n${esc(loop.output)}</pre></div><p class="note">Exit code ${loop.exit}: the build fails.</p></div>
  </div>
  <p class="foot">garden-utils and garden-seed-index are built in examples, so the pictures can be repeated. The same check reads any package from the public registry: pictures 14 and 17 show esbuild and yargs.</p>`);
  const file = `${String(files.length + 1).padStart(2, '0')}-from-a-yes-to-a-failed-build.png`;
  await draw.screenshot({ path: path.join(out, file) });
  files.push(file);
  await draw.close();
}
// the workflow validator refusing on a live Jira site: the words are the answers Jira gave, saved by the run in VALIDATOR-LIVE.md
{
  const live = JSON.parse(fs.readFileSync(path.join(out, '..', 'validator-live.json'), 'utf8'));
  const esc2 = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const step = (start) => live.log.find((x) => x.step.startsWith(start));
  const refused = step('Move to Done with no approval');
  const allowed = step('Move to Done now');
  const draw = await context.newPage();
  await draw.setViewportSize({ width: 1280, height: 440 });
  await draw.setContent(`<style>
    body{margin:0;background:#fbf8f1;color:#221d12;font:18px/1.45 system-ui,sans-serif;padding:26px 34px}
    h1{font-size:28px;color:#8a6200;margin:0 0 4px} .sub{color:#554a33;margin:0 0 18px;font-size:17px}
    .cols{display:grid;grid-template-columns:1fr 1fr 1fr;gap:26px;align-items:start}
    .col h2{font:700 19px system-ui,sans-serif;margin:0 0 8px} .col h2 i{display:inline-block;width:30px;height:30px;line-height:30px;text-align:center;border-radius:50%;background:#8a6200;color:#fff;font-style:normal;margin-right:8px}
    .card{background:#fff;border:1px solid #d9d0bc;border-left:7px solid #8a6200;border-radius:4px;padding:12px 14px}
    .no{border-left-color:#b3261e}.ok{border-left-color:#2e7d32}
    pre{margin:0;font:16px/1.5 Consolas,monospace;white-space:pre-wrap;word-break:break-word}.no pre{color:#b3261e;font-weight:700}.ok pre{color:#2e7d32;font-weight:700}
    .note{font:15px/1.4 system-ui,sans-serif;color:#554a33;margin-top:10px}.foot{font:14px system-ui,sans-serif;color:#7a6e55;margin-top:22px;border-top:1px solid #d9d0bc;padding-top:8px}
  </style>
  <h1>Jira itself says no until the version is approved</h1>
  <p class="sub">A work item with no approval cannot move to Done. With the approval record on it, the same move works.</p>
  <div class="cols">
    <div class="col"><h2><i>1</i>The rule sits on the transition</h2><div class="card"><pre>A package version must be approved (Before Install)\non the transition to Done</pre></div><p class="note">Added to the workflow of a test project with Jira's workflow API.</p></div>
    <div class="col"><h2><i>2</i>No approval on the item</h2><div class="card no"><pre>${esc2(refused.request)}\nHTTP ${refused.status}\n${esc2(refused.response.errorMessages[0])}</pre></div><p class="note">The item stays in Backlog.</p></div>
    <div class="col"><h2><i>3</i>The approval is on the item</h2><div class="card ok"><pre>${esc2(allowed.request)}\nHTTP ${allowed.status}\nThe item is Done.</pre></div><p class="note">The record names the person, the reasons and the exact bytes.</p></div>
  </div>
  <p class="foot">Run on a live Jira Cloud site on 9 December 2026, on a test project that was deleted afterwards. The calls are in VALIDATOR-LIVE.md.</p>`);
  const file = '21-the-workflow-refuses-in-jira.png';
  await draw.screenshot({ path: path.join(out, file) });
  files.push(file);
  await draw.close();
}
// a contact sheet of every still
const sheet = await context.newPage();
const cells = files.map((f) => `<figure><img src="data:image/png;base64,${fs.readFileSync(path.join(out, f)).toString('base64')}"><figcaption>${f}</figcaption></figure>`).join('');
await sheet.setContent(`<style>body{margin:8px;background:#222;color:#eee;font:11px sans-serif;display:grid;grid-template-columns:repeat(3,420px);gap:8px}img{width:420px}figure{margin:0}</style>${cells}`);
await sheet.screenshot({ path: path.join(out, '00-contact-sheet.png'), fullPage: true });
console.log('stills:', files.length, files.join(' '), '| errors:', errors.length ? errors.slice(0, 2) : 'none');
await browser.close();
server.close();
